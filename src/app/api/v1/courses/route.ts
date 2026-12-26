import { z } from "zod";
import { courseCreateInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { listCourses } from "@/server/services/catalogue-read";
import { addCourse } from "@/server/services/catalogue-write";

export const maxDuration = 10;

const query = z.object({
  category: z.string().trim().max(100).optional(),
  format: z.enum(["offline", "live", "recorded"]).optional(),
  level: z.string().trim().max(40).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().trim().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = handler({ access: "public", cache: "cdn-1m", input: query, run: ({ input }) => listCourses(input) });

export const POST = handler({
  access: "courses.manage",
  input: courseCreateInput,
  successStatus: 201,
  run: ({ user, input }) => addCourse(user!, input),
});
