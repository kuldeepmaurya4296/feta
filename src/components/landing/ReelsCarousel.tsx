"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Film, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { Reel } from "@/data";
import { parseVideoUrl, safeUrl } from "@/lib/utils";

export function ReelsCarousel() {
  const { reels, landing } = useLMS();
  const publishedReels = reels.filter((r) => r.published);
  const seamlessReels =
    publishedReels.length > 0 ? [...publishedReels, ...publishedReels] : [];

  const trackRef = useRef<HTMLDivElement>(null);
  const [activeReel, setActiveReel] = useState<Reel | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || seamlessReels.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId = 0;
    const speed = 0.65;

    const tick = () => {
      if (!paused && el.scrollWidth > el.clientWidth) {
        el.scrollLeft += speed;
        const half = el.scrollWidth / 2;
        if (el.scrollLeft >= half) {
          el.scrollLeft -= half;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [paused, seamlessReels.length]);

  const scrollByCard = (dir: "left" | "right") => {
    if (!trackRef.current) return;
    const offset = dir === "left" ? -280 : 280;
    trackRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  if (publishedReels.length === 0) return null;

  const parsed = activeReel ? parseVideoUrl(activeReel.videoUrl) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge>
            <Film className="h-3 w-3" /> {landing.reelsBadge}
          </Badge>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
            {landing.reelsTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {landing.reelsText}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => scrollByCard("left")}
            aria-label="Scroll reels left"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => scrollByCard("right")}
            aria-label="Scroll reels right"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Seamless Carousel with Light Green Side Shadows and Hidden Scrollbar */}
      <div
        className="relative"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => {
          setPaused(false);
          setHoveredKey(null);
        }}
      >
        <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-14 sm:w-24 bg-gradient-to-r from-emerald-100/95 via-teal-50/70 to-transparent dark:from-emerald-950/90 dark:via-teal-950/60" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-14 sm:w-24 bg-gradient-to-l from-emerald-100/95 via-teal-50/70 to-transparent dark:from-emerald-950/90 dark:via-teal-950/60" />

        <div
          ref={trackRef}
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          className="flex gap-4 overflow-x-auto py-2 [&::-webkit-scrollbar]:hidden"
        >
          {seamlessReels.map((reel, idx) => {
            const cardKey = `${reel._id}-${idx}`;
            const isHovered = hoveredKey === cardKey;
            const parsedHover = parseVideoUrl(reel.videoUrl);
            const hoverSep = parsedHover.embedUrl.includes("?") ? "&" : "?";
            const hoverEmbed =
              isHovered && parsedHover.provider !== "mp4" && parsedHover.embedUrl
                ? `${parsedHover.embedUrl}${hoverSep}autoplay=1&mute=1&controls=0`
                : "";

            return (
              <button
                key={cardKey}
                type="button"
                onMouseEnter={() => setHoveredKey(cardKey)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => setActiveReel(reel)}
                className="group relative aspect-[9/16] w-56 sm:w-60 shrink-0 overflow-hidden rounded-3xl border border-slate-200 text-left shadow-md transition-transform duration-300 hover:-translate-y-1.5 hover:shadow-xl dark:border-slate-800 cursor-pointer"
              >
                <div
                  className={`absolute inset-0 bg-gradient-to-b ${reel.gradient} opacity-95`}
                />
                {reel.thumbnailUrl && safeUrl(reel.thumbnailUrl, { allowBlob: true, allowRelative: true, allowImageData: true }) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeUrl(reel.thumbnailUrl, { allowBlob: true, allowRelative: true, allowImageData: true })}
                    alt={reel.title}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_60%)]" />

                {isHovered && parsedHover.provider === "mp4" && (
                  <video
                    src={parsedHover.embedUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="pointer-events-none absolute inset-0 z-10 h-full w-full object-cover"
                  />
                )}
                {isHovered && hoverEmbed && (
                  <iframe
                    src={hoverEmbed}
                    title={reel.title}
                    className="pointer-events-none absolute inset-0 z-10 h-full w-full scale-125 object-cover"
                    allow="autoplay; encrypted-media"
                  />
                )}

                <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4">
                  <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-bold uppercase text-white backdrop-blur-sm">
                    {reel.tag}
                  </span>
                  <span className="rounded-full bg-slate-950/60 px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                    {reel.duration}
                  </span>
                </div>

                {!isHovered && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-md transition-transform duration-200 group-hover:scale-110 shadow-lg">
                      <Play className="h-6 w-6 fill-white translate-x-0.5" />
                    </div>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-4 text-white">
                  <p className="text-sm font-bold leading-snug line-clamp-2">
                    {reel.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-teal-300 font-semibold">
                    <Sparkles className="h-3 w-3" />{" "}
                    {isHovered ? "Playing preview · Click for sound" : reel.duration}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <Dialog open={!!activeReel} onOpenChange={(v) => !v && setActiveReel(null)}>
        <DialogContent className="max-w-sm p-4">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-base pr-6">
              {activeReel?.title}
            </DialogTitle>
          </DialogHeader>
          {parsed?.embedUrl && (
            <div className="aspect-[9/16] max-h-[75vh] w-auto max-w-full mx-auto overflow-hidden rounded-2xl bg-slate-950">
              {parsed.provider === "mp4" ? (
                <video
                  src={parsed.embedUrl}
                  controls
                  autoPlay
                  className="h-full w-full object-cover"
                />
              ) : (
                <iframe
                  src={`${parsed.embedUrl}${parsed.embedUrl.includes("?") ? "&" : "?"}autoplay=1`}
                  title={activeReel?.title}
                  className="h-full w-full"
                  sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
