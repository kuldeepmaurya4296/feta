"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import type { Quiz } from "@/data/types";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";

export function QuizManagerDialog({
  courseId,
  moduleId,
  onClose,
}: {
  courseId: string;
  moduleId: string | null;
  onClose: () => void;
}) {
  const { modules, quizzes } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; question: string } | null>(null);
  const [quizForm, setQuizForm] = useState({
    question: "",
    opt0: "",
    opt1: "",
    opt2: "",
    opt3: "",
    correctIndex: 0,
    explanation: "",
  });

  const managedQuiz = moduleId ? quizzes.find((q) => q.moduleId === moduleId) : undefined;
  const managedMod = moduleId ? modules.find((m) => m._id === moduleId) : undefined;

  const resetForm = () => {
    setEditingQuestionId(null);
    setQuizForm({
      question: "",
      opt0: "",
      opt1: "",
      opt2: "",
      opt3: "",
      correctIndex: 0,
      explanation: "",
    });
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <>
      <Dialog open={!!moduleId} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Quiz Manager — {managedMod?.title}</DialogTitle>
          </DialogHeader>

          {managedQuiz && <QuizSettings key={managedQuiz._id} quiz={managedQuiz} />}

          {/* Existing Questions List */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {!managedQuiz || managedQuiz.questions.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">
                No questions yet. Add the first MCQ below!
              </p>
            ) : (
              managedQuiz.questions.map((q, idx) => (
                <div
                  key={q._id}
                  className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">
                      Q{idx + 1}. {q.question}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestionId(q._id);
                          setQuizForm({
                            question: q.question,
                            opt0: q.options[0] || "",
                            opt1: q.options[1] || "",
                            opt2: q.options[2] || "",
                            opt3: q.options[3] || "",
                            correctIndex: q.correctIndex,
                            explanation: q.explanation,
                          });
                        }}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer"
                        aria-label={`Edit question ${idx + 1}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ id: q._id, question: q.question })}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 cursor-pointer"
                        aria-label={`Delete question ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-emerald-600 font-semibold">
                    Answer: {q.options[q.correctIndex]}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Add / Edit Question Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!moduleId) return;
              const qText = quizForm.question.trim();
              const rawOpts = [quizForm.opt0, quizForm.opt1, quizForm.opt2, quizForm.opt3].map((o) =>
                o.trim()
              );
              const nonEmptyEntries = rawOpts
                .map((text, idx) => ({ text, idx }))
                .filter((item) => Boolean(item.text));
              if (!qText || nonEmptyEntries.length < 2) {
                toast.error("Enter a question and at least 2 answer options.");
                return;
              }
              const options = nonEmptyEntries.map((item) => item.text);
              const mappedCorrect = nonEmptyEntries.findIndex(
                (item) => item.idx === Number(quizForm.correctIndex)
              );
              const safeCorrectIndex = mappedCorrect >= 0 ? mappedCorrect : 0;
              const safeExplanation = quizForm.explanation.trim() || "Verified by FETA Mentor.";
              const fields = { question: qText, options, correctIndex: safeCorrectIndex, explanation: safeExplanation };
              const res =
                editingQuestionId && managedQuiz
                  ? await perform(() => catalogue.updateQuizQuestion(managedQuiz._id, editingQuestionId, fields), "MCQ Question updated!")
                  : await perform(() => catalogue.addQuizQuestion({ courseId, moduleId, ...fields }), "MCQ Question added!");
              if (res.ok) resetForm();
            }}
            className="mt-3 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-600">
                {editingQuestionId ? "Edit MCQ Question" : "+ Add New MCQ Question"}
              </p>
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <Input
              required
              placeholder="Question text *"
              aria-label="Question text"
              value={quizForm.question}
              onChange={(e) => setQuizForm({ ...quizForm, question: e.target.value })}
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                required
                placeholder="Option A *"
                aria-label="Option A"
                value={quizForm.opt0}
                onChange={(e) => setQuizForm({ ...quizForm, opt0: e.target.value })}
              />
              <Input
                required
                placeholder="Option B *"
                aria-label="Option B"
                value={quizForm.opt1}
                onChange={(e) => setQuizForm({ ...quizForm, opt1: e.target.value })}
              />
              <Input
                placeholder="Option C"
                aria-label="Option C"
                value={quizForm.opt2}
                onChange={(e) => setQuizForm({ ...quizForm, opt2: e.target.value })}
              />
              <Input
                placeholder="Option D"
                aria-label="Option D"
                value={quizForm.opt3}
                onChange={(e) => setQuizForm({ ...quizForm, opt3: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Select
                aria-label="Correct option"
                value={String(quizForm.correctIndex)}
                onChange={(e) =>
                  setQuizForm({ ...quizForm, correctIndex: Number(e.target.value) })
                }
              >
                <option value="0">Correct: Option A</option>
                <option value="1">Correct: Option B</option>
                <option value="2">Correct: Option C</option>
                <option value="3">Correct: Option D</option>
              </Select>
              <Input
                placeholder="Explanation (shown after submit)"
                aria-label="Answer explanation"
                value={quizForm.explanation}
                onChange={(e) => setQuizForm({ ...quizForm, explanation: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              {editingQuestionId ? "Save Question Changes" : "Add Question to Quiz"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(v) => !v && setConfirmDelete(null)}
        title="Delete Quiz Question?"
        description={confirmDelete?.question || ""}
        confirmLabel="Delete"
        onConfirm={() => {
          if (confirmDelete && managedQuiz) {
            void perform(() => catalogue.deleteQuizQuestion(managedQuiz._id, confirmDelete.id), "Question removed");
          }
          setConfirmDelete(null);
        }}
      />
    </>
  );
}

type SettingsPatch = Partial<Pick<Quiz, "title" | "description" | "passingScore" | "timeLimitMinutes" | "maxAttempts">>;

/** Quiz title, instructions and limits. Each field saves when you leave it, not on every key press. */
function QuizSettings({ quiz }: { quiz: Quiz }) {
  const { catalogue } = useServices();
  const { perform } = usePerform();
  const [draft, setDraft] = useState({
    title: quiz.title,
    description: quiz.description,
    passingScore: String(quiz.passingScore),
    timeLimitMinutes: String(quiz.timeLimitMinutes),
    maxAttempts: String(quiz.maxAttempts ?? 0),
  });
  const set = (key: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [key]: e.target.value });

  const save = (patch: SettingsPatch) => {
    const changed = Object.entries(patch).some(([k, v]) => quiz[k as keyof SettingsPatch] !== v);
    if (changed) void perform(() => catalogue.updateQuizSettings(quiz._id, patch), "Quiz settings saved");
  };
  const saveTitle = () => {
    const title = draft.title.trim();
    if (!title) {
      setDraft({ ...draft, title: quiz.title });
      return toast.error("The quiz needs a title.");
    }
    save({ title });
  };
  const pass = () => Math.min(100, Math.max(1, Math.round(Number(draft.passingScore)) || 1));
  const time = () => Math.min(240, Math.max(1, Math.round(Number(draft.timeLimitMinutes)) || 1));
  const attempts = () => Math.min(20, Math.max(0, Math.round(Number(draft.maxAttempts)) || 0));

  return (
    <div className="mb-4 grid gap-3 rounded-xl bg-teal-50/70 p-3 text-xs sm:grid-cols-4 dark:bg-teal-950/40">
      <div className="sm:col-span-4">
        <label htmlFor="qm-title" className="text-[11px] font-semibold">Quiz title</label>
        <Input id="qm-title" className="h-8 text-xs" value={draft.title} onChange={set("title")} onBlur={saveTitle} />
      </div>
      <div className="sm:col-span-4">
        <label htmlFor="qm-desc" className="text-[11px] font-semibold">Instructions (shown before the quiz)</label>
        <Input
          id="qm-desc"
          className="h-8 text-xs"
          value={draft.description}
          onChange={set("description")}
          onBlur={() => save({ description: draft.description.trim() })}
        />
      </div>
      <div>
        <label htmlFor="qm-pass" className="text-[11px] font-semibold">Pass mark (%)</label>
        <Input
          id="qm-pass"
          type="number"
          min={1}
          max={100}
          className="h-8 text-xs"
          value={draft.passingScore}
          onChange={set("passingScore")}
          onBlur={() => {
            setDraft({ ...draft, passingScore: String(pass()) });
            save({ passingScore: pass() });
          }}
        />
      </div>
      <div>
        <label htmlFor="qm-time" className="text-[11px] font-semibold">Time limit (min)</label>
        <Input
          id="qm-time"
          type="number"
          min={1}
          max={240}
          className="h-8 text-xs"
          value={draft.timeLimitMinutes}
          onChange={set("timeLimitMinutes")}
          onBlur={() => {
            setDraft({ ...draft, timeLimitMinutes: String(time()) });
            save({ timeLimitMinutes: time() });
          }}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="qm-attempts" className="text-[11px] font-semibold">Max attempts (0 = unlimited)</label>
        <Input
          id="qm-attempts"
          type="number"
          min={0}
          max={20}
          className="h-8 text-xs"
          value={draft.maxAttempts}
          onChange={set("maxAttempts")}
          onBlur={() => {
            setDraft({ ...draft, maxAttempts: String(attempts()) });
            save({ maxAttempts: attempts() || undefined });
          }}
        />
      </div>
    </div>
  );
}
