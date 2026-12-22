"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { LANDING_ICONS } from "@/components/landing/landingIcons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { LandingContent, LandingIcon } from "@/data";
import { safeUrl } from "@/lib/utils";

/** One-item-per-line textarea bound to a string list (blank lines are dropped on save). */
function LinesField({ label, value, onChange, rows = 3 }: { label: string; value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  return (
    <div>
      <label className="text-xs font-semibold">{label} (one per line)</label>
      <Textarea rows={rows} value={value.join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} />
    </div>
  );
}

function Field({ label, value, onChange, long }: { label: string; value: string; onChange: (v: string) => void; long?: boolean }) {
  return (
    <div>
      <label className="text-xs font-semibold">{label}</label>
      {long ? (
        <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

const clean = (list: string[]) => list.map((l) => l.trim()).filter(Boolean);

/** Website CMS → Landing Text: every marketing line on the home page, register page and navbar. */
export function LandingContentForm() {
  const { landing, updateLanding } = useLMS();
  const [f, setF] = useState<LandingContent>(landing);
  const set = <K extends keyof LandingContent>(key: K, value: LandingContent[K]) => setF((prev) => ({ ...prev, [key]: value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const options = clean(f.demoQuiz.options);
    if (options.length < 2) return toast.error("The demo quiz needs at least two answers.");
    // Blank lines are dropped, so point at the same answer in the cleaned list.
    const correctText = f.demoQuiz.options[f.demoQuiz.correctIndex]?.trim() ?? "";
    const correctIndex = Math.max(0, options.indexOf(correctText));
    updateLanding({
      ...f,
      methodology: {
        ...f.methodology,
        pillars: f.methodology.pillars
          .filter((p) => p.label.trim() || p.title.trim())
          .map((p) => ({ ...p, points: clean(p.points) })),
      },
      demoQuiz: { ...f.demoQuiz, options, correctIndex },
      portals: { ...f.portals, studentPoints: clean(f.portals.studentPoints), adminPoints: clean(f.portals.adminPoints) },
      features: { ...f.features, items: f.features.items.filter((i) => i.title.trim()) },
      banner: { ...f.banner, points: clean(f.banner.points) },
      navLinks: f.navLinks.filter((l) => l.label.trim() && safeUrl(l.href, { allowRelative: true })),
    });
    toast.success("Landing page text saved");
  };

  const pillars = f.methodology.pillars;
  const setPillar = (idx: number, patch: Partial<(typeof pillars)[number]>) =>
    set("methodology", { ...f.methodology, pillars: pillars.map((p, i) => (i === idx ? { ...p, ...patch } : p)) });
  const items = f.features.items;
  const setItem = (idx: number, patch: Partial<(typeof items)[number]>) =>
    set("features", { ...f.features, items: items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) });

  return (
    <form onSubmit={save} className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Hero buttons, programs &amp; reels</CardTitle>
          <p className="text-xs text-slate-500">
            In the programs heading, {"{count}"} becomes the number of published courses and {"{academy}"} the short name.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Main button" value={f.heroPrimaryCta} onChange={(v) => set("heroPrimaryCta", v)} />
          <Field label="Second button" value={f.heroSecondaryCta} onChange={(v) => set("heroSecondaryCta", v)} />
          <Field label="Programs badge" value={f.programsBadge} onChange={(v) => set("programsBadge", v)} />
          <Field label="Programs heading" value={f.programsTitle} onChange={(v) => set("programsTitle", v)} />
          <Field label="Offline course card button" value={f.offlineCardCta} onChange={(v) => set("offlineCardCta", v)} />
          <Field label="Reels badge" value={f.reelsBadge} onChange={(v) => set("reelsBadge", v)} />
          <Field label="Reels heading" value={f.reelsTitle} onChange={(v) => set("reelsTitle", v)} />
          <Field label="Reels intro" value={f.reelsText} onChange={(v) => set("reelsText", v)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Methodology pillars</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Badge" value={f.methodology.badge} onChange={(v) => set("methodology", { ...f.methodology, badge: v })} />
            <Field label="Heading" value={f.methodology.title} onChange={(v) => set("methodology", { ...f.methodology, title: v })} />
          </div>
          {pillars.map((p, idx) => (
            <div key={idx} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-800">
              <Field label="Phase" value={p.phase} onChange={(v) => setPillar(idx, { phase: v })} />
              <Field label="Tab label" value={p.label} onChange={(v) => setPillar(idx, { label: v })} />
              <div className="sm:col-span-2">
                <Field label="Title" value={p.title} onChange={(v) => setPillar(idx, { title: v })} />
              </div>
              <div className="sm:col-span-2">
                <Field label="Description" long value={p.text} onChange={(v) => setPillar(idx, { text: v })} />
              </div>
              <div className="sm:col-span-2">
                <LinesField label="Points" value={p.points} onChange={(v) => setPillar(idx, { points: v })} />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-rose-500"
                  disabled={pillars.length <= 1}
                  onClick={() => set("methodology", { ...f.methodology, pillars: pillars.filter((_, i) => i !== idx) })}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove pillar
                </Button>
              </div>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              set("methodology", {
                ...f.methodology,
                pillars: [...pillars, { phase: `Phase ${pillars.length + 1}`, label: "", title: "", text: "", points: [] }],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add pillar
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Unlock demo quiz &amp; portal preview</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Demo badge" value={f.demoQuiz.badge} onChange={(v) => set("demoQuiz", { ...f.demoQuiz, badge: v })} />
          <Field label="Demo heading" value={f.demoQuiz.title} onChange={(v) => set("demoQuiz", { ...f.demoQuiz, title: v })} />
          <div className="sm:col-span-2">
            <Field label="Question" value={f.demoQuiz.question} onChange={(v) => set("demoQuiz", { ...f.demoQuiz, question: v })} />
          </div>
          <LinesField label="Answers" value={f.demoQuiz.options} onChange={(v) => set("demoQuiz", { ...f.demoQuiz, options: v })} />
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Correct answer</label>
              <Select aria-label="Correct answer"
                value={f.demoQuiz.correctIndex}
                onChange={(e) => set("demoQuiz", { ...f.demoQuiz, correctIndex: Number(e.target.value) })}
              >
                {f.demoQuiz.options.map((o, i) =>
                  o.trim() ? (
                    <option key={i} value={i}>
                      {o}
                    </option>
                  ) : null
                )}
              </Select>
            </div>
            <Field
              label="Module it unlocks"
              value={f.demoQuiz.moduleName}
              onChange={(v) => set("demoQuiz", { ...f.demoQuiz, moduleName: v })}
            />
          </div>
          <div className="sm:col-span-2">
            <Field label="Portal preview label" value={f.portals.label} onChange={(v) => set("portals", { ...f.portals, label: v })} />
          </div>
          <div className="space-y-3">
            <Field label="Student heading" value={f.portals.studentTitle} onChange={(v) => set("portals", { ...f.portals, studentTitle: v })} />
            <LinesField label="Student points" value={f.portals.studentPoints} onChange={(v) => set("portals", { ...f.portals, studentPoints: v })} />
            <Field label="Student button" value={f.portals.studentCta} onChange={(v) => set("portals", { ...f.portals, studentCta: v })} />
          </div>
          <div className="space-y-3">
            <Field label="Admin heading" value={f.portals.adminTitle} onChange={(v) => set("portals", { ...f.portals, adminTitle: v })} />
            <LinesField label="Admin points" value={f.portals.adminPoints} onChange={(v) => set("portals", { ...f.portals, adminPoints: v })} />
            <Field label="Admin button" value={f.portals.adminCta} onChange={(v) => set("portals", { ...f.portals, adminCta: v })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Feature cards</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Badge" value={f.features.badge} onChange={(v) => set("features", { ...f.features, badge: v })} />
            <Field label="Heading" value={f.features.title} onChange={(v) => set("features", { ...f.features, title: v })} />
            <div className="sm:col-span-2">
              <Field label="Intro" long value={f.features.text} onChange={(v) => set("features", { ...f.features, text: v })} />
            </div>
          </div>
          {items.map((it, idx) => (
            <div key={idx} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[140px_1fr_auto] dark:border-slate-800">
              <div>
                <label className="text-xs font-semibold">Icon</label>
                <Select aria-label="Icon" value={it.icon} onChange={(e) => setItem(idx, { icon: e.target.value as LandingIcon })}>
                  {(Object.keys(LANDING_ICONS) as LandingIcon[]).map((k) => (
                    <option key={k} value={k}>
                      {LANDING_ICONS[k].label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Field label="Title" value={it.title} onChange={(v) => setItem(idx, { title: v })} />
                <Field label="Text" long value={it.text} onChange={(v) => setItem(idx, { text: v })} />
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="self-start text-rose-500"
                aria-label="Remove feature"
                onClick={() => set("features", { ...f.features, items: items.filter((_, i) => i !== idx) })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => set("features", { ...f.features, items: [...items, { icon: "sparkles", title: "", text: "" }] })}
          >
            <Plus className="h-3.5 w-3.5" /> Add feature
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Roadmap, FAQ, bottom banner &amp; footer</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Roadmap badge" value={f.roadmapBadge} onChange={(v) => set("roadmapBadge", v)} />
          <Field label="Roadmap heading" value={f.roadmapTitle} onChange={(v) => set("roadmapTitle", v)} />
          <Field label="Roadmap button" value={f.roadmapCta} onChange={(v) => set("roadmapCta", v)} />
          <div />
          <Field label="FAQ badge" value={f.faqBadge} onChange={(v) => set("faqBadge", v)} />
          <Field label="FAQ heading" value={f.faqTitle} onChange={(v) => set("faqTitle", v)} />
          <Field label="Banner badge" value={f.banner.badge} onChange={(v) => set("banner", { ...f.banner, badge: v })} />
          <Field label="Banner heading" value={f.banner.title} onChange={(v) => set("banner", { ...f.banner, title: v })} />
          <div className="sm:col-span-2">
            <Field label="Banner text" long value={f.banner.text} onChange={(v) => set("banner", { ...f.banner, text: v })} />
          </div>
          <LinesField label="Banner points" value={f.banner.points} onChange={(v) => set("banner", { ...f.banner, points: v })} rows={2} />
          <div className="space-y-3">
            <Field label="Banner main button" value={f.banner.primaryCta} onChange={(v) => set("banner", { ...f.banner, primaryCta: v })} />
            <Field label="Banner second button" value={f.banner.secondaryCta} onChange={(v) => set("banner", { ...f.banner, secondaryCta: v })} />
          </div>
          <div className="sm:col-span-2">
            <Field label="Footer note (after the academy name)" value={f.footerNote} onChange={(v) => set("footerNote", v)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top menu links &amp; register page fee choices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {f.navLinks.map((l, idx) => (
            <div key={idx} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Field
                label="Menu label"
                value={l.label}
                onChange={(v) => set("navLinks", f.navLinks.map((x, i) => (i === idx ? { ...x, label: v } : x)))}
              />
              <Field
                label="Link (/courses or /#features)"
                value={l.href}
                onChange={(v) => set("navLinks", f.navLinks.map((x, i) => (i === idx ? { ...x, href: v } : x)))}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-rose-500"
                aria-label="Remove link"
                onClick={() => set("navLinks", f.navLinks.filter((_, i) => i !== idx))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => set("navLinks", [...f.navLinks, { label: "", href: "/#" }])}>
            <Plus className="h-3.5 w-3.5" /> Add menu link
          </Button>
          <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 dark:border-slate-800">
            <Field
              label="Pay-later option title"
              value={f.feePlans.payLaterTitle}
              onChange={(v) => set("feePlans", { ...f.feePlans, payLaterTitle: v })}
            />
            <Field
              label="Pay-later badge"
              value={f.feePlans.payLaterBadge}
              onChange={(v) => set("feePlans", { ...f.feePlans, payLaterBadge: v })}
            />
            <Field
              label="Pay-later text"
              long
              value={f.feePlans.payLaterText}
              onChange={(v) => set("feePlans", { ...f.feePlans, payLaterText: v })}
            />
            <Field
              label="Full-fee option text"
              long
              value={f.feePlans.fullText}
              onChange={(v) => set("feePlans", { ...f.feePlans, fullText: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" size="lg">
        Save Landing Text
      </Button>
    </form>
  );
}
