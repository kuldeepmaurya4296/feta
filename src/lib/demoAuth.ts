/**
 * Browser-demo password check. NOT secure: it only lets the demo tell a right password from a wrong one.
 * The server hashes passwords with bcrypt/argon2 and never sends the hash to the browser.
 */
export function demoPasswordHash(password: string): string {
  const text = `feta-demo:${password}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `demo$${(h >>> 0).toString(36)}`;
}

/** Password every seed account starts with (shown on the login page in demo mode only). */
export const DEMO_PASSWORD = "feta@123";

/** Six-digit one-time code. The server makes and checks these; the demo keeps them in memory. */
export function makeOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
