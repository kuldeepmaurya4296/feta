"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { CourseLevelItem } from "@/data";

/**
 * Admin CRUD for course levels (Beginner, Intermediate…). Order matters: course
 * recommendations treat a later level as the "next step". Renaming a level renames
 * it on its courses; deleting asks where those courses go.
 */
export function LevelManager({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { levels, courses } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();
  const [editing, setEditing] = useState<CourseLevelItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deleting, setDeleting] = useState<CourseLevelItem | null>(null);
  const [moveTo, setMoveTo] = useState("");

  const sorted = [...levels].sort((a, b) => a.order - b.order);
  const usage = (n: string) => courses.filter((c) => c.level === n).length;
  const reset = () => {
    setEditing(null);
    setName("");
    setDescription("");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) {
      toast.error("Level name is required.");
      return;
    }
    if (levels.some((l) => l.name.toLowerCase() === n.toLowerCase() && l._id !== editing?._id)) {
      toast.error("A level with this name already exists.");
      return;
    }
    const res = editing
      ? await perform(() => catalogue.updateLevel(editing._id, { name: n, description }), `Level "${n}" updated`)
      : await perform(() => catalogue.addLevel({ name: n, description }), `Level "${n}" added`);
    if (res.ok) reset();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Course levels</DialogTitle>
            <DialogDescription>Shown on course cards and used by the level filters on Explore and the website.</DialogDescription>
          </DialogHeader>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {sorted.map((l, i) => (
              <li key={l._id} className="flex items-center gap-2 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {usage(l.name)} course{usage(l.name) === 1 ? "" : "s"}
                    {l.description ? ` · ${l.description}` : ""}
                  </p>
                </div>
                <Button size="icon" variant="ghost" disabled={i === 0} onClick={() => perform(() => catalogue.moveLevel(l._id, "up"))} aria-label="Move up">
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={i === sorted.length - 1}
                  onClick={() => perform(() => catalogue.moveLevel(l._id, "down"))}
                  aria-label="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${l.name}`}
                  onClick={() => {
                    setEditing(l);
                    setName(l.name);
                    setDescription(l.description);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={levels.length <= 1}
                  aria-label={`Delete ${l.name}`}
                  onClick={() => {
                    setDeleting(l);
                    setMoveTo(sorted.find((x) => x._id !== l._id)?._id ?? "");
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </Button>
              </li>
            ))}
          </ul>
          <form onSubmit={save} className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-sm font-bold">{editing ? `Edit "${editing.name}"` : "Add a level"}</p>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pro" aria-label="Level name" />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Who it is for (optional)"
              aria-label="Level description"
            />
            <div className="flex justify-end gap-2">
              {editing && (
                <Button type="button" variant="ghost" onClick={reset}>
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={pending}>{editing ? "Save level" : "Add level"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{deleting?.name}&rdquo;?</DialogTitle>
            <DialogDescription>
              {deleting && usage(deleting.name) > 0
                ? `${usage(deleting.name)} course(s) use this level. Move them to:`
                : "No course uses this level."}
            </DialogDescription>
          </DialogHeader>
          {deleting && usage(deleting.name) > 0 && (
            <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Move courses to">
              {sorted
                .filter((l) => l._id !== deleting?._id)
                .map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name}
                  </option>
                ))}
            </Select>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending || (!!deleting && usage(deleting.name) > 0 && !moveTo)}
              onClick={async () => {
                if (!deleting) return;
                const res = await perform(() => catalogue.deleteLevel(deleting._id, moveTo), `Level "${deleting.name}" deleted`);
                if (res.ok) setDeleting(null);
              }}
            >
              Delete level
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
