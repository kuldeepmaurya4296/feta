import "server-only";

/**
 * Structured logs (one JSON line each) for Vercel's log view. Never log a phone, email, OTP, password,
 * token or request body: pass ids and masked values only (docs/backend/09-testing.md §8).
 */
type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, string | number | boolean | null | undefined>;

function write(level: Level, msg: string, fields: Fields = {}) {
  if (level === "debug" && process.env.LOG_LEVEL !== "debug") return;
  const line = JSON.stringify({ level, msg, at: new Date().toISOString(), ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  debug: (msg: string, fields?: Fields) => write("debug", msg, fields),
  info: (msg: string, fields?: Fields) => write("info", msg, fields),
  warn: (msg: string, fields?: Fields) => write("warn", msg, fields),
  error: (msg: string, fields?: Fields) => write("error", msg, fields),
};

/** Removes connection strings (which carry the database password) and bearer tokens from text bound for logs. */
export function redact(text: string): string {
  return text
    .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, "mongodb://…")
    .replace(/(bearer\s+)[\w.~+/=-]+/gi, "$1…")
    .replace(/(password|passwd|pwd|secret|token)=([^&\s"']+)/gi, "$1=…");
}

/** Error name and message only; stack traces stay out of user responses but are useful in logs. */
export function errorFields(e: unknown): Fields {
  if (e instanceof Error) {
    return { error: e.name, detail: redact(e.message).slice(0, 300), stack: redact(e.stack?.split("\n").slice(0, 4).join(" | ") ?? "") };
  }
  return { error: "non_error_thrown" };
}

/** "a•••@learnatfeta.com" */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return domain ? `${user.slice(0, 1)}•••@${domain}` : "•••";
}

/** "•••••43210" */
export const maskPhone = (phone: string): string => `•••••${phone.replace(/\D/g, "").slice(-5)}`;

/** Drops the last block of an IPv4 address and the last 80 bits of an IPv6 address. */
export function maskIp(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  if (ip.includes(".")) return ip.split(".").slice(0, 3).concat("0").join(".");
  return `${ip.split(":").slice(0, 3).join(":")}::`;
}
