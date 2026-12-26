import "server-only";
import type { ClientSession } from "mongodb";
import type { Batch, FeePayment, Student } from "@/data/types";
import { SITE_HOST } from "@/lib/site";
import { formatINR } from "@/lib/utils";
import { col } from "../db/collections";
import { queueMessage } from "./outbox";

/**
 * The words of each message, the same as the browser demo sends (src/context/LMSContext.tsx), queued in the
 * caller's transaction. `dedupeKey` names the one thing each message is about.
 */

async function academySettings(session?: ClientSession) {
  const academy = await col("settings").findOne({ _id: "academy" }, { session, projection: { shortName: 1, feeReminderTemplate: 1 } });
  return {
    shortName: typeof academy?.shortName === "string" && academy.shortName ? academy.shortName : "FETA",
    feeReminderTemplate: typeof academy?.feeReminderTemplate === "string" ? academy.feeReminderTemplate : "",
  };
}
const shortName = async (session?: ClientSession) => (await academySettings(session)).shortName;

type Who = Pick<Student, "_id" | "name" | "email" | "phone">;
const to = (s: Who) => ({ name: s.name, email: s.email, phone: s.phone, studentId: s._id });

export async function queueRegistrationMessage(student: Who & Pick<Student, "rollNo">, courseTitle: string, session?: ClientSession) {
  const academy = await shortName(session);
  await queueMessage(
    {
      event: "registration",
      to: to(student),
      subject: `Welcome to ${academy}, ${student.name}`,
      body: `Hi ${student.name}, your registration for ${courseTitle} is done. Roll no ${student.rollNo}. Sign in at ${SITE_HOST}/login with your email or phone and a one-time code. — ${academy}`,
      dedupeKey: `registration:${student._id}`,
    },
    session
  );
}

export async function queueReceiptMessage(student: Who, payment: Pick<FeePayment, "_id" | "receiptNo" | "amount" | "mode">, courseTitle: string, session?: ClientSession) {
  const academy = await shortName(session);
  await queueMessage(
    {
      event: "fee_receipt",
      to: to(student),
      subject: `Fee receipt ${payment.receiptNo}`,
      body: `Hi ${student.name}, we received ${formatINR(payment.amount)} for ${courseTitle} (receipt ${payment.receiptNo}, ${payment.mode}). Download it from Fees & Payments at ${SITE_HOST}/student/fees. — ${academy}`,
      dedupeKey: `receipt:${payment._id}`,
    },
    session
  );
}

export async function queueBatchMessage(student: Who, batch: Pick<Batch, "_id" | "name" | "code" | "startDate" | "timing">, courseTitle: string, key: string, session?: ClientSession) {
  const academy = await shortName(session);
  await queueMessage(
    {
      event: "batch_assigned",
      to: to(student),
      subject: `Your FETA batch: ${batch.name}`,
      body: `Hi ${student.name}, you are in batch ${batch.name} (${batch.code}) for ${courseTitle}. Classes start ${batch.startDate}, ${batch.timing}. — ${academy}`,
      dedupeKey: `batch:${key}`,
    },
    session
  );
}

export async function queueFeeReminder(student: Who, amount: number, courseTitle: string, key: string, session?: ClientSession): Promise<boolean> {
  const academy = await academySettings(session);
  const template =
    academy.feeReminderTemplate ||
    "Hi {name}, {amount} is due for {course}. Pay online from Fees & Payments in the FETA LMS, or at the FETA centre. — {academy}";
  return queueMessage(
    {
      event: "fee_reminder",
      to: to(student),
      subject: `Fee reminder: ${courseTitle}`,
      body: template
        .replaceAll("{name}", student.name)
        .replaceAll("{amount}", formatINR(amount))
        .replaceAll("{course}", courseTitle)
        .replaceAll("{academy}", academy.shortName),
      dedupeKey: `reminder:${key}`,
    },
    session
  );
}
