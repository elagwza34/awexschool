"use client";
import { useState } from "react";
import { Play, VideoOff } from "lucide-react";

export function IntroPlayer({
  id,
  poster,
  preview,
}: {
  id?: string;
  poster?: string;
  preview?: { url: string; upload: boolean };
}) {
  const [item, set] = useState<typeof preview>(),
    [busy, start] = useState(false),
    [failed, fail] = useState(false);
  async function load() {
    start(true);
    fail(false);
    try {
      if (preview) set(preview);
      else {
        const response = await fetch("/api/teacher-intro/" + id, { cache: "no-store" });
        if (!response.ok) throw Error();
        set(await response.json());
      }
    } catch {
      fail(true);
    } finally {
      start(false);
    }
  }
  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#082f29] text-white"
      aria-label="الفيديو التعريفي"
      role="group"
    >
      {failed ? (
        <div role="status" className="grid h-full place-content-center justify-items-center gap-2">
          <VideoOff />
          الفيديو غير متاح حاليًا
          <button className="underline" onClick={load} type="button">
            إعادة المحاولة
          </button>
        </div>
      ) : item ? (
        item.upload ? (
          <video
            src={item.url}
            aria-label="الفيديو التعريفي"
            controls
            playsInline
            preload="metadata"
            className="size-full"
            onError={() => fail(true)}
          />
        ) : (
          <iframe
            src={item.url}
            title="مشغل الفيديو التعريفي"
            className="size-full border-0"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            allow="fullscreen; picture-in-picture"
            onError={() => fail(true)}
          />
        )
      ) : (
        <button
          type="button"
          aria-label="تشغيل الفيديو التعريفي"
          disabled={busy}
          onClick={load}
          className="grid size-full place-content-center justify-items-center gap-3 bg-cover bg-center focus-visible:outline-4 focus-visible:-outline-offset-4"
          style={{
            backgroundImage: poster
              ? 'linear-gradient(#082f2955,#082f29cb),url("' + poster + '")'
              : "radial-gradient(ellipse at top right,#198065,transparent 70%)",
          }}
        >
          <span className="grid size-14 place-items-center rounded-full bg-white text-emerald-900 shadow-lg">
            <Play fill="currentColor" />
          </span>
          <span className="text-sm font-bold">{busy ? "جارٍ التحميل…" : "الفيديو التعريفي"}</span>
        </button>
      )}
    </div>
  );
}
