import { z } from "zod";
import { id, optionalText, optionalUrl } from "./common";

export const uploadedFileSchema = z.object({
  name: z.string().min(1),
  url: z.string().min(1),
  sizeBytes: z.number().optional(),
  type: z.string().optional(),
});

/** A practical needs a link or at least one file. */
export const practicalSubmissionSchema = z
  .object({
    lessonId: id,
    projectUrl: optionalUrl,
    notes: optionalText(2000),
    files: z.array(uploadedFileSchema).max(3, "Attach up to 3 files.").default([]),
  })
  .refine((v) => v.projectUrl || v.files.length > 0, { message: "Add a link to your work or attach a file.", path: ["projectUrl"] });

export const practicalReviewSchema = z.object({
  submissionId: id,
  status: z.enum(["approved", "needs_revision"]),
  feedback: optionalText(2000),
});

export const quizAnswersSchema = z.object({
  moduleId: id,
  answers: z.array(z.number().int().min(-1)),
});
