import { createHash } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PERSISTED_DOCUMENTS, MY_FEES } from "@/lib/graphql/documents";
import { fetchMyFees, gqlFetch } from "@/services/graphql";

/** The persisted queries and the browser's GraphQL fetch (05-graphql-api.md §1, §4). */

afterEach(() => vi.unstubAllGlobals());

const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

describe("persisted documents", () => {
  test("each hash is the sha256 of its text, and names and hashes are unique", () => {
    for (const d of PERSISTED_DOCUMENTS) expect(createHash("sha256").update(d.text).digest("hex"), d.name).toBe(d.hash);
    expect(new Set(PERSISTED_DOCUMENTS.map((d) => d.hash)).size).toBe(PERSISTED_DOCUMENTS.length);
    expect(new Set(PERSISTED_DOCUMENTS.map((d) => d.name)).size).toBe(PERSISTED_DOCUMENTS.length);
  });

  test("no query is a mutation", () => {
    for (const d of PERSISTED_DOCUMENTS) expect(d.text.trimStart().startsWith("query "), d.name).toBe(true);
  });
});

describe("gqlFetch", () => {
  test("sends the hash, never the query text", async () => {
    const fetchMock = reply(200, { data: { myFees: { due: 0 } } });
    vi.stubGlobal("fetch", fetchMock);
    await gqlFetch(MY_FEES);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    const body = JSON.parse(String(init.body));
    expect(body.query).toBeUndefined();
    expect(body.extensions.persistedQuery.sha256Hash).toBe(MY_FEES.hash);
  });

  test("errors keep their code: GraphQL errors, the REST refusal shape, and bad statuses", async () => {
    vi.stubGlobal("fetch", reply(200, { data: null, errors: [{ message: "This is for students only.", extensions: { code: "forbidden" } }] }));
    expect(await gqlFetch(MY_FEES)).toEqual({ ok: false, error: { code: "forbidden", message: "This is for students only." } });

    vi.stubGlobal("fetch", reply(401, { ok: false, error: { code: "unauthenticated", message: "Please sign in." } }));
    expect(await gqlFetch(MY_FEES)).toMatchObject({ ok: false, error: { code: "unauthenticated" } });

    vi.stubGlobal("fetch", reply(200, { errors: [{ message: "x", extensions: { code: "SOMETHING_ELSE" } }] }));
    expect(await gqlFetch(MY_FEES)).toMatchObject({ ok: false, error: { code: "unknown" } });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>bad gateway</html>", { status: 502 })));
    expect(await gqlFetch(MY_FEES)).toMatchObject({ ok: false, error: { code: "unavailable" } });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await gqlFetch(MY_FEES)).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });

  test("myFees rows lose GraphQL nulls, so they fit the page's FeePayment type", async () => {
    vi.stubGlobal("fetch", reply(200, { data: { myFees: { totalCourseFee: 10, paid: 0, due: 10, courses: [], payments: [{ _id: "f1", courseId: null, amount: 10 }], refunds: [] } } }));
    const res = await fetchMyFees();
    expect(res.ok && res.data.payments[0]).toEqual({ _id: "f1", amount: 10 });
  });
});
