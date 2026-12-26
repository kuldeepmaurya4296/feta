"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { CATEGORY_COLORS, CATEGORY_ICONS, CourseCategory } from "@/data";
import { CATEGORY_DOT } from "@/lib/courseFilters";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const EMPTY: { name: string; description: string; icon: string; color: string; published: boolean } = {
  name: "",
  description: "",
  icon: CATEGORY_ICONS[0],
  color: CATEGORY_COLORS[0],
  published: true,
};

/**
 * Admin CRUD for course categories: add, edit, publish/hide, reorder.
 * Deleting a category that has courses asks where to move them.
 */
export function CategoryManager({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { categories, courses } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();
  const [editing, setEditing] = useState<CourseCategory | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [deleting, setDeleting] = useState<CourseCategory | null>(null);
  const [moveTo, setMoveTo] = useState("");

  const sorted = [...categories].sort((a, b) => a.order - b.order);
  const usage = (id: string) => courses.filter((c) => c.categoryId === id).length;

  const startEdit = (cat: CourseCategory) => {
    setEditing(cat);
    setForm({ name: cat.name, description: cat.description, icon: cat.icon, color: cat.color, published: cat.published });
  };
  const reset = () => {
    setEditing(null);
    setForm(EMPTY);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      toast.error("Category name is required.");
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase() && c._id !== editing?._id)) {
      toast.error("A category with this name already exists.");
      return;
    }
    const res = editing
      ? await perform(() => catalogue.updateCategory(editing._id, { ...form, name }), `Category "${name}" updated`)
      : await perform(() => catalogue.addCategory({ ...form, name }), `Category "${name}" added`);
    if (res.ok) reset();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Course categories</DialogTitle>
            <DialogDescription>
              Students and the website only see published categories that have at least one course.
            </DialogDescription>
          </DialogHeader>

          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {sorted.map((cat, i) => (
              <li key={cat._id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <CategoryIcon category={cat} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{cat.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {usage(cat._id)} course{usage(cat._id) === 1 ? "" : "s"} · {cat.description || "No description"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => perform(() => catalogue.updateCategory(cat._id, { published: !cat.published }))}
                  className="cursor-pointer"
                  aria-label={cat.published ? `Hide ${cat.name}` : `Publish ${cat.name}`}
                >
                  <Badge variant={cat.published ? "success" : "secondary"}>{cat.published ? "Published" : "Hidden"}</Badge>
                </button>
                <Button size="icon" variant="ghost" disabled={i === 0} onClick={() => perform(() => catalogue.moveCategory(cat._id, "up"))} aria-label="Move up">
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" disabled={i === sorted.length - 1} onClick={() => perform(() => catalogue.moveCategory(cat._id, "down"))} aria-label="Move down">
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => startEdit(cat)} aria-label={`Edit ${cat.name}`}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    setDeleting(cat);
                    setMoveTo(sorted.find((c) => c._id !== cat._id)?._id ?? "");
                  }}
                  aria-label={`Delete ${cat.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </Button>
              </li>
            ))}
          </ul>

          <form onSubmit={save} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-sm font-bold">{editing ? `Edit "${editing.name}"` : "Add a category"}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label htmlFor="cat-name" className="text-xs font-semibold">Name *</label>
                <Input id="cat-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Digital Marketing" />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="cat-desc" className="text-xs font-semibold">Description</label>
                <Textarea id="cat-desc" className="min-h-[60px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="sm:col-span-3">
                <span className="text-xs font-semibold">Icon</span>
                {/* Each option shows in the chosen colour, so this doubles as the preview. */}
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
                  {CATEGORY_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      role="radio"
                      aria-checked={form.icon === ic}
                      aria-label={ic}
                      title={ic}
                      onClick={() => setForm({ ...form, icon: ic })}
                      className={cn(
                        "cursor-pointer rounded-lg",
                        form.icon === ic && "ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900"
                      )}
                    >
                      <CategoryIcon category={{ icon: ic, color: form.color }} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold">Colour</span>
                <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Colour">
                  {CATEGORY_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      role="radio"
                      aria-checked={form.color === col}
                      aria-label={col}
                      onClick={() => setForm({ ...form, color: col })}
                      className={cn(
                        "h-6 w-6 rounded-full cursor-pointer",
                        CATEGORY_DOT[col],
                        form.color === col && "ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900"
                      )}
                    />
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold">
                <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} className="accent-teal-600" />
                Published
              </label>
            </div>
            <div className="flex justify-end gap-2">
              {editing && (
                <Button type="button" variant="outline" onClick={reset}>
                  Cancel edit
                </Button>
              )}
              <Button type="submit" disabled={pending}>
                {editing ? "Save category" : (
                  <>
                    <Plus className="h-4 w-4" /> Add category
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete &quot;{deleting?.name}&quot;?</DialogTitle>
            <DialogDescription>
              {deleting && usage(deleting._id) > 0
                ? `${usage(deleting._id)} course(s) use this category. Choose where to move them.`
                : "No courses use this category."}
            </DialogDescription>
          </DialogHeader>
          {deleting && usage(deleting._id) > 0 && (
            <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Move courses to">
              {sorted
                .filter((c) => c._id !== deleting._id)
                .map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
            </Select>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={pending || (!!deleting && usage(deleting._id) > 0 && !moveTo)}
              onClick={async () => {
                if (!deleting) return;
                const res = await perform(() => catalogue.deleteCategory(deleting._id, moveTo), `Category "${deleting.name}" deleted`);
                if (!res.ok) return;
                if (editing?._id === deleting._id) reset();
                setDeleting(null);
              }}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
