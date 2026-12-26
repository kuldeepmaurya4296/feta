import "server-only";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { ipAddress } from "@vercel/functions";
import { z, type ZodType } from "zod";
import { can, type Permission } from "@/lib/permissions";
import type { AppError, Result } from "@/lib/result";
import { getSessionUser, type SessionUser } from "../auth/session";
import { env, EnvError } from "../env";
import { errorFields, log } from "../log";
import { recordAuthEvent } from "../auth/events";
import { CACHE_CONTROL, type CachePolicy } from "./cache";
import { GENERIC_MESSAGE, HttpError, STATUS, zodToAppError } from "./errors";
import { hitRateLimit, type RateLimitRule } from "./rate-limit";
import { claimIdempotencyKey, settleIdempotencyKey } from "./idempotency";

/**
 * The one wrapper every REST route uses (docs/backend/02-architecture.md §6), so origin checks, sign-in,
 * permissions, input checks, rate limits, errors and timing work the same on every endpoint.
 * Route files stay thin: `export const POST = handler({ access, input, run: (ctx) => service(ctx) })`.
 */

export type Access = "public" | "signed_in" | "student" | Permission;

export interface HandlerContext<I> {
  input: I;
  user: SessionUser | null;
  req: NextRequest;
  params: Record<string, string | string[]>;
  ip: string;
  requestId: string;
}

export interface RateLimitSpec<I> {
  rule: RateLimitRule;
  /** What to count: the client IP, the signed-in user, or a value from the input (e.g. the phone). */
  by: "ip" | "user" | ((ctx: HandlerContext<I>) => string);
}

export interface HandlerOptions<I, O> {
  access: Access;
  /** Body for POST/PUT/PATCH, query string for GET/DELETE. Object schemas are made strict: unknown keys → 400. */
  input?: ZodType<I>;
  rateLimits?: RateLimitSpec<I>[];
  /** Default "none". "cdn-1m" only on public routes. */
  cache?: CachePolicy;
  /** "skip" only for server-to-server routes (webhooks, cron) that check a signature or secret instead. */
  origin?: "same" | "skip";
  /** New Google users may call this route before finishing their profile. */
  allowPendingProfile?: boolean;
  /** Admins may call this route before entering the emailed code (the code routes themselves). */
  allowSecondStepPending?: boolean;
  /** Default 1 MB. */
  maxBodyBytes?: number;
  /** Status for a successful result, e.g. 201. */
  successStatus?: number;
  /** Re-read the user on every call, even for a GET (admin and money reads). Writes always do. */
  fresh?: boolean;
  /**
   * Money and registration POSTs: the caller must send an `Idempotency-Key` header. A retry with the same key
   * and body gets the first answer again instead of running twice (./idempotency.ts).
   */
  idempotent?: boolean;
  run: (ctx: HandlerContext<I>) => Promise<Result<O> | Response>;
}

type RouteContext = { params?: Promise<Record<string, string | string[]>> };

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const BODY = new Set(["POST", "PUT", "PATCH"]);
const ONE_MB = 1024 * 1024;

const json = (body: unknown, status: number, headers: Headers) => {
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
};

function errorResponse(error: AppError, headers: Headers, retryAfter?: number) {
  if (retryAfter) headers.set("retry-after", String(retryAfter));
  return json({ ok: false, error }, STATUS[error.code], headers);
}

/** Same-origin check for writes: the browser always sends Origin on fetch POSTs. Blocks cross-site forms. */
function originAllowed(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(req.url).origin]);
  try {
    allowed.add(new URL(env().NEXT_PUBLIC_SITE_URL).origin);
  } catch {
    // A bad site URL only removes that one allowed origin.
  }
  return allowed.has(origin);
}

function accessError(access: Access, user: SessionUser | null, opts: HandlerOptions<unknown, unknown>): AppError | null {
  if (access === "public") return null;
  if (!user || user.status === "disabled") return { code: "unauthenticated", message: "Please sign in to continue." };
  if (user.secondStepPending && !opts.allowSecondStepPending) {
    return { code: "second_step_required", message: "Enter the sign-in code we emailed you first." };
  }
  if (user.status === "pending_profile" && !opts.allowPendingProfile) {
    return { code: "profile_incomplete", message: "Finish your registration profile first." };
  }
  if (access === "signed_in") return null;
  if (access === "student") return user.role === "student" ? null : { code: "forbidden", message: "This is for students only." };
  return can(user.role, access) ? null : { code: "forbidden", message: "You don't have access to this." };
}

/** Keys that would change an object's prototype if assigned. */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function queryObject(url: URL): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    if (UNSAFE_KEYS.has(key)) continue;
    const all = url.searchParams.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}

async function readJsonBody(req: NextRequest, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new HttpError("too_large", "The request is too large.");
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new HttpError("too_large", "The request is too large.");
  if (buf.byteLength === 0) return {};
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().includes("application/json")) throw new HttpError("invalid", "Send the request as JSON.");
  try {
    return JSON.parse(new TextDecoder().decode(buf));
  } catch {
    throw new HttpError("invalid", "The request body is not valid JSON.");
  }
}

function strict<I>(schema: ZodType<I>): ZodType<I> {
  return schema instanceof z.ZodObject ? (schema.strict() as unknown as ZodType<I>) : schema;
}

