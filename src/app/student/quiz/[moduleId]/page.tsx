"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Clock, RotateCcw, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { cn } from "@/lib/utils";

function ModuleQuizArenaContent() {
  const params = useParams<{ moduleId: string }>();
  const router = useRouter();
  const {
    quizzes,
    modules,
    quizAttempts,
    activeStudent,
    submitQuizAttempt,
    isStudentEnrolledInCourse,
    isModuleUnlockedForStudent,
    hydrated,
  } = useLMS();
  const [confirmQuizOpen, setConfirmQuizOpen] = useState(false);

  // A quiz whose questions were all deleted counts as "no quiz yet".
  const quiz = quizzes.find((q) => q.moduleId === params.moduleId && q.questions.length > 0);
  const mod = modules.find((m) => m._id === params.moduleId);
  const enrolled = mod ? isStudentEnrolledInCourse(activeStudent._id, mod.courseId) : false;

  // Quizzes belong to bought courses only; others go to the in-panel preview.
  useEffect(() => {
    if (hydrated && mod && !enrolled) router.replace(`/student/explore/${mod.courseId}`);
  }, [hydrated, mod, enrolled, router]);
  const priorAttemptsList = quiz
    ? quizAttempts.filter((a) => a.studentId === activeStudent._id && a.quizId === quiz._id)
    : [];
  const priorAttempts = priorAttemptsList.length;
  const alreadyPassed = priorAttemptsList.some((a) => a.passed);
  const attemptsExhausted =
    Boolean(quiz?.maxAttempts) &&
    priorAttempts >= (quiz?.maxAttempts || 3) &&
    !alreadyPassed;

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{
    passed: boolean;
    percentage: number;
    score: number;
    total: number;
    unlockedTitle?: string;
  } | null>(null);
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(
    (quiz?.timeLimitMinutes || 10) * 60
  );
  // Saved data loads after the first render: restart the clock once the real quiz settings are known.
  const timerKey = hydrated && quiz ? `${quiz._id}:${quiz.timeLimitMinutes}` : null;
  const [prevTimerKey, setPrevTimerKey] = useState<string | null>(null);
  if (timerKey !== prevTimerKey) {
    setPrevTimerKey(timerKey);
    setSecondsLeft((quiz?.timeLimitMinutes || 10) * 60);
  }
  const moduleLock = mod ? isModuleUnlockedForStudent(mod._id, activeStudent._id) : undefined;
  const locked = Boolean(moduleLock && !moduleLock.unlocked);

  const handleFinish = () => {
    if (!quiz) return;
    const { attempt, unlockedNextModule } = submitQuizAttempt(
      activeStudent._id,
      quiz._id,
      answers
    );
    setResult({
      passed: attempt.passed,
      percentage: attempt.percentage,
      score: attempt.score,
      total: attempt.totalQuestions,
      unlockedTitle: unlockedNextModule?.title,
    });
    if (attempt.passed) {
      toast.success(`Quiz passed with ${attempt.percentage}%!`);
      setCelebrateOpen(true);
    } else {
      toast.warning(`Scored ${attempt.percentage}%. Need ${quiz.passingScore}% to pass.`);
    }
  };

  const timerRunning = Boolean(hydrated && quiz && enrolled && !locked && !attemptsExhausted && !result);
  const finishRef = useRef(handleFinish);
  useEffect(() => {
    finishRef.current = handleFinish;
  });
  // One tick per second. Time up submits once, from the timeout (never inside a state updater,
  // which React may run twice).
  useEffect(() => {
    if (!timerRunning) return;
    const t = setTimeout(() => {
      if (secondsLeft <= 1) {
        setSecondsLeft(0);
        setConfirmQuizOpen(false);
        finishRef.current();
      } else {
        setSecondsLeft(secondsLeft - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [timerRunning, secondsLeft]);

  if (!quiz || !mod) {
    return (
      <AppShell portal="student">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-bold">No quiz configured for this module yet.</p>
          <Link href="/student/courses" className={`${buttonVariants()} mt-4`}>
            Back to My Courses
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!enrolled) {
    return (
      <AppShell portal="student">
        <p className="p-8 text-sm text-slate-500">Opening course preview…</p>
      </AppShell>
    );
  }

  if (locked && !result) {
    return (
      <AppShell portal="student">
        <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4 dark:border-amber-900/60 dark:bg-slate-900">
          <Badge variant="warning">Module locked</Badge>
          <h1 className="text-xl font-extrabold">{mod.title}</h1>
          <p className="text-xs text-slate-500">{moduleLock?.reason}</p>
          <Link
            href={`/student/courses/${mod.courseId}?tab=path`}
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Back to Roadmap
          </Link>
        </div>
      </AppShell>
    );
  }

  if (attemptsExhausted && !result) {
    return (
      <AppShell portal="student">
        <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4 dark:border-amber-900/60 dark:bg-slate-900">
          <Badge variant="warning">Attempt Limit Reached ({priorAttempts}/{quiz.maxAttempts})</Badge>
          <h1 className="text-xl font-extrabold">Quiz Attempts Exhausted</h1>
          <p className="text-xs text-slate-500">
            You have used all {quiz.maxAttempts} attempts for <strong>{quiz.title}</strong>. Reach out to your FETA mentor or submit a Support request for a module unlock / re-attempt.
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/student/support" className={buttonVariants({ size: "sm" })}>
              Request Mentor Support
            </Link>
            <Link
              href={`/student/courses/${quiz.courseId}?tab=path`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Back to Roadmap
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const question = quiz.questions[step];
  const progressPct = Math.round(((step + 1) / quiz.questions.length) * 100);

  const selectOption = (optIndex: number) => {
    const next = [...answers];
    next[step] = optIndex;
    setAnswers(next);
  };

  const resetQuiz = () => {
    setStep(0);
    setAnswers([]);
    setResult(null);
    setSecondsLeft((quiz.timeLimitMinutes || 10) * 60);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <AppShell portal="student">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href={`/student/courses/${mod.courseId}?tab=path`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="h-4 w-4" /> Back to Roadmap
          </Link>
          <div className="flex items-center gap-2">
            {!result && (
              <Badge variant={secondsLeft < 60 ? "destructive" : "secondary"} className="font-mono">
                <Clock className="h-3 w-3" /> {mins}:{secs}
              </Badge>
            )}
            <Badge>Passing Score: {quiz.passingScore}%</Badge>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-600">
              {mod.title}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">{quiz.title}</h1>
            <p className="mt-1 text-xs text-slate-500">{quiz.description}</p>
          </div>

          {!result ? (
            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1.5">
                  <span>
                    Question {step + 1} of {quiz.questions.length}
                  </span>
                  <span>{progressPct}%</span>
                </div>
                <Progress value={progressPct} />
              </div>

              <motion.div
                key={question._id}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {question.question}
                </h2>
                <div className="space-y-2.5">
                  {question.options.map((opt, idx) => {
                    const selected = answers[step] === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectOption(idx)}
                        className={cn(
                          "w-full flex items-center justify-between rounded-2xl border p-4 text-left text-sm font-medium transition-all cursor-pointer",
                          selected
                            ? "border-teal-600 bg-teal-50 text-teal-900 shadow-sm dark:bg-teal-950/60 dark:text-teal-100"
                            : "border-slate-200 hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                        )}
                      >
                        <span>{opt}</span>
                        {selected && <CheckCircle2 className="h-4 w-4 text-teal-600" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>

              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  disabled={step === 0}
                  onClick={() => setStep((s) => s - 1)}
                >
                  Previous
                </Button>
                {step < quiz.questions.length - 1 ? (
                  <Button
                    disabled={answers[step] === undefined}
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Next Question
                  </Button>
                ) : (
                  <Button
                    disabled={answers[step] === undefined}
                    onClick={() => setConfirmQuizOpen(true)}
                  >
                    <Sparkles className="h-4 w-4" /> Submit Quiz
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center space-y-4 py-4">
              <Badge variant={result.passed ? "success" : "destructive"}>
                {result.passed ? "PASSED" : "NEEDS RETRY"}
              </Badge>
              <h2 className="text-3xl font-extrabold">
                Score: {result.percentage}%
              </h2>
              <p className="text-sm text-slate-500">
                You answered {result.score} out of {result.total} questions correctly.
              </p>

              {result.unlockedTitle && (
                <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm font-bold text-teal-800 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200">
                  🔓 Unlocked: {result.unlockedTitle}
                </div>
              )}

              {/* Question-by-Question Answer Review */}
              <div className="mt-4 space-y-2.5 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Answer Review & Explanations
                </p>
                {quiz.questions.map((q, idx) => {
                  const chosen = answers[idx];
                  const isRight = chosen === q.correctIndex;
                  return (
                    <div
                      key={q._id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        isRight
                          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                          : "border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/30"
                      }`}
                    >
                      <p className="font-bold text-slate-900 dark:text-white">
                        Q{idx + 1}. {q.question}
                      </p>
                      <p className="mt-1">
                        Your answer:{" "}
                        <span className={isRight ? "font-bold text-emerald-700" : "font-bold text-rose-600"}>
                          {q.options[chosen] ?? "Skipped"}
                        </span>
                        {!isRight && (
                          <>
                            {" "}· Correct:{" "}
                            <span className="font-bold text-emerald-700">
                              {q.options[q.correctIndex]}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        {q.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center gap-3 pt-2">
                {!attemptsExhausted && (
                  <Button variant="outline" onClick={resetQuiz}>
                    <RotateCcw className="h-4 w-4" /> Retry Quiz
                  </Button>
                )}
                <Link href={`/student/courses/${mod.courseId}?tab=path`} className={buttonVariants()}>
                  Go to Module Roadmap
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      <CelebrationModal
        open={celebrateOpen}
        onOpenChange={setCelebrateOpen}
        title={result?.unlockedTitle ? "Next Module Unlocked!" : "Quiz Passed!"}
        subtitle={`Awesome job, ${activeStudent.name}! You scored ${result?.percentage}% on ${quiz.title}.`}
        badgeText="Achievement Unlocked"
        variant="unlock"
        details={
          result?.unlockedTitle
            ? [{ label: "Unlocked", value: result.unlockedTitle }]
            : undefined
        }
        ctaLabel="Continue Learning"
        onCtaClick={() => router.push(`/student/learn/${quiz.courseId}`)}
      />
      <ConfirmDialog
        open={confirmQuizOpen}
        onOpenChange={setConfirmQuizOpen}
        title="Submit Module Quiz?"
        description={`You have answered ${answers.filter((a) => a !== undefined).length} of ${quiz.questions.length} questions (Attempt #${priorAttempts + 1}${quiz.maxAttempts ? ` of ${quiz.maxAttempts}` : ""}).`}
        confirmLabel="Submit Answers"
        onConfirm={() => {
          setConfirmQuizOpen(false);
          handleFinish();
        }}
      />
    </AppShell>
  );
}

export default function ModuleQuizArenaPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading quiz...</div>}>
      <ModuleQuizArenaContent />
    </Suspense>
  );
}
