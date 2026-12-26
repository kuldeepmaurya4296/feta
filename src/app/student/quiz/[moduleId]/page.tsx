"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Clock, RotateCcw, Sparkles } from "lucide-react";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { LoadState } from "@/components/shared/LoadState";
import { useServiceData } from "@/hooks/useServiceData";
import { useServices } from "@/services";
import type { QuizReview, StudentQuizAccess } from "@/services/learning";
import type { CourseModule } from "@/data";
import { cn } from "@/lib/utils";

/** Card shown instead of the questions: locked, no attempts left, or no quiz. */
function QuizNotice({
  badge,
  title,
  text,
  children,
}: {
  badge: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4 dark:border-amber-900/60 dark:bg-slate-900">
      <Badge variant="warning">{badge}</Badge>
      <h1 className="text-xl font-extrabold">{title}</h1>
      <p className="text-xs text-slate-500">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

/** Renders inside AppShell, so the saved browser state is already loaded here. */
function QuizGuard() {
  const params = useParams<{ moduleId: string }>();
  const router = useRouter();
  const { modules, activeStudent, isStudentEnrolledInCourse, hydrated } = useLMS();
  const mod = modules.find((m) => m._id === params.moduleId);
  const enrolled = mod ? isStudentEnrolledInCourse(activeStudent._id, mod.courseId) : false;

  // Quizzes belong to bought courses only; others go to the in-panel preview.
  // The page is mounted (hidden) while saved data loads: decide only once the student is known.
  useEffect(() => {
    if (hydrated && mod && !enrolled) router.replace(`/student/explore/${mod.courseId}`);
  }, [hydrated, mod, enrolled, router]);

  if (!hydrated) return null;

  if (!mod) {
    return (
      <QuizNotice badge="Not found" title="Quiz not found" text="This module doesn't exist or was removed.">
        <Link href="/student/courses" className={buttonVariants({ size: "sm" })}>
          Back to My Courses
        </Link>
      </QuizNotice>
    );
  }
  if (!enrolled) return <p className="p-8 text-sm text-slate-500">Opening course preview…</p>;
  return <QuizArena key={`${mod._id}-${activeStudent._id}`} mod={mod} />;
}

function QuizArena({ mod }: { mod: CourseModule }) {
  const { learning } = useServices();
  const loaded = useServiceData(() => learning.getQuiz(mod._id), mod._id);
  if (!loaded.data) return <LoadState loading={loaded.loading} error={loaded.error} onRetry={loaded.reload} label="Loading quiz…" />;
  return <QuizRunner mod={mod} access={loaded.data.access} savedReview={loaded.data.review} reload={loaded.reload} />;
}

/** The quiz as the student gets it: questions without answers, graded by the service. */
function QuizRunner({
  mod,
  access,
  savedReview,
  reload,
}: {
  mod: CourseModule;
  access: StudentQuizAccess;
  savedReview?: QuizReview;
  reload: () => void;
}) {
  const router = useRouter();
  const { activeStudent } = useLMS();
  const { learning } = useServices();
  const quiz = access.quiz;
  const [submitting, setSubmitting] = useState(false);
  const [review, setReview] = useState<QuizReview | undefined>(undefined);

  const [confirmQuizOpen, setConfirmQuizOpen] = useState(false);
  // The clock runs only after the student presses Start.
  const [started, setStarted] = useState(false);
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
  const [secondsLeft, setSecondsLeft] = useState(0);

  const startQuiz = async () => {
    // The attempt (and its clock) starts on the server; a reload gives back the same attempt and time left.
    const res = await learning.startQuiz(mod._id);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    const deadline = res.data.open?.deadlineAt;
    setStep(0);
    setAnswers([]);
    setResult(null);
    setSecondsLeft(deadline ? Math.max(1, Math.floor((Date.parse(deadline) - Date.now()) / 1000)) : (quiz?.timeLimitMinutes || 10) * 60);
    setStarted(true);
  };

  const handleFinish = async () => {
    if (!quiz || submitting) return;
    setSubmitting(true);
    // Unanswered questions are sent as -1 (counted wrong).
    const sent = quiz.questions.map((_, i) => answers[i] ?? -1);
    const res = await learning.submitQuiz({ moduleId: mod._id, answers: sent });
    setSubmitting(false);
    setStarted(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    const { attempt, unlockedNextModule } = res.data;
    setReview(res.data.review);
    reload();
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

  const finishRef = useRef(handleFinish);
  useEffect(() => {
    finishRef.current = handleFinish;
  });
  // One tick per second. Time up submits once, from the timeout (never inside a state updater,
  // which React may run twice).
  useEffect(() => {
    if (!started) return;
    const t = setTimeout(() => {
      if (secondsLeft <= 1) {
        setSecondsLeft(0);
        setConfirmQuizOpen(false);
        toast.info("Time is up. Your answers were submitted.");
        finishRef.current();
      } else {
        setSecondsLeft(secondsLeft - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [started, secondsLeft]);

  const pathHref = `/student/courses/${mod.courseId}?tab=path`;
  const backLink = (
    <Link href={pathHref} className={buttonVariants({ size: "sm", variant: "outline" })}>
      Back to Roadmap
    </Link>
  );

  if (!quiz) {
    return (
      <QuizNotice badge="No quiz" title={mod.title} text="No quiz configured for this module yet.">
        {backLink}
      </QuizNotice>
    );
  }

  if (!access.allowed && !started && !result) {
    if (access.blockedBy === "attempts") {
      return (
        <QuizNotice
          badge={`${access.attemptsUsed} of ${quiz.maxAttempts} attempts used`}
          title={access.passed ? "Quiz passed" : "No attempts left"}
          text={
            access.passed
              ? `Your best score in "${quiz.title}" is ${access.best}%.`
              : `Your best score in "${quiz.title}" is ${access.best}% (pass mark ${quiz.passingScore}%). Ask your trainer to open another attempt.`
          }
        >
          {!access.passed && (
            <Link href={`/student/support?course=${mod.courseId}`} className={buttonVariants({ size: "sm" })}>
              Ask for another attempt
            </Link>
          )}
          {backLink}
        </QuizNotice>
      );
    }
    return (
      <QuizNotice badge="Quiz locked" title={quiz.title} text={access.reason}>
        {access.blockedBy === "lessons" && (
          <Link href={`/student/learn/${mod.courseId}`} className={buttonVariants({ size: "sm" })}>
            Continue lessons
          </Link>
        )}
        {backLink}
      </QuizNotice>
    );
  }

  if (!started && !result) {
    const facts = [
      { label: "Questions", value: String(quiz.questions.length) },
      { label: "Time limit", value: `${quiz.timeLimitMinutes || 10} min` },
      { label: "Pass mark", value: `${quiz.passingScore}%` },
      { label: "Attempts left", value: access.attemptsLeft === null ? "Unlimited" : String(access.attemptsLeft) },
    ];
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href={pathHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" /> Back to Roadmap
        </Link>
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-600">{mod.title}</p>
          <h1 className="mt-1 text-2xl font-extrabold">{quiz.title}</h1>
          <p className="mt-1 text-xs text-slate-500">{quiz.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <dt className="text-xs text-slate-500">{f.label}</dt>
                <dd className="mt-0.5 font-extrabold">{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            {access.best !== null && `Your best score so far is ${access.best}%${access.passed ? " (passed)" : ""}. `}
            The timer starts when you press Start. When time runs out, your answers are submitted as they are.
          </p>
          <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={startQuiz}>
            <Clock className="h-4 w-4" /> {access.attemptsUsed > 0 ? "Start new attempt" : "Start quiz"}
          </Button>
        </div>
      </div>
    );
  }

  // Answers stay hidden while the student can still retry a failed quiz (the service sends none until then).
  const answerKey = review ?? savedReview;
  const showAnswers = Boolean(answerKey);
  const keyFor = (questionId: string) => answerKey?.find((k) => k._id === questionId);
  const question = quiz.questions[step];
  const progressPct = Math.round(((step + 1) / quiz.questions.length) * 100);

  const selectOption = (optIndex: number) => {
    const next = [...answers];
    next[step] = optIndex;
    setAnswers(next);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href={pathHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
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
                        aria-pressed={selected}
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
                  Answer Review
                </p>
                {!showAnswers && (
                  <p className="text-xs text-slate-500">
                    Correct answers and explanations open once you pass or use all your attempts.
                  </p>
                )}
                {quiz.questions.map((q, idx) => {
                  const chosen = answers[idx];
                  const key = keyFor(q._id);
                  const isRight = key ? chosen === key.correctIndex : undefined;
                  return (
                    <div
                      key={q._id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        isRight === undefined
                          ? "border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40"
                          : isRight
                            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                            : "border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/30"
                      }`}
                    >
                      <p className="font-bold text-slate-900 dark:text-white">
                        Q{idx + 1}. {q.question}
                      </p>
                      <p className="mt-1">
                        Your answer:{" "}
                        <span
                          className={
                            isRight === undefined ? "font-bold" : isRight ? "font-bold text-emerald-700" : "font-bold text-rose-600"
                          }
                        >
                          {q.options[chosen] ?? "Skipped"}
                        </span>
                        {key && !isRight && (
                          <>
                            {" "}· Correct:{" "}
                            <span className="font-bold text-emerald-700">
                              {q.options[key.correctIndex]}
                            </span>
                          </>
                        )}
                      </p>
                      {key?.explanation && <p className="mt-1 text-slate-500 dark:text-slate-400">{key.explanation}</p>}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center gap-3 pt-2">
                {access.allowed && (
                  <Button variant="outline" onClick={() => setResult(null)}>
                    <RotateCcw className="h-4 w-4" /> Retry Quiz
                  </Button>
                )}
                <Link href={pathHref} className={buttonVariants()}>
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
        onCtaClick={() => router.push(`/student/learn/${mod.courseId}`)}
      />
      <ConfirmDialog
        open={confirmQuizOpen}
        onOpenChange={setConfirmQuizOpen}
        title="Submit Module Quiz?"
        description={`You have answered ${answers.filter((a) => a !== undefined).length} of ${quiz.questions.length} questions (Attempt #${access.attemptsUsed + 1}${quiz.maxAttempts ? ` of ${quiz.maxAttempts}` : ""}).`}
        confirmLabel="Submit Answers"
        destructive={false}
        onConfirm={() => {
          setConfirmQuizOpen(false);
          handleFinish();
        }}
      />
    </>
  );
}

export default function ModuleQuizArenaPage() {
  return (
    <>
      <Suspense fallback={null}>
        <QuizGuard />
      </Suspense>
    </>
  );
}
