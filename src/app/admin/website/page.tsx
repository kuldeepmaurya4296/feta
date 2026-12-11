"use client";

import { useState } from "react";
import {
  Eye,
  EyeOff,
  Film,
  HelpCircle,
  LayoutTemplate,
  Map,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { FAQItem, Reel, RoadmapStep } from "@/data";
import { cn, parseVideoUrl } from "@/lib/utils";
import { toast } from "sonner";

type WebsiteTab = "reels" | "hero" | "faqs" | "roadmap";

const gradients = [
  { label: "Teal Emerald", value: "from-teal-500 via-emerald-600 to-slate-900" },
  { label: "Cyan Teal", value: "from-cyan-500 via-teal-700 to-slate-950" },
  { label: "Emerald Navy", value: "from-emerald-500 via-teal-600 to-slate-900" },
  { label: "Deep Slate Teal", value: "from-teal-600 via-slate-800 to-slate-950" },
];

export default function AdminWebsiteContentPage() {
  const {
    reels,
    heroConfig,
    faqs,
    roadmap,
    addReel,
    updateReel,
    deleteReel,
    toggleReelPublish,
    updateHeroConfig,
    addFaq,
    updateFaq,
    deleteFaq,
    addRoadmapStep,
    updateRoadmapStep,
    deleteRoadmapStep,
  } = useLMS();

  const [tab, setTab] = useState<WebsiteTab>("reels");
  const [query, setQuery] = useState("");

  // Confirm delete dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  // Reel Modals
  const [reelModal, setReelModal] = useState(false);
  const [editingReel, setEditingReel] = useState<Reel | null>(null);
  const [previewReel, setPreviewReel] = useState<Reel | null>(null);
  const [reelForm, setReelForm] = useState({
    title: "",
    description: "",
    tag: "Canva Design",
    duration: "0:45",
    views: "1.2K views",
    gradient: gradients[0].value,
    thumbnailUrl: "",
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    order: 1,
    published: true,
  });

  // Hero Editor State
  const [heroForm, setHeroForm] = useState({
    ...heroConfig,
    highlightsText: heroConfig.highlights.join(", "),
  });

  // FAQ Modals
  const [faqModal, setFaqModal] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FAQItem | null>(null);
  const [readFaq, setReadFaq] = useState<FAQItem | null>(null);
  const [faqForm, setFaqForm] = useState({
    question: "",
    answer: "",
    category: "Admissions & Fees",
    order: 1,
    published: true,
  });

  // Roadmap Modals
  const [roadModal, setRoadModal] = useState(false);
  const [editingRoad, setEditingRoad] = useState<RoadmapStep | null>(null);
  const [readRoad, setReadRoad] = useState<RoadmapStep | null>(null);
  const [roadForm, setRoadForm] = useState({
    dayRange: "Days 1 – 10",
    title: "",
    description: "",
    tag: "Theory",
    order: 1,
    published: true,
  });

  const sortedReels = [...reels]
    .sort((a, b) => a.order - b.order)
    .filter(
      (r) =>
        r.title.toLowerCase().includes(query.toLowerCase()) ||
        r.tag.toLowerCase().includes(query.toLowerCase())
    );
  const sortedFaqs = [...faqs].sort((a, b) => a.order - b.order);
  const sortedRoadmap = [...roadmap].sort((a, b) => a.order - b.order);

  const openCreateReel = () => {
    setEditingReel(null);
    setReelForm({
      title: "",
      description: "",
      tag: "AI Tools",
      duration: "0:50",
      views: "New",
      gradient: gradients[0].value,
      thumbnailUrl: "",
      videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
      order: reels.length + 1,
      published: true,
    });
    setReelModal(true);
  };

  const openEditReel = (r: Reel) => {
    setEditingReel(r);
    setReelForm({
      title: r.title,
      description: r.description || "",
      tag: r.tag,
      duration: r.duration,
      views: r.views,
      gradient: r.gradient,
      thumbnailUrl: r.thumbnailUrl || "",
      videoUrl: r.videoUrl,
      order: r.order || 1,
      published: r.published,
    });
    setReelModal(true);
  };

  const handleSaveReel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reelForm.title || !reelForm.videoUrl) return;
    const payload = { ...reelForm, order: Number(reelForm.order) || 1 };
    if (editingReel) {
      updateReel(editingReel._id, payload);
      toast.success("Reel updated!");
    } else {
      addReel(payload);
      toast.success("Reel added to website!");
    }
    setReelModal(false);
  };

  const handleSaveHero = (e: React.FormEvent) => {
    e.preventDefault();
    updateHeroConfig({
      badgeText: heroForm.badgeText,
      headlinePrefix: heroForm.headlinePrefix,
      headlineHighlight1: heroForm.headlineHighlight1,
      headlineHighlight2: heroForm.headlineHighlight2,
      tagline: heroForm.tagline,
      subheadline: heroForm.subheadline,
      helpline: heroForm.helpline,
      enrollmentBenefitTitle: heroForm.enrollmentBenefitTitle,
      enrollmentBenefitText: heroForm.enrollmentBenefitText,
      highlights: heroForm.highlightsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    toast.success("Landing Page Hero & Academy info updated!");
  };

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Website Content Manager
            </h1>
            <p className="text-sm text-slate-500">
              Manage Landing Page Reels & Shorts, Hero copy, FAQs, and the FETA Roadmap.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900 w-fit">
          {[
            { id: "reels", label: `Reels & Shorts (${reels.length})`, icon: Film },
            { id: "hero", label: "Hero & Academy Info", icon: LayoutTemplate },
            { id: "faqs", label: `FAQs (${faqs.length})`, icon: HelpCircle },
            { id: "roadmap", label: `FETA Roadmap (${roadmap.length})`, icon: Map },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as WebsiteTab)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer",
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: REELS & SHORTS (TABULAR CRUD) */}
        {tab === "reels" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reels by title or tag..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Button onClick={openCreateReel}>
                <Plus className="h-4 w-4" /> Add Reel / Short
              </Button>
            </div>

            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-4 py-3.5">Reel Title & Description</th>
                    <th className="px-4 py-3.5">Tag</th>
                    <th className="px-4 py-3.5">Duration</th>
                    <th className="px-4 py-3.5">Views</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedReels.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                        {r.order}
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {r.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {r.description || r.videoUrl}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge>{r.tag}</Badge>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">{r.duration}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">{r.views}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant={r.published ? "success" : "secondary"}>
                          {r.published ? "Live" : "Hidden"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setPreviewReel(r)}
                            title="Preview Reel"
                          >
                            <Eye className="h-3.5 w-3.5" /> Preview
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              toggleReelPublish(r._id);
                              toast.info("Reel visibility toggled");
                            }}
                            title="Toggle Publish"
                          >
                            {r.published ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openEditReel(r)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-500 hover:text-rose-600"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Delete "${r.title}"?`,
                                description:
                                  "This reel will be permanently removed from the Home Page carousel.",
                                onConfirm: () => {
                                  deleteReel(r._id);
                                  toast.success("Reel deleted");
                                },
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: HERO & ACADEMY INFO */}
        {tab === "hero" && (
          <Card>
            <CardHeader>
              <CardTitle>Landing Page Hero & Academy Details</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveHero} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Top Badge Text</label>
                    <Input
                      value={heroForm.badgeText}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, badgeText: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Tagline</label>
                    <Input
                      value={heroForm.tagline}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, tagline: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-semibold">Headline Prefix</label>
                    <Input
                      value={heroForm.headlinePrefix}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, headlinePrefix: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Highlight 1</label>
                    <Input
                      value={heroForm.headlineHighlight1}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, headlineHighlight1: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Highlight 2</label>
                    <Input
                      value={heroForm.headlineHighlight2}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, headlineHighlight2: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold">Subheadline</label>
                  <Textarea
                    value={heroForm.subheadline}
                    onChange={(e) =>
                      setHeroForm({ ...heroForm, subheadline: e.target.value })
                    }
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-semibold">Admission Helpline</label>
                    <Input
                      value={heroForm.helpline}
                      onChange={(e) =>
                        setHeroForm({ ...heroForm, helpline: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Benefit Title</label>
                    <Input
                      value={heroForm.enrollmentBenefitTitle}
                      onChange={(e) =>
                        setHeroForm({
                          ...heroForm,
                          enrollmentBenefitTitle: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Benefit Description</label>
                    <Input
                      value={heroForm.enrollmentBenefitText}
                      onChange={(e) =>
                        setHeroForm({
                          ...heroForm,
                          enrollmentBenefitText: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold">
                    Hero Checklist Highlights (comma-separated)
                  </label>
                  <Input
                    value={heroForm.highlightsText}
                    onChange={(e) =>
                      setHeroForm({ ...heroForm, highlightsText: e.target.value })
                    }
                  />
                </div>

                <Button type="submit" size="lg">
                  Save Hero Content
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* TAB 3: FAQs MANAGER (TABULAR CRUD) */}
        {tab === "faqs" && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setEditingFaq(null);
                  setFaqForm({
                    question: "",
                    answer: "",
                    category: "Admissions & Fees",
                    order: faqs.length + 1,
                    published: true,
                  });
                  setFaqModal(true);
                }}
              >
                <Plus className="h-4 w-4" /> Add FAQ
              </Button>
            </div>

            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-4 py-3.5">Question</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedFaqs.map((f) => (
                    <tr key={f._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 font-mono text-xs">{f.order}</td>
                      <td className="px-4 py-3.5 font-semibold max-w-md truncate">
                        {f.question}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="secondary">{f.category}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={f.published ? "success" : "secondary"}>
                          {f.published ? "Live" : "Hidden"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="outline" onClick={() => setReadFaq(f)}>
                            <Eye className="h-3.5 w-3.5" /> Read
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingFaq(f);
                              setFaqForm({
                                question: f.question,
                                answer: f.answer,
                                category: f.category,
                                order: f.order,
                                published: f.published,
                              });
                              setFaqModal(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-500 hover:text-rose-600"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: "Delete this FAQ?",
                                description: f.question,
                                onConfirm: () => {
                                  deleteFaq(f._id);
                                  toast.success("FAQ deleted");
                                },
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PROGRAM ROADMAP (TABULAR CRUD) */}
        {tab === "roadmap" && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setEditingRoad(null);
                  setRoadForm({
                    dayRange: "Days 1 – 10",
                    title: "",
                    description: "",
                    tag: "Theory",
                    order: roadmap.length + 1,
                    published: true,
                  });
                  setRoadModal(true);
                }}
              >
                <Plus className="h-4 w-4" /> Add Roadmap Step
              </Button>
            </div>

            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-4 py-3.5">Day Range</th>
                    <th className="px-4 py-3.5">Title</th>
                    <th className="px-4 py-3.5">Tag</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedRoadmap.map((step) => (
                    <tr key={step._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 font-mono text-xs">{step.order}</td>
                      <td className="px-4 py-3.5 font-bold text-teal-600 text-xs">
                        {step.dayRange}
                      </td>
                      <td className="px-4 py-3.5 font-semibold">{step.title}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant="secondary">{step.tag}</Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={step.published ? "success" : "secondary"}>
                          {step.published ? "Live" : "Hidden"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="outline" onClick={() => setReadRoad(step)}>
                            <Eye className="h-3.5 w-3.5" /> Read
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingRoad(step);
                              setRoadForm({
                                dayRange: step.dayRange,
                                title: step.title,
                                description: step.description,
                                tag: step.tag,
                                order: step.order,
                                published: step.published,
                              });
                              setRoadModal(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-500 hover:text-rose-600"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Delete "${step.title}"?`,
                                description: "This step will be removed from the FETA Roadmap.",
                                onConfirm: () => {
                                  deleteRoadmapStep(step._id);
                                  toast.success("Roadmap step deleted");
                                },
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Reel Modal */}
      <Dialog open={reelModal} onOpenChange={setReelModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingReel ? "Edit Reel / Short" : "Add Reel / Short"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveReel} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Reel Title *</label>
              <Input
                required
                value={reelForm.title}
                onChange={(e) => setReelForm({ ...reelForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Description / Caption</label>
              <Textarea
                value={reelForm.description}
                onChange={(e) => setReelForm({ ...reelForm, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <div>
                <label className="text-xs font-semibold">Tag</label>
                <Input
                  value={reelForm.tag}
                  onChange={(e) => setReelForm({ ...reelForm, tag: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Duration</label>
                <Input
                  value={reelForm.duration}
                  onChange={(e) => setReelForm({ ...reelForm, duration: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Views</label>
                <Input
                  value={reelForm.views}
                  onChange={(e) => setReelForm({ ...reelForm, views: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Order</label>
                <Input
                  type="number"
                  value={reelForm.order}
                  onChange={(e) =>
                    setReelForm({ ...reelForm, order: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <MediaUploader
              kind="image"
              label="Thumbnail Image (Optional — URL or Upload)"
              value={reelForm.thumbnailUrl}
              onChange={(url) => setReelForm({ ...reelForm, thumbnailUrl: url })}
            />
            <MediaUploader
              kind="video"
              label="Reel Video (YouTube/Drive URL or Upload) *"
              value={reelForm.videoUrl}
              onChange={(url) => setReelForm({ ...reelForm, videoUrl: url })}
            />
            <div>
              <label className="text-xs font-semibold">Card Gradient Theme</label>
              <Select
                value={reelForm.gradient}
                onChange={(e) => setReelForm({ ...reelForm, gradient: e.target.value })}
              >
                {gradients.map((g) => (
                  <option key={g.label} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={reelForm.published}
                onChange={(e) => setReelForm({ ...reelForm, published: e.target.checked })}
                className="h-4 w-4 accent-teal-600 rounded"
              />
              Published on Home Page Carousel
            </label>
            <Button type="submit" className="w-full">
              {editingReel ? "Save Reel Changes" : "Create Reel"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Read / Preview Reel Modal */}
      <Dialog open={!!previewReel} onOpenChange={(v) => !v && setPreviewReel(null)}>
        <DialogContent className="max-w-sm p-4">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-base pr-6">{previewReel?.title}</DialogTitle>
          </DialogHeader>
          {previewReel && (
            <div className="space-y-3">
              <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl bg-slate-950">
                <iframe
                  src={parseVideoUrl(previewReel.videoUrl).embedUrl}
                  title={previewReel.title}
                  className="h-full w-full"
                  allowFullScreen
                />
              </div>
              <p className="text-xs text-slate-500">{previewReel.description}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit FAQ Modal */}
      <Dialog open={faqModal} onOpenChange={setFaqModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingFaq ? "Edit FAQ" : "Add New FAQ"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!faqForm.question || !faqForm.answer) return;
              const payload = { ...faqForm, order: Number(faqForm.order) || 1 };
              if (editingFaq) {
                updateFaq(editingFaq._id, payload);
                toast.success("FAQ updated!");
              } else {
                addFaq(payload);
                toast.success("FAQ added!");
              }
              setFaqModal(false);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">Question *</label>
              <Input
                required
                value={faqForm.question}
                onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Answer *</label>
              <Textarea
                required
                value={faqForm.answer}
                onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Category</label>
                <Input
                  value={faqForm.category}
                  onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Order</label>
                <Input
                  type="number"
                  value={faqForm.order}
                  onChange={(e) =>
                    setFaqForm({ ...faqForm, order: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={faqForm.published}
                onChange={(e) => setFaqForm({ ...faqForm, published: e.target.checked })}
                className="h-4 w-4 accent-teal-600 rounded"
              />
              Published
            </label>
            <Button type="submit" className="w-full">
              {editingFaq ? "Save FAQ" : "Create FAQ"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Read FAQ Dialog */}
      <Dialog open={!!readFaq} onOpenChange={(v) => !v && setReadFaq(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{readFaq?.question}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <Badge variant="secondary">{readFaq?.category}</Badge>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {readFaq?.answer}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Roadmap Modal */}
      <Dialog open={roadModal} onOpenChange={setRoadModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRoad ? "Edit Roadmap Step" : "Add Roadmap Step"}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!roadForm.title || !roadForm.dayRange) return;
              const payload = { ...roadForm, order: Number(roadForm.order) || 1 };
              if (editingRoad) {
                updateRoadmapStep(editingRoad._id, payload);
                toast.success("Roadmap step updated!");
              } else {
                addRoadmapStep(payload);
                toast.success("Roadmap step added!");
              }
              setRoadModal(false);
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Day Range *</label>
                <Input
                  required
                  value={roadForm.dayRange}
                  onChange={(e) => setRoadForm({ ...roadForm, dayRange: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Tag</label>
                <Input
                  value={roadForm.tag}
                  onChange={(e) => setRoadForm({ ...roadForm, tag: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Title *</label>
              <Input
                required
                value={roadForm.title}
                onChange={(e) => setRoadForm({ ...roadForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Description *</label>
              <Textarea
                required
                value={roadForm.description}
                onChange={(e) =>
                  setRoadForm({ ...roadForm, description: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="text-xs font-semibold">Order</label>
                <Input
                  type="number"
                  value={roadForm.order}
                  onChange={(e) =>
                    setRoadForm({ ...roadForm, order: Number(e.target.value) })
                  }
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={roadForm.published}
                  onChange={(e) =>
                    setRoadForm({ ...roadForm, published: e.target.checked })
                  }
                  className="h-4 w-4 accent-teal-600 rounded"
                />
                Published
              </label>
            </div>
            <Button type="submit" className="w-full">
              {editingRoad ? "Save Changes" : "Add Step"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Read Roadmap Dialog */}
      <Dialog open={!!readRoad} onOpenChange={(v) => !v && setReadRoad(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{readRoad?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex gap-2">
              <Badge>{readRoad?.dayRange}</Badge>
              <Badge variant="secondary">{readRoad?.tag}</Badge>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {readRoad?.description}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(v) => setConfirmState((s) => ({ ...s, open: v }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel="Delete"
        onConfirm={confirmState.onConfirm}
      />
    </AppShell>
  );
}
