import "server-only";
import type { Db, Document } from "mongodb";
import { PROTECTED_DB_NAMES } from "./seed";

/** The seeded student every load-test student copies: in the live batch, with a sign-in. */
const TEMPLATE = "stu_09";
export const MAX_LOAD_STUDENTS = 2000;

/**
 * Adds `count` students for the k6 load tests (tests/load): `load-001@load.test` … with the demo password,
 * each a copy of the template student's enrolments but with nothing paid yet, so the payment test has
 * dues to pay. Run again to top up; existing load students are replaced. Never on a production database.
 */
export async function addLoadStudents(database: Db, count: number): Promise<number> {
  if (PROTECTED_DB_NAMES.has(database.databaseName)) throw new Error(`Refusing to add load-test students to "${database.databaseName}".`);
  if (!Number.isInteger(count) || count < 1 || count > MAX_LOAD_STUDENTS) throw new Error(`--load-students must be 1 to ${MAX_LOAD_STUDENTS}.`);
  const [student, account, enrollments] = await Promise.all([
    database.collection("students").findOne({ _id: TEMPLATE as never }),
    database.collection("users").findOne({ studentId: TEMPLATE }),
    database.collection("enrollments").find({ studentId: TEMPLATE }).toArray(),
  ]);
  if (!student || !account?.passwordHash || !enrollments.length) throw new Error(`Seed the database first: student ${TEMPLATE} is missing.`);

  const students: Document[] = [];
  const users: Document[] = [];
  const enrols: Document[] = [];
  for (let i = 1; i <= count; i++) {
    const n = String(i).padStart(4, "0");
    const id = `stu_load_${n}`;
    const email = `load-${n}@load.test`;
    const phone = `9100${String(i).padStart(6, "0")}`;
    students.push({ ...student, _id: id, name: `Load Student ${n}`, nameLower: `load student ${n}`, email, phone, rollNo: `FETA-LOAD-${n}` });
    users.push({ ...account, _id: `acc_${id}`, name: `Load Student ${n}`, email, phone, studentId: id, tokenVersion: 0 });
    for (const e of enrollments) {
      const { receiptNo: _receipt, ...rest } = e;
      void _receipt;
      enrols.push({ ...rest, _id: `${e._id}_load_${n}`, studentId: id, amountPaid: 0 });
    }
  }
  const replace = (docs: Document[]) => docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } }));
  await database.collection("students").bulkWrite(replace(students), { ordered: false });
  await database.collection("users").bulkWrite(replace(users), { ordered: false });
  await database.collection("enrollments").bulkWrite(replace(enrols), { ordered: false });
  return count;
}
