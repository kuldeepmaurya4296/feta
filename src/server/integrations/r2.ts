import "server-only";
import { AwsClient } from "aws4fetch";
import { env, r2Configured } from "../env";
import { HttpError } from "../http/errors";

/**
 * Cloudflare R2 through its S3 API, signed with `aws4fetch` (a few KB, no AWS SDK in the function bundle).
 * Files go browser → R2 with a presigned URL and never through a Vercel function (07-integrations-jobs.md §2).
 */

let client: AwsClient | undefined;
let testStore: R2Like | undefined;

/** What the upload service needs from storage; tests swap in an in-memory version. */
export interface R2Like {
  presignPut(key: string, contentType: string, size: number, expiresSec: number): Promise<string>;
  presignGet(key: string, opts: { contentType: string; attachmentName?: string; expiresSec: number }): Promise<string>;
  head(key: string): Promise<{ size: number; contentType: string } | null>;
  firstBytes(key: string, count: number): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
  /** Server-side upload of a small object (backups). */
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
}

export function setR2ForTests(store: R2Like | undefined) {
  testStore = store;
}

export const storageAvailable = () => Boolean(testStore) || r2Configured();

function base(): { aws: AwsClient; url: (key: string) => string } {
  const e = env();
  if (!r2Configured()) throw new HttpError("unavailable", "File uploads aren't set up yet. Paste a link instead.");
  client ??= new AwsClient({ accessKeyId: e.R2_ACCESS_KEY_ID!, secretAccessKey: e.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" });
  const endpoint = (e.R2_S3_ENDPOINT ?? `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
  // Keys are made by the server (upload id + safe extension), so they need no escaping beyond this.
  return { aws: client, url: (key) => `${endpoint}/${e.R2_BUCKET_NAME}/${key.split("/").map(encodeURIComponent).join("/")}` };
}

async function signedUrl(url: string, method: string, headers: Record<string, string>, expiresSec: number) {
  const { aws } = base();
  const u = new URL(url);
  u.searchParams.set("X-Amz-Expires", String(expiresSec));
  const signed = await aws.sign(u.toString(), { method, headers, aws: { signQuery: true, allHeaders: true } });
  return signed.url;
}

const realR2: R2Like = {
  // Content-Type and Content-Length are signed, so the browser can't upload a different type or size.
  presignPut: (key, contentType, size, expiresSec) =>
    signedUrl(base().url(key), "PUT", { "content-type": contentType, "content-length": String(size) }, expiresSec),

  presignGet: (key, opts) => {
    const u = new URL(base().url(key));
    u.searchParams.set("response-content-type", opts.contentType);
    if (opts.attachmentName) {
      u.searchParams.set("response-content-disposition", `attachment; filename="${opts.attachmentName.replace(/[^\w.-]/g, "_")}"`);
    }
    return signedUrl(u.toString(), "GET", {}, opts.expiresSec);
  },

  async head(key) {
    const { aws, url } = base();
    const res = await aws.fetch(url(key), { method: "HEAD" });
    if (res.status === 404) return null;
    if (!res.ok) throw new HttpError("unavailable", "File storage didn't answer. Please try again.");
    return { size: Number(res.headers.get("content-length") ?? 0), contentType: res.headers.get("content-type") ?? "" };
  },

  async firstBytes(key, count) {
    const { aws, url } = base();
    const res = await aws.fetch(url(key), { headers: { range: `bytes=0-${count - 1}` } });
    if (res.status === 404) return null;
    if (!res.ok) throw new HttpError("unavailable", "File storage didn't answer. Please try again.");
    return new Uint8Array(await res.arrayBuffer()).slice(0, count);
  },

  async remove(key) {
    const { aws, url } = base();
    const res = await aws.fetch(url(key), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new HttpError("unavailable", "File storage didn't answer. Please try again.");
  },

  async put(key, body, contentType) {
    const { aws, url } = base();
    const res = await aws.fetch(url(key), { method: "PUT", body: body as BodyInit, headers: { "content-type": contentType, "content-length": String(body.byteLength) } });
    if (!res.ok) throw new HttpError("unavailable", `File storage refused the upload (${res.status}).`);
  },
};

export const r2 = (): R2Like => testStore ?? realR2;
