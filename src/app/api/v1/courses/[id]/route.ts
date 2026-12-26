import { coursePatchInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam, slugParam } from "@/server/http/params";
import { courseDetail } from "@/server/services/catalogue-read";
import { deleteCourse, updateCourse } from "@/server/services/catalogue-write";

export const maxDuration = 10;

/** Public course page: outline only (lesson bodies only for free-preview lessons). */
export const GET = handler({ access: "public", cache: "cdn-1m", run: ({ params }) => courseDetail(slugParam(params, "id")) });

export const PATCH = handler({
  access: "courses.manage",
  input: coursePatchInput,
  run: ({ user, input, params }) => updateCourse(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "courses.manage", run: ({ user, params }) => deleteCourse(user!, idParam(params, "id")) });
