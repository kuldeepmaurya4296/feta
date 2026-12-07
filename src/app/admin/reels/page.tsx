"use client";

import { useState } from "react";
import { Eye, EyeOff, Film, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { Reel } from "@/data";
import { toast } from "sonner";

const gradients = [
  { label: "Teal Emerald", value: "from-teal-500 via-emerald-600 to-slate-900" },
  { label: "Cyan Teal", value: "from-cyan-500 via-teal-700 to-slate-950" },
  { label: "Emerald Navy", value: "from-emerald-500 via-teal-600 to-slate-900" },
  { label: "Deep Slate Teal", value: "from-teal-600 via-slate-800 to-slate-950" },
];

export default function AdminReelsPage() {
  const { reels, addReel, updateReel, deleteReel, toggleReelPublish } = useLMS();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reel | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Reel | null>(null);

  const [form, setForm] = useState({
    title: "",
    tag: "Canva Design",
    duration: "0:45",
    views: "1.2K views",
    gradient: gradients[0].value,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    published: true,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      tag: "AI Tools",
      duration: "0:50",
      views: "New",
      gradient: gradients[0].value,
      videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
      published: true,
    });
    setModalOpen(true);
  };

  const openEdit = (r: Reel) => {
    setEditing(r);
    setForm({
      title: r.title,
      tag: r.tag,
      duration: r.duration,
      views: r.views,
      gradient: r.gradient,
      videoUrl: r.videoUrl,
      published: r.published,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.videoUrl) return;
    if (editing) {
      updateReel(editing._id, form);
      toast.success("Reel updated!");
    } else {
      addReel(form);
      toast.success("New Reel added to Home Carousel!");
    }
    setModalOpen(false);
  };

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Reels & Shorts Manager
            </h1>
            <p className="text-sm text-slate-500">
              Manage the 9:16 short videos showcased on the Home Page carousel.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Reel / Short
          </Button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {reels.map((r) => (
            <div
              key={r._id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between"
            >
              <div
                className={`h-40 bg-gradient-to-br ${r.gradient} p-4 text-white flex flex-col justify-between`}
              >
                <div className="flex items-center justify-between">
                  <Badge className="bg-white/20 text-white">{r.tag}</Badge>
                  <span className="font-mono text-xs font-bold">{r.duration}</span>
                </div>
                <div>
                  <p className="font-bold text-sm line-clamp-2">{r.title}</p>
                  <p className="mt-1 text-[11px] text-teal-200">{r.views}</p>
                </div>
              </div>

              <div className="p-3.5 flex items-center justify-between gap-2">
                <Badge variant={r.published ? "success" : "secondary"}>
                  {r.published ? "Live" : "Hidden"}
                </Badge>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      toggleReelPublish(r._id);
                      toast.info("Reel visibility updated");
                    }}
                    title="Toggle visibility"
                  >
                    {r.published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-500 hover:text-rose-600"
                    onClick={() => setDeleteTarget(r)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Film className="h-4 w-4 text-teal-600" />
              {editing ? "Edit Reel / Short" : "Add Reel / Short"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Reel Title *</label>
              <Input
                required
                placeholder="e.g. 30-Second Canva Product Mockup"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold">Tag</label>
                <Input
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Duration</label>
                <Input
                  value={form.duration}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Views Label</label>
                <Input
                  value={form.views}
                  onChange={(e) => setForm({ ...form, views: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">YouTube / Video URL *</label>
              <Input
                required
                value={form.videoUrl}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Card Theme</label>
              <Select
                value={form.gradient}
                onChange={(e) => setForm({ ...form, gradient: e.target.value })}
              >
                {gradients.map((g) => (
                  <option key={g.label} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" className="w-full">
              {editing ? "Save Changes" : "Publish Reel to Home Carousel"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This will remove the reel from the Home Page carousel."
        confirmLabel="Delete Reel"
        onConfirm={() => {
          if (deleteTarget) {
            deleteReel(deleteTarget._id);
            toast.success("Reel deleted");
          }
        }}
      />
    </AppShell>
  );
}
