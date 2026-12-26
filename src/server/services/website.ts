import "server-only";
import type { Collection } from "mongodb";
import type { z } from "zod";
import type { AcademySettings, FAQItem, LandingContent, Reel, RoadmapStep } from "@/data/types";
import { fail, ok, type Result } from "@/lib/result";
import type { faqFields, faqPatchInput, landingPatchInput, reelFields, reelPatchInput, roadmapFields, roadmapPatchInput } from "@/lib/schemas/website";
import { col } from "../db/collections";
import type { SessionUser } from "../auth/session";
import { newId } from "../ids";
import { audit, cacheFor, invalidate, nowIso, TAGS } from "./common";

/** Website CMS: the public read is cached (tag `website`); edits need `website.manage`. */

type Input<S extends z.ZodType> = z.infer<S>;

/** Academy details anyone may see (footer, contact page, certificates). Templates and rules stay private. */
export type PublicAcademy = Pick<AcademySettings, "name" | "shortName" | "city" | "address" | "helpline" | "email">;

export interface PublicWebsite {
  academy: PublicAcademy;
  landing: LandingContent;
  reels: Reel[];
  faqs: FAQItem[];
  roadmap: RoadmapStep[];
}

const ACADEMY_PUBLIC = { _id: 0, name: 1, shortName: 1, city: 1, address: 1, helpline: 1, email: 1 } as const;

async function settingsDoc<T>(id: "academy" | "landing", projection?: Record<string, 0 | 1>): Promise<T> {
  const doc = await col("settings").findOne({ _id: id }, { projection: projection ?? { _id: 0 } });
  return (doc ?? {}) as T;
}

/** Straight from the database (no cache). Exported for tests. */
export async function loadPublicWebsite(): Promise<PublicWebsite> {
  const [academy, landing, reels, faqs, roadmap] = await Promise.all([
    settingsDoc<PublicAcademy>("academy", ACADEMY_PUBLIC),
    settingsDoc<LandingContent>("landing"),
    col("reels").find({ published: true }).sort({ order: 1 }).toArray(),
    col("faqs").find({ published: true }).sort({ order: 1 }).toArray(),
    col("roadmap").find({ published: true }).sort({ order: 1 }).toArray(),
  ]);
  return { academy, landing, reels, faqs, roadmap };
}

export async function publicWebsite(): Promise<PublicWebsite> {
  "use cache";
  cacheFor(TAGS.website);
  return loadPublicWebsite();
}

/** Everything, drafts included, for Admin → Website. */
export async function adminWebsite() {
  const [landing, reels, faqs, roadmap] = await Promise.all([
    settingsDoc<LandingContent>("landing"),
    col("reels").find({}).sort({ order: 1 }).toArray(),
    col("faqs").find({}).sort({ order: 1 }).toArray(),
    col("roadmap").find({}).sort({ order: 1 }).toArray(),
  ]);
  return ok({ landing, reels, faqs, roadmap });
}

const changed = () => invalidate(TAGS.website);
const notFound = (what: string) => fail("not_found", `This ${what} doesn't exist any more. Refresh the page.`);

/** Top-level fields of the patch replace the saved ones, as in the browser store. */
export async function updateLanding(user: SessionUser, patch: Input<typeof landingPatchInput>): Promise<Result<LandingContent>> {
  if (!Object.keys(patch).length) return fail("invalid", "Nothing to save.");
  const doc = await col("settings").findOneAndUpdate(
    { _id: "landing" },
    { $set: patch },
    { upsert: true, returnDocument: "after", projection: { _id: 0 } }
  );
  await audit(user, { entity: "website", entityId: "landing", action: "updated", summary: `Changed landing text: ${Object.keys(patch).join(", ")}` });
  changed();
  return ok(doc as unknown as LandingContent);
}

/** Reels, FAQs and roadmap steps share one shape of edit. */
function items<T extends { _id: string; createdAt: string }>(name: "reels" | "faqs" | "roadmap", what: string, label: (t: T) => string) {
  // The three collections hold different item types; this one generic view keeps the code in one place.
  const c = () => col(name) as unknown as Collection<T>;
  return {
    async add(user: SessionUser, input: Omit<T, "_id" | "createdAt">): Promise<Result<T>> {
      const item = { ...input, _id: newId(), createdAt: nowIso() } as T;
      await c().insertOne(item as never);
      await audit(user, { entity: what, entityId: item._id, action: "created", summary: `Added ${what} ${label(item)}` });
      changed();
      return ok(item);
    },
    async update(user: SessionUser, id: string, patch: Partial<Omit<T, "_id" | "createdAt">>): Promise<Result<T>> {
      const doc = (await c().findOneAndUpdate({ _id: id } as never, { $set: patch as never }, { returnDocument: "after" })) as T | null;
      if (!doc) return notFound(what);
      await audit(user, { entity: what, entityId: id, action: "updated", summary: `Updated ${what} ${label(doc)}` });
      changed();
      return ok(doc);
    },
    async remove(user: SessionUser, id: string): Promise<Result<true>> {
      const doc = (await c().findOneAndDelete({ _id: id } as never)) as T | null;
      if (!doc) return notFound(what);
      await audit(user, { entity: what, entityId: id, action: "deleted", summary: `Deleted ${what} ${label(doc)}` });
      changed();
      return ok(true);
    },
  };
}

export const reels = items<Reel>("reels", "reel", (r) => r.title);
export const faqs = items<FAQItem>("faqs", "FAQ", (f) => f.question.slice(0, 80));
export const roadmap = items<RoadmapStep>("roadmap", "roadmap step", (r) => r.title);

export const addReel = (user: SessionUser, input: Input<typeof reelFields>) => reels.add(user, input);
export const updateReel = (user: SessionUser, id: string, patch: Input<typeof reelPatchInput>) => reels.update(user, id, patch);
export const setReelPublished = (user: SessionUser, id: string, published: boolean) => reels.update(user, id, { published });
export const addFaq = (user: SessionUser, input: Input<typeof faqFields>) => faqs.add(user, input);
export const updateFaq = (user: SessionUser, id: string, patch: Input<typeof faqPatchInput>) => faqs.update(user, id, patch);

async function courseExists(courseId: string | undefined) {
  return !courseId || Boolean(await col("courses").findOne({ _id: courseId }, { projection: { _id: 1 } }));
}

export async function addRoadmapStep(user: SessionUser, input: Input<typeof roadmapFields>) {
  if (!(await courseExists(input.courseId))) return fail("invalid", "Choose a course.", "courseId");
  return roadmap.add(user, input);
}

export async function updateRoadmapStep(user: SessionUser, id: string, patch: Input<typeof roadmapPatchInput>) {
  if (!(await courseExists(patch.courseId))) return fail("invalid", "Choose a course.", "courseId");
  return roadmap.update(user, id, patch);
}
