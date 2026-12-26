import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));
const api = vi.fn();
vi.mock("@/services/http", () => ({ api: (...args: unknown[]) => api(...args) }));

import { createApiPaymentsService } from "@/services/paymentsApi";
import type { PaymentsService } from "@/services/payments";
import type { Store } from "@/services/core";

const settled = { payment: { _id: "fee1", amount: 12999, status: "success", receiptNo: "FETA/26-27/0001" }, enrollment: { _id: "enr1" } };

function service(currentUser: { role: string } | null) {
  const store = { currentUser, secondStepPending: false, activeStudent: { _id: "" }, upsertServerPeople: vi.fn() } as unknown as Store;
  return createApiPaymentsService(store, {} as PaymentsService);
}

describe("API payments service: who may start a payment", () => {
  beforeEach(() => {
    api.mockReset();
    // A 100% coupon settles at once, so no checkout window is needed in the test.
    api.mockResolvedValue({ ok: true, data: { paymentId: "fee1", settled } });
  });

  it("leaves the session check to the server when the page still holds the store from before sign-in", async () => {
    // Right after a website registration the page's store has no user yet, but the browser has the new session.
    const res = await service(null).purchaseCourse({ courseId: "course_03_expert_online", paymentMode: "UPI" });
    expect(api).toHaveBeenCalledWith("/api/v1/payments/order", expect.objectContaining({ method: "POST" }));
    expect(res.ok).toBe(true);
  });

  it("stops staff before calling the API", async () => {
    const res = await service({ role: "admin" }).payFullOnline({ courseId: "course_03_expert", mode: "UPI" });
    expect(res.ok).toBe(false);
    expect(api).not.toHaveBeenCalled();
  });

  it("passes the server's 401 through when nobody is signed in", async () => {
    api.mockResolvedValueOnce({ ok: false, error: { code: "unauthenticated", message: "Please sign in again." } });
    const res = await service(null).payFullOnline({ courseId: "course_03_expert", mode: "UPI" });
    expect(res).toEqual({ ok: false, error: { code: "unauthenticated", message: "Please sign in again." } });
  });
});
