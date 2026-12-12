import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Lock,
  Sparkles,
  Unlock,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { LandingIcon } from "@/data";

/** Icons an admin can pick for a landing feature card. */
export const LANDING_ICONS: Record<LandingIcon, { icon: LucideIcon; label: string }> = {
  attendance: { icon: CalendarCheck, label: "Attendance" },
  lock: { icon: Lock, label: "Lock" },
  unlock: { icon: Unlock, label: "Unlock" },
  book: { icon: BookOpen, label: "Book" },
  video: { icon: Video, label: "Video" },
  fees: { icon: CreditCard, label: "Fees" },
  award: { icon: Award, label: "Award" },
  users: { icon: Users, label: "Students" },
  chart: { icon: BarChart3, label: "Reports" },
  sparkles: { icon: Sparkles, label: "Sparkles" },
};
