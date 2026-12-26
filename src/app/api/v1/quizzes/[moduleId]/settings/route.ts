import { quizSettingsInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { updateQuizSettings } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PUT = handler({
  access: "courses.manage",
  input: quizSettingsInput,
  run: ({ user, input, params }) => updateQuizSettings(user!, idParam(params, "moduleId"), input),
});
