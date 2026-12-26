import "server-only";
import { z } from "zod";

/**
 * The one place server code reads environment variables. Values are checked with zod the first time they
 * are needed (never at import), so `next build` works with no database or secrets set.
 * Error messages name the variable and the rule, never the value.
 */

/** Empty strings in .env mean "not set" (for numbers and flags too, so `SMTP_PORT=` takes the default). */
const blankIsUnset = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const num = (def: number, max: number) => z.preprocess(blankIsUnset, z.coerce.number().int().min(1).max(max).default(def));
const flag = (def: boolean) =>
  z.preprocess(
    blankIsUnset,
    z
      .enum(["true", "false", "1", "0"])
      .optional()
      .transform((v) => (v === undefined ? def : v === "true" || v === "1"))
  );
const optional = (schema: z.ZodString) => z.preprocess(blankIsUnset, schema.optional());

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
    VERCEL_GIT_PULL_REQUEST_ID: optional(z.string().regex(/^\d+$/)),
    VERCEL_GIT_COMMIT_SHA: optional(z.string()),
    VERCEL_REGION: optional(z.string()),

    NEXT_PUBLIC_SITE_URL: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.url().default("http://localhost:3000")),
    APP_TIMEZONE: z.preprocess(blankIsUnset, z.string().default("Asia/Kolkata")),
    LOG_LEVEL: z.preprocess(blankIsUnset, z.enum(["info", "debug"]).default("info")),

    MONGODB_URI: optional(z.string().regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://")),
    MONGODB_DB_NAME: optional(z.string().regex(/^[A-Za-z0-9_-]{1,38}$/, "letters, digits, _ and - only")),
    MONGODB_MAX_POOL_SIZE: num(5, 50),

    AUTH_SECRET: optional(z.string().min(32, "must be at least 32 characters")),
    NEXTAUTH_SECRET: optional(z.string().min(32, "must be at least 32 characters")),
    CRON_SECRET: optional(z.string().min(16, "must be at least 16 characters")),

    SESSION_TTL_DAYS: num(7, 90),
    OTP_EXPIRY_MINUTES: num(5, 30),
    OTP_MAX_ATTEMPTS: num(5, 10),
    OTP_RESEND_SECONDS: num(60, 600),
    OTP_DAILY_LIMIT: num(10, 100),
    EMAIL_DAILY_LIMIT: num(450, 2000),
    /** The database plan's storage in MB (Atlas Free 512); the hourly check alerts admins at 80%. */
    ATLAS_STORAGE_LIMIT_MB: num(512, 4_000_000),
    GRAPHQL_PERSISTED_ONLY: flag(false),

    /** Browser demo helpers (codes shown on screen). Never honoured on a Production deployment. */
    NEXT_PUBLIC_DEMO_MODE: flag(false),
    /** Sign-in through the API (NextAuth + MongoDB) instead of the browser store. Development and Preview only until M10. */
    NEXT_PUBLIC_API_AUTH: flag(false),
    NEXTAUTH_URL: optional(z.string()),

    GOOGLE_CLIENT_ID: optional(z.string()),
    GOOGLE_CLIENT_SECRET: optional(z.string()),

    SMTP_HOST: optional(z.string()),
    SMTP_PORT: z.preprocess(blankIsUnset, z.coerce.number().int().min(1).max(65535).default(465)),
    SMTP_SECURE: flag(true),
    SMTP_USER: optional(z.string()),
    SMTP_PASS: optional(z.string()),
    SMTP_FROM: optional(z.string()),
    /** Catalogue and website screens read and save through the API (M2). Needs NEXT_PUBLIC_API_AUTH too. */
    NEXT_PUBLIC_API_CATALOGUE: flag(false),

    R2_ACCOUNT_ID: optional(z.string().regex(/^[a-f0-9]{32}$/, "must be the 32-character account id")),
    R2_ACCESS_KEY_ID: optional(z.string()),
    R2_SECRET_ACCESS_KEY: optional(z.string()),
    R2_BUCKET_NAME: optional(z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, "must be a valid bucket name")),
    R2_S3_ENDPOINT: optional(z.string().regex(/^https:\/\//, "must start with https://")),
    /** Registration, enrolment and payments through the API (M3). Needs NEXT_PUBLIC_API_AUTH and NEXT_PUBLIC_API_CATALOGUE too. */
    NEXT_PUBLIC_API_PAYMENTS: flag(false),
    NEXT_PUBLIC_API_LEARNING: flag(false),
    NEXT_PUBLIC_API_GRAPHQL: flag(false),
    NEXT_PUBLIC_API_CLASSROOM: flag(false),
    NEXT_PUBLIC_API_ADMIN: flag(false),
    RAZORPAY_KEY_ID: optional(z.string().regex(/^rzp_(test|live)_[A-Za-z0-9]+$/, "must start with rzp_test_ or rzp_live_")),
    RAZORPAY_KEY_SECRET: optional(z.string()),
    RAZORPAY_WEBHOOK_SECRET: optional(z.string()),
    /** A pretend gateway for local runs and tests (no money moves). Refused on Production. */
    RAZORPAY_FAKE: flag(false),
    WHATSAPP_ACCESS_TOKEN: optional(z.string()),
    SMS_API_KEY: optional(z.string()),
  })
  .superRefine((v, ctx) => {
    // A deployed app must have its database and secrets; local runs and builds may leave them out.
    const deployed = v.VERCEL_ENV === "preview" || v.VERCEL_ENV === "production";
    if (!deployed) return;
    const need = (key: keyof typeof v, ok: boolean) => {
      if (!ok) ctx.addIssue({ code: "custom", path: [key], message: "is required on Vercel deployments" });
    };
    need("MONGODB_URI", Boolean(v.MONGODB_URI));
    need("MONGODB_DB_NAME", Boolean(v.MONGODB_DB_NAME));
    need("AUTH_SECRET", Boolean(v.AUTH_SECRET || v.NEXTAUTH_SECRET));
    if (v.VERCEL_ENV === "production") {
      need("CRON_SECRET", Boolean(v.CRON_SECRET));
      if (v.RAZORPAY_FAKE) ctx.addIssue({ code: "custom", path: ["RAZORPAY_FAKE"], message: "must be off on Production" });
    }
  });