export function handler<I = undefined, O = unknown>(opts: HandlerOptions<I, O>) {
  if (opts.cache === "cdn-1m" && opts.access !== "public") {
    throw new Error("cdn-1m caching is only for public routes");
  }
  const schema = opts.input ? strict(opts.input) : undefined;

  return async function route(req: NextRequest, context?: RouteContext): Promise<Response> {
    const t0 = performance.now();
    const requestId = randomUUID();
    const headers = new Headers({ "x-request-id": requestId, "cache-control": CACHE_CONTROL[opts.cache ?? "none"] });
    const method = req.method.toUpperCase();
    const route = new URL(req.url).pathname;
    // ipAddress() reads the header Vercel sets itself, so a forged X-Forwarded-For can't dodge rate limits.
    const ip = ipAddress(req) ?? "unknown";
    let user: SessionUser | null = null;

    const finish = (res: Response) => {
      try {
        res.headers.set("server-timing", `app;dur=${(performance.now() - t0).toFixed(1)}`);
        res.headers.set("x-request-id", requestId);
      } catch {
        // Some responses (Response.redirect) have read-only headers.
      }
      return res;
    };

    try {
      if (UNSAFE.has(method) && opts.origin !== "skip" && !originAllowed(req)) {
        recordAuthEvent("access_denied", { ip, route, code: "bad_origin", requestId });
        return finish(errorResponse({ code: "forbidden", message: "This request isn't allowed from another site." }, headers));
      }

      user = await getSessionUser(req, { fresh: UNSAFE.has(method) || opts.fresh === true });
      const denied = accessError(opts.access, user, opts as HandlerOptions<unknown, unknown>);
      if (denied) {
        recordAuthEvent("access_denied", { userId: user?.userId, ip, route, code: denied.code, requestId });
        return finish(errorResponse(denied, headers));
      }

      let input = undefined as I;
      if (schema) {
        const raw = BODY.has(method) ? await readJsonBody(req, opts.maxBodyBytes ?? ONE_MB) : queryObject(new URL(req.url));
        const parsed = schema.safeParse(raw);
        if (!parsed.success) return finish(errorResponse(zodToAppError(parsed.error), headers));
        input = parsed.data;
      }

      const params = (await context?.params) ?? {};
      const ctx: HandlerContext<I> = { input, user, req, params, ip, requestId };

      for (const spec of opts.rateLimits ?? []) {
        const key = spec.by === "ip" ? ip : spec.by === "user" ? (user?.userId ?? ip) : spec.by(ctx);
        const hit = await hitRateLimit(spec.rule, key);
        if (!hit.allowed) {
          recordAuthEvent("rate_limited", { userId: user?.userId, ip, route, code: spec.rule.name, requestId });
          return finish(errorResponse({ code: "rate_limited", message: "Too many tries. Please wait and try again." }, headers, hit.retryAfter));
        }
      }

      let claimId: string | undefined;
      if (opts.idempotent) {
        const key = req.headers.get("idempotency-key");
        if (!key) return finish(errorResponse({ code: "invalid", message: "Send an Idempotency-Key header with this request." }, headers));
        const scope = `${user?.userId ?? `ip:${ip}`}:${method}:${route}`;
        const claim = await claimIdempotencyKey(key, scope, input ?? null);
        if (claim.kind === "bad_key") return finish(errorResponse({ code: "invalid", message: "The Idempotency-Key must be 8–100 letters, digits, - or _." }, headers));
        if (claim.kind === "mismatch") return finish(errorResponse({ code: "conflict", message: "This Idempotency-Key was already used for a different request." }, headers));
        if (claim.kind === "busy") return finish(errorResponse({ code: "conflict", message: "This request is still being processed. Please wait a moment." }, headers, 2));
        if (claim.kind === "replay") {
          headers.set("idempotent-replay", "true");
          return finish(json(claim.body, claim.status, headers));
        }
        claimId = claim.id;
      }

      let result: Result<O> | Response;
      try {
        result = await opts.run(ctx);
      } catch (e) {
        if (claimId) await settleIdempotencyKey(claimId, 500, null).catch(() => undefined);
        throw e;
      }
      if (result instanceof Response) {
        if (claimId) await settleIdempotencyKey(claimId, 0, null);
        return finish(result);
      }
      const status = result.ok ? (opts.successStatus ?? 200) : STATUS[result.error.code];
      const body = result.ok ? result : { ok: false, error: result.error };
      if (claimId) await settleIdempotencyKey(claimId, status, body);
      return finish(json(body, status, headers));
    } catch (e) {
      if (e instanceof HttpError) return finish(errorResponse(e.toAppError(), headers, e.retryAfter));
      if (e instanceof z.ZodError) return finish(errorResponse(zodToAppError(e), headers));
      if (e instanceof EnvError) {
        log.error("server_misconfigured", { requestId, route, problems: e.problems.join("; ") });
        return finish(errorResponse({ code: "unavailable", message: "The service isn't available right now." }, headers, 30));
      }
      log.error("request_failed", { requestId, route, method, userId: user?.userId, ...errorFields(e) });
      return finish(errorResponse({ code: "unknown", message: `${GENERIC_MESSAGE} (ref ${requestId.slice(0, 8)})` }, headers));
    }
  };
}
