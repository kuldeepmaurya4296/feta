"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { Faculty } from "@/data";

/** Remove a trainer. Their courses and batches can move to another trainer first. */
export function DeleteFacultyDialog({
  faculty,
  onOpenChange,
  onDeleted,
}: {
  faculty: Faculty | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const { faculty: all, getFacultyCourses, getFacultyBatches } = useLMS();
  const { people } = useServices();
  const { perform, pending } = usePerform();
  const [reassignTo, setReassignTo] = useState("");
  const courses = faculty ? getFacultyCourses(faculty._id) : [];
  const batches = faculty ? getFacultyBatches(faculty._id) : [];
  const others = all.filter((f) => f._id !== faculty?._id && f.status !== "inactive");

  return (
    <Dialog
      open={!!faculty}
      onOpenChange={(v) => {
        if (!v) setReassignTo("");
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-500" /> Remove {faculty?.name}?
          </DialogTitle>
          <DialogDescription>
            {courses.length + batches.length === 0
              ? "This trainer is not linked to any course or batch."
              : `Teaches ${courses.length} course(s) and ${batches.length} batch(es). Choose who takes them over, or leave them without this trainer.`}
          </DialogDescription>
        </DialogHeader>
        {courses.length + batches.length > 0 && (
          <div className="space-y-2">
            <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-slate-600 dark:text-slate-300">
              {courses.map((c) => (
                <li key={c._id}>• Course: {c.title}</li>
              ))}
              {batches.map((b) => (
                <li key={b._id}>• Batch: {b.name}</li>
              ))}
            </ul>
            <label className="text-xs font-semibold" htmlFor="reassign-faculty">
              Move them to
            </label>
            <Select id="reassign-faculty" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
              <option value="">Nobody (just remove this trainer)</option>
              {others.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name} · {f.designation}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={async () => {
              if (!faculty) return;
              const target = others.find((f) => f._id === reassignTo);
              const res = await perform(
                () => people.deleteFaculty(faculty._id, reassignTo || undefined),
                target ? `${faculty.name} removed · classes moved to ${target.name}` : `${faculty.name} removed`
              );
              if (!res.ok) return;
              setReassignTo("");
              onOpenChange(false);
              onDeleted?.();
            }}
          >
            Remove trainer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
