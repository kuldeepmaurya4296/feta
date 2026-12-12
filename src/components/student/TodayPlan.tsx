"use client";

import Link from "next/link";
import { BookOpen, ChevronRight, ClipboardList, HelpCircle, School, Wrench } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { Course } from "@/data";

interface Task {
  key: string;
  icon: typeof BookOpen;
  label: string;
  detail: string;
  href: string;
}

/**
 * A short to-do list for today across all courses: class, next lesson,
 * a quiz that is open but not passed, and practicals that need changes.
 */
export function TodayPlan({ courses, classCourse, classDay }: { courses: Course[]; classCourse?: Course; classDay: number | null }) {
  const { activeStudent, getCurriculumDay, lessons, quizzes, quizAttempts, submissions, isModuleUnlockedForStudent } = useLMS();
  const done = new Set(activeStudent.completedLessonIds);
  const tasks: Task[] = [];

  if (classCourse && classDay) {
    const topic = getCurriculumDay(classCourse._id, classDay);
    tasks.push({
      key: "class",
      icon: School,
      label: `Attend class · Day ${classDay}`,
      detail: topic?.title ?? classCourse.title,
      href: `/student/courses/${classCourse._id}?tab=path`,
    });
  }

  courses.forEach((c) => {
    const next = lessons
      .filter((l) => l.courseId === c._id && !done.has(l._id) && isModuleUnlockedForStudent(l.moduleId, activeStudent._id).unlocked)
      .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order)[0];
    if (next) {
      tasks.push({
        key: `lesson-${c._id}`,
        icon: BookOpen,
        label: `Study Day ${next.dayNumber}: ${next.title}`,
        detail: `${c.title} · ${next.durationMinutes} min`,
        href: `/student/learn/${c._id}?lesson=${next._id}`,
      });
    }
    const openQuiz = quizzes.find(
      (q) =>
        q.courseId === c._id &&
        q.questions.length > 0 &&
        isModuleUnlockedForStudent(q.moduleId, activeStudent._id).unlocked &&
        !quizAttempts.some((a) => a.studentId === activeStudent._id && a.quizId === q._id && a.passed) &&
        // only once the module's lessons are done, so the quiz is the real next step
        lessons.filter((l) => l.moduleId === q.moduleId).every((l) => done.has(l._id))
    );
    if (openQuiz) {
      tasks.push({
        key: `quiz-${openQuiz._id}`,
        icon: HelpCircle,
        label: `Pass the quiz: ${openQuiz.title}`,
        detail: `Pass mark ${openQuiz.passingScore}% · unlocks the next module`,
        href: `/student/quiz/${openQuiz.moduleId}`,
      });
    }
  });

  submissions
    .filter((s) => s.studentId === activeStudent._id && s.status === "needs_revision")
    .forEach((s) => {
      const l = lessons.find((x) => x._id === s.lessonId);
      if (!l) return;
      tasks.push({
        key: `fix-${s._id}`,
        icon: Wrench,
        label: `Fix practical: Day ${l.dayNumber}`,
        detail: s.adminFeedback ? `Trainer: “${s.adminFeedback}”` : l.title,
        href: `/student/learn/${l.courseId}?lesson=${l._id}`,
      });
    });

  if (tasks.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-teal-600" aria-hidden /> Today&apos;s plan
          <span className="text-xs font-semibold text-slate-500">· {tasks.length} task{tasks.length === 1 ? "" : "s"}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {tasks.slice(0, 6).map((t) => {
            const Icon = t.icon;
            return (
              <li key={t.key}>
                <Link href={t.href} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <Icon className="h-4 w-4 shrink-0 text-teal-600" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{t.label}</span>
                    <span className="block truncate text-xs text-slate-500">{t.detail}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
