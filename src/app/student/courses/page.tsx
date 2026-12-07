"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, HelpCircle, Lock, Unlock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { toast } from "sonner";

export default function StudentCoursesRoadmapPage() {
  const {
    activeStudent,
    batches,
    courses,
    modules,
    lessons,
    quizzes,
    enrollments,
    isModuleUnlockedForStudent,
  } = useLMS();

  const [shakeId, setShakeId] = useState<string | null>(null);

  const studentBatch = batches.find((b) => b._id === activeStudent.batchId);
  const myCourseIds = Array.from(
    new Set([
      ...(studentBatch?.assignedCourseIds || []),
      ...enrollments
        .filter((e) => e.studentId === activeStudent._id)
        .map((e) => e.courseId),
    ])
  );
  const myCourses = courses.filter((c) => myCourseIds.includes(c._id));

  return (
    <AppShell portal="student">
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              My Courses & Module Unlock Roadmap
            </h1>
            <p className="text-sm text-slate-500">
              Complete lessons and pass module quizzes to unlock the next stage.
            </p>
          </div>
          <Link href="/student/explore">
            <Button variant="outline">Browse More Courses</Button>
          </Link>
        </div>

        {myCourses.map((course) => {
          const courseMods = modules
            .filter((m) => m.courseId === course._id)
            .sort((a, b) => a.order - b.order);

          return (
            <div key={course._id} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <Badge>{course.category}</Badge>
                  <h2 className="mt-1 text-xl font-extrabold">{course.title}</h2>
                </div>
                <Link href={`/student/learn/${course._id}`}>
                  <Button size="sm">
                    Open Course Player <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {courseMods.map((mod) => {
                  const lockState = isModuleUnlockedForStudent(
                    mod._id,
                    activeStudent._id
                  );
                  const modLessons = lessons.filter((l) => l.moduleId === mod._id);
                  const doneCount = modLessons.filter((l) =>
                    activeStudent.completedLessonIds.includes(l._id)
                  ).length;
                  const pct = modLessons.length
                    ? Math.round((doneCount / modLessons.length) * 100)
                    : 0;
                  const modQuiz = quizzes.find((q) => q.moduleId === mod._id);

                  return (
                    <motion.div
                      key={mod._id}
                      animate={
                        shakeId === mod._id ? { x: [0, -8, 8, -6, 6, 0] } : {}
                      }
                      transition={{ duration: 0.35 }}
                      onClick={() => {
                        if (!lockState.unlocked) {
                          setShakeId(mod._id);
                          setTimeout(() => setShakeId(null), 400);
                          toast.warning(lockState.reason);
                        }
                      }}
                      className={`relative rounded-2xl border p-5 transition-all ${
                        lockState.unlocked
                          ? "border-teal-200 bg-white shadow-sm dark:border-teal-900/60 dark:bg-slate-900"
                          : "border-slate-200 bg-slate-100/80 opacity-85 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-xs font-bold text-teal-600">
                            {mod.dayRange}
                          </span>
                          <h3 className="mt-0.5 font-bold text-slate-900 dark:text-white">
                            {mod.title}
                          </h3>
                        </div>
                        {lockState.unlocked ? (
                          <Badge variant="success">
                            <Unlock className="h-3 w-3" /> Unlocked
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <Lock className="h-3 w-3" /> Locked
                          </Badge>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs text-slate-500">
                        {mod.description}
                      </p>

                      {lockState.unlocked ? (
                        <div className="mt-4 space-y-3">
                          <div>
                            <div className="flex justify-between text-[11px] font-semibold mb-1">
                              <span>
                                {doneCount}/{modLessons.length} Lessons Completed
                              </span>
                              <span>{pct}%</span>
                            </div>
                            <Progress value={pct} />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Link href={`/student/learn/${course._id}`}>
                              <Button size="sm">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Study Lessons
                              </Button>
                            </Link>
                            {modQuiz && (
                              <Link href={`/student/quiz/${mod._id}`}>
                                <Button size="sm" variant="mint">
                                  <HelpCircle className="h-3.5 w-3.5" /> Take Unlock Quiz
                                </Button>
                              </Link>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                          🔒 {lockState.reason}
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
