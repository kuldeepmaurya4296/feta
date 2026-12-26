import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env, razorpayConfigured, razorpayFake } from "../env";
import { HttpError } from "../http/errors";
import { errorFields, log } from "../log";

/**
 * Razorpay over `fetch` (no SDK, 07-integrations-jobs.md §1). Amounts here are in paise; the rest of the app
 * works in whole rupees. With RAZORPAY_FAKE (never on Production) or in tests a pretend gateway answers
 * instead, so the whole flow runs without moving money.
 */

export interface RzpOrder {
  id: string;
  amount: number;
  currency: "INR";
  receipt?: string;
  status: string;
}

export interface RzpPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  /** created | authorized | captured | refunded | failed */
  status: string;
  method?: string;
  error_description?: string | null;
  created_at?: number;
}

export interface RzpRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: string;
}

export interface Gateway {
  /** "fake" pages skip the Razorpay script and pay with a pretend payment id. */
  kind: "razorpay" | "fake";
  keyId: string;
  createOrder(input: { amountPaise: number; receipt: string; notes?: Record<string, string> }): Promise<RzpOrder>;
  fetchPayment(paymentId: string): Promise<RzpPayment>;
  orderPayments(orderId: string): Promise<RzpPayment[]>;
  refund(paymentId: string, input: { amountPaise: number; receipt: string; notes?: Record<string, string> }): Promise<RzpRefund>;
  /** Checkout's signature: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
  checkoutSignatureValid(orderId: string, paymentId: string, signature: string): boolean;
}

const API = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 10_000;

export const hmacHex = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

/** Constant-time compare of two hex strings. */
export function sameHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[a-f0-9]+$/i.test(a)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

function realGateway(): Gateway {
  const e = env();
  const keyId = e.RAZORPAY_KEY_ID!;
  const secret = e.RAZORPAY_KEY_SECRET!;
  const auth = `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`;

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { authorization: auth, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (err) {
      log.error("razorpay_unreachable", { path: path.split("/")[1], ...errorFields(err) });
      throw new HttpError("unavailable", "The payment gateway isn't answering. Please try again in a minute.", undefined, 30);
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string; code?: string } };
    if (!res.ok) {
      // Razorpay's description is safe to log (no card data); the key never is.
      log.warn("razorpay_error", { path: path.split("/")[1], status: res.status, code: data.error?.code });
      if (res.status >= 500) throw new HttpError("unavailable", "The payment gateway is busy. Please try again in a minute.", undefined, 30);
      throw new HttpError("invalid", data.error?.description ?? "The payment gateway refused this request.");
    }
    return data;
  }

  return {
    kind: "razorpay",
    keyId,
    createOrder: (i) => call<RzpOrder>("POST", "/orders", { amount: i.amountPaise, currency: "INR", receipt: i.receipt.slice(0, 40), notes: i.notes }),
    fetchPayment: (id) => call<RzpPayment>("GET", `/payments/${encodeURIComponent(id)}`),
    orderPayments: async (id) => (await call<{ items: RzpPayment[] }>("GET", `/orders/${encodeURIComponent(id)}/payments`)).items ?? [],
    refund: (paymentId, i) =>
      call<RzpRefund>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: i.amountPaise, receipt: i.receipt.slice(0, 40), notes: i.notes }),
    checkoutSignatureValid: (orderId, paymentId, signature) => sameHex(hmacHex(secret, `${orderId}|${paymentId}`), signature),
  };
}

/**
 * The pretend gateway. Orders live in this process; a payment id `pay_fake_<n>` succeeds and
 * `pay_fake_fail_<n>` fails, and the "signature" is the HMAC with a fixed test secret, which the fake page
 * helper gets from the order response. Nothing here works with real keys.
 */
export const FAKE_SECRET = "feta-fake-gateway";
type FakeState = { orders: Map<string, RzpOrder>; payments: Map<string, RzpPayment>; refunds: RzpRefund[]; failRefunds: boolean };
const g = globalThis as typeof globalThis & { _fetaFakeRzp?: FakeState };
const fakeState = (): FakeState => (g._fetaFakeRzp ??= { orders: new Map(), payments: new Map(), refunds: [], failRefunds: false });

function fakeGateway(): Gateway {
  const s = fakeState();
  const paymentFor = (paymentId: string, orderId: string): RzpPayment => {
    const order = s.orders.get(orderId);
    const failed = paymentId.startsWith("pay_fake_fail_");
    return {
      id: paymentId,
      order_id: orderId,
      amount: order?.amount ?? 0,
      currency: "INR",
      status: failed ? "failed" : "captured",
      method: "upi",
      error_description: failed ? "Payment declined by the bank (test)." : null,
      created_at: Math.floor(Date.now() / 1000),
    };
  };
  return {
    kind: "fake",
    keyId: "rzp_test_fake",
    async createOrder(i) {
      const order: RzpOrder = { id: `order_fake_${randomBytes(8).toString("hex")}`, amount: i.amountPaise, currency: "INR", receipt: i.receipt, status: "created" };
      s.orders.set(order.id, order);
      return order;
    },
    async fetchPayment(id) {
      const p = s.payments.get(id);
      if (!p) throw new HttpError("invalid", "The payment gateway doesn't know this payment.");
      return p;
    },
    async orderPayments(orderId) {
      return [...s.payments.values()].filter((p) => p.order_id === orderId);
    },
    async refund(paymentId, i) {
      if (s.failRefunds) throw new HttpError("invalid", "The refund was refused by the gateway (test).");
      const r: RzpRefund = { id: `rfnd_fake_${randomBytes(6).toString("hex")}`, payment_id: paymentId, amount: i.amountPaise, status: "processed" };
      s.refunds.push(r);
      return r;
    },
    checkoutSignatureValid(orderId, paymentId, signature) {
      if (!sameHex(hmacHex(FAKE_SECRET, `${orderId}|${paymentId}`), signature)) return false;
      // The fake records the payment once its signature is shown, as Razorpay would have after checkout.
      if (!s.payments.has(paymentId)) s.payments.set(paymentId, paymentFor(paymentId, orderId));
      return true;
    },
  };
}

let testGateway: Gateway | undefined;

/** Tests swap in their own gateway (or the fake) and can reset the fake's memory. */
export function setGatewayForTests(gw: Gateway | undefined) {
  testGateway = gw;
}
export function fakeGatewayForTests(opts: { failRefunds?: boolean } = {}) {
  g._fetaFakeRzp = { orders: new Map(), payments: new Map(), refunds: [], failRefunds: opts.failRefunds ?? false };
  return { gateway: fakeGateway(), state: fakeState() };
}

/** The gateway to use now, or a 503 when payments aren't set up. */
export function gateway(): Gateway {
  if (testGateway) return testGateway;
  if (razorpayFake()) return fakeGateway();
  if (razorpayConfigured()) return realGateway();
  throw new HttpError("unavailable", "Online payments aren't set up yet. Please pay at the FETA centre.", undefined, 60);
}

/** Webhook signature: HMAC-SHA256 of the raw body with the webhook secret (a different secret from the key). */
export function webhookSignatureValid(rawBody: string, signature: string | null): boolean {
  const secret = razorpayFake() ? FAKE_SECRET : env().RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  return sameHex(hmacHex(secret, rawBody), signature);
}
