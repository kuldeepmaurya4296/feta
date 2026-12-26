import { DEMO_PASSWORD, demoPasswordHash } from "@/lib/demoAuth";
import { initialFaculty } from "./faculty";
import { initialStudents } from "./students";
import type { UserAccount } from "./types";

const hash = demoPasswordHash(DEMO_PASSWORD);

/**
 * Sign-in accounts. Staff accounts are made here; every trainer and student gets one linked to their record.
 * Student accounts made by admin start without a password: the student signs in with an OTP and sets one.
 */
export const initialAccounts: UserAccount[] = [
  {
    _id: "acc_admin",
    role: "admin",
    name: "FETA Admin",
    email: "admin@learnatfeta.com",
    phone: "+91 89826 75004",
    passwordHash: hash,
    status: "active",
    createdAt: "2026-06-01T09:00:00Z",
  },
  {
    _id: "acc_front_desk",
    role: "front_desk",
    name: "Front Desk",
    email: "frontdesk@learnatfeta.com",
    phone: "+91 89826 75005",
    passwordHash: hash,
    status: "active",
    createdAt: "2026-06-01T09:00:00Z",
  },
  ...initialFaculty.map(
    (f): UserAccount => ({
      _id: `acc_${f._id}`,
      role: "trainer",
      name: f.name,
      email: f.email,
      phone: f.phone,
      facultyId: f._id,
      passwordHash: hash,
      status: f.status === "inactive" ? "disabled" : "active",
      createdAt: f.createdAt,
    })
  ),
  ...initialStudents.map(
    (s): UserAccount => ({
      _id: `acc_${s._id}`,
      role: "student",
      name: s.name,
      email: s.email,
      phone: s.phone,
      studentId: s._id,
      passwordHash: hash,
      status: s.status === "dropped" ? "disabled" : "active",
      createdAt: s.createdAt,
    })
  ),
];