export type ServerEnv = z.infer<typeof schema> & {
  /** AUTH_SECRET, or the older NEXTAUTH_SECRET name for the same value. */
  authSecret?: string;
  /** Database to use: one per pull request on Preview, otherwise MONGODB_DB_NAME. */
  dbName?: string;
};

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Server configuration problem: ${problems.join("; ")}`);
    this.name = "EnvError";
  }
}

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new EnvError(parsed.error.issues.map((i) => `${i.path.join(".") || "env"} ${i.message}`));
  }
  const v = parsed.data;
  const dbName =
    v.VERCEL_ENV === "preview" && v.VERCEL_GIT_PULL_REQUEST_ID
      ? `feta_lms_pr_${v.VERCEL_GIT_PULL_REQUEST_ID}`
      : v.MONGODB_DB_NAME;
  cached = { ...v, authSecret: v.AUTH_SECRET ?? v.NEXTAUTH_SECRET, dbName };
  return cached;
}

/** Tests and scripts change process.env; this makes the next env() call read it again. */
export function resetEnvCache() {
  cached = undefined;
}

/** True on the live site. Seed and reset scripts refuse to run there. */
export const isProductionDeployment = () => env().VERCEL_ENV === "production";

/** Demo helpers (codes returned in responses) are on only when asked for and never on Production. */
export const demoCodesAllowed = () => env().NEXT_PUBLIC_DEMO_MODE && !isProductionDeployment() && env().NODE_ENV !== "test";

export const smtpConfigured = () => {
  const e = env();
  return Boolean(e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS);
};

/**
 * Sign-in through the API is on. Off by default; Production keeps it off until launch (M10), so the live
 * site can't be signed in to while the rest of the app still runs on browser data.
 */
export const apiAuthOn = () => env().NEXT_PUBLIC_API_AUTH;

export const googleConfigured = () => Boolean(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);

/** Payments through the API (M3) are on. */
export const apiPaymentsOn = () => env().NEXT_PUBLIC_API_AUTH && env().NEXT_PUBLIC_API_PAYMENTS;
/** Student learning on the API (M4) builds on payments: the student's enrolments come from there. */
export const apiLearningOn = () => apiPaymentsOn() && env().NEXT_PUBLIC_API_LEARNING;
/** The student GraphQL reads (M4), on top of learning. */
export const apiGraphqlOn = () => apiLearningOn() && env().NEXT_PUBLIC_API_GRAPHQL;
/** Attendance, live classes, notices, practical review, assessments, certificates, guest lectures (M5). */
export const apiClassroomOn = () => apiLearningOn() && env().NEXT_PUBLIC_API_CLASSROOM;
/** Students, batches, faculty, staff, enquiries, privacy, settings and logs (M6), on top of the classroom. */
export const apiAdminOn = () => apiClassroomOn() && env().NEXT_PUBLIC_API_ADMIN;
/** Production takes only the queries the app ships (persisted operations); elsewhere any query, for GraphiQL. */
export const graphqlPersistedOnly = () => isProductionDeployment() || env().GRAPHQL_PERSISTED_ONLY;

/** The pretend gateway: asked for, and never on Production (the env check above also refuses it there). */
export const razorpayFake = () => env().RAZORPAY_FAKE && !isProductionDeployment();

export const razorpayConfigured = () => {
  const e = env();
  return Boolean(e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET);
};

export const r2Configured = () => {
  const e = env();
  return Boolean(e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY && e.R2_BUCKET_NAME && (e.R2_S3_ENDPOINT || e.R2_ACCOUNT_ID));
};
