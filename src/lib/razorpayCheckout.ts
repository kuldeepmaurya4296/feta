/**
 * Opens Razorpay Checkout for an order the server made (POST /api/v1/payments/order). The script is loaded
 * only now, on checkout, never on other pages. With the pretend gateway (RAZORPAY_FAKE, never on Production)
 * no script loads: the server's order already says what a success or a decline would return.
 *
 * Checkout gives back a payment id and a signature; the page sends both to /payments/verify, and only the
 * server decides whether the payment counts.
 */

export interface CheckoutOrder {
  orderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string;
  gateway: "razorpay" | "fake";
  name: string;
  description: string;
  prefill?: { name: string; email: string; contact: string };
  fake?: { paymentId: string; signature: string; failPaymentId: string; failSignature: string };
}

export type CheckoutResult =
  | { kind: "paid"; orderId: string; paymentId: string; signature: string }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", cb: (res: { error?: { description?: string } }) => void): void;
}
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

let loading: Promise<RazorpayCtor | null> | null = null;

function loadScript(): Promise<RazorpayCtor | null> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  loading ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(w.Razorpay ?? null);
    s.onerror = () => {
      loading = null;
      resolve(null);
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** `simulateFailure` works only with the pretend gateway (demo pages offer it). */
export async function openCheckout(order: CheckoutOrder, opts: { simulateFailure?: boolean } = {}): Promise<CheckoutResult> {
  if (order.gateway === "fake") {
    if (!order.fake) return { kind: "error", message: "The test gateway didn't answer." };
    return opts.simulateFailure
      ? { kind: "paid", orderId: order.orderId, paymentId: order.fake.failPaymentId, signature: order.fake.failSignature }
      : { kind: "paid", orderId: order.orderId, paymentId: order.fake.paymentId, signature: order.fake.signature };
  }
  const Razorpay = await loadScript();
  if (!Razorpay) return { kind: "error", message: "The payment page couldn't load. Check your internet connection and try again." };
  return new Promise<CheckoutResult>((resolve) => {
    let done = false;
    const finish = (r: CheckoutResult) => {
      if (!done) {
        done = true;
        resolve(r);
      }
    };
    const rzp = new Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: order.name,
      description: order.description,
      prefill: order.prefill,
      theme: { color: "#0d9488" },
      handler: (res: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
        finish({ kind: "paid", orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature }),
      modal: { ondismiss: () => finish({ kind: "cancelled" }), confirm_close: true },
    });
    // A declined card stays inside Checkout (the student can try another way); closing it then cancels.
    rzp.on("payment.failed", () => undefined);
    rzp.open();
  });
}
