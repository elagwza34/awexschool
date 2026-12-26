"use client";
import { useState, useTransition } from "react";
import { Button } from "@/shared/components/ui/button";
import { configureIntro, decideIntro } from "./actions";
import { type Settings, type Version, providers } from "./sources";

export function Decision({ video: v }: { video: Version }) {
  const [busy, start] = useTransition(),
    [message, set] = useState("");
  const choices: Record<string, string> =
    v.state === "submitted"
      ? { under_review: "بدء المراجعة" }
      : v.state === "under_review"
        ? { published: "اعتماد ونشر", changes_requested: "طلب تعديل", rejected: "رفض" }
        : v.state === "published"
          ? { unpublished: "إيقاف النشر" }
          : {};
  if (!Object.keys(choices).length) return null;
  return (
    <form
      className="grid gap-3"
      action={(data) => {
        const value = String(data.get("next"));
        if (!["published", "under_review"].includes(value) && !String(data.get("reason") ?? "").trim()) {
          set("اكتب سبب القرار أولًا.");
          return;
        }
        if (value === "published" && !v.duration && !Number(data.get("seconds"))) {
          set("سجّل مدة الفيديو بعد معاينته.");
          return;
        }
        if (!confirm(choices[value] + " · " + v.name + "؟")) return;
        start(async () =>
          set(
            (await decideIntro(data).catch(() => false))
              ? "تم تسجيل القرار."
              : "تعذّر تسجيل القرار. راجع إتاحة الفيديو وحالة الطلب.",
          ),
        );
      }}
    >
      <input type="hidden" name="id" value={v.id} />
      {v.state === "under_review" && !v.duration && (
        <label>
          مدة الفيديو بالثواني بعد التحقق اليدوي (حتى {v.limit_seconds})
          <input className="field" type="number" name="seconds" min={1} max={v.limit_seconds} />
        </label>
      )}
      {v.state !== "submitted" && (
        <label>
          سبب القرار المرسل للمدرس
          <input className="field" name="reason" maxLength={500} />
        </label>
      )}
      <p role="status">{message}</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(choices).map(([value, label]) => (
          <Button
            type="submit"
            key={value}
            variant={["published", "under_review"].includes(value) ? "default" : "outline"}
            name="next"
            value={value}
            disabled={busy}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
  );
}
export function VideoSettings({ config: c }: { config: Settings }) {
  const [busy, start] = useTransition(),
    [message, set] = useState("");
  return (
    <form
      className="soft-card grid gap-4 p-5"
      action={(data) =>
        start(async () =>
          set(
            (await configureIntro(data).catch(() => false))
              ? "تم حفظ الإعدادات."
              : "لم يتم الحفظ. اختر صيغة ومزوّدًا لكل طريقة مفعلة.",
          ),
        )
      }
    >
      <h2 className="text-lg font-bold">إعدادات الفيديوهات التعريفية</h2>
      <div className="flex flex-wrap gap-5">
        {(["enabled", "uploads", "external"] as const).map((k, i) => (
          <label key={k}>
            <input type="checkbox" defaultChecked={c[k]} name={k} />{" "}
            {["تفعيل الفيديو", "الرفع المباشر", "الروابط الخارجية"][i]}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          أقصى حجم بالميجابايت
          <input
            type="number"
            min={1}
            max={2048}
            required
            name="max_mb"
            defaultValue={c.max_mb}
            className="field"
          />
        </label>
        <label>
          أقصى مدة بالثواني
          <input
            type="number"
            min={1}
            max={86400}
            required
            name="max_seconds"
            defaultValue={c.max_seconds}
            className="field"
          />
        </label>
        <label>
          أيام الاحتفاظ بالملفات غير المنشورة
          <input
            type="number"
            min={1}
            max={3650}
            name="retention_days"
            defaultValue={c.retention_days ?? ""}
            placeholder="دون حد"
            className="field"
          />
        </label>
      </div>
      <p className="text-sm">
        حدود الحجم والمدة للطلبات الجديدة. يسري أيضًا حد التخزين على المشروع. تنتهي معاينة الملفات المؤرشفة بانقضاء
        مدة الاحتفاظ، دون حذف السجل أو الملف تلقائيًا.
      </p>
      <fieldset className="flex gap-4">
        <legend>صيغ الملفات</legend>
        {["mp4", "webm"].map((f) => (
          <label key={f}>
            <input type="checkbox" name="formats" value={f} defaultChecked={c.formats.includes(f)} />{" "}
            {f.toUpperCase()}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex gap-4">
        <legend>المزوّدون المسموحون</legend>
        {Object.entries(providers).map(([k, f]) => (
          <label key={k}>
            <input type="checkbox" name="providers" value={k} defaultChecked={c.providers.includes(k)} /> {f}
          </label>
        ))}
      </fieldset>
      <Button className="justify-self-start" disabled={busy} type="submit">
        حفظ إعدادات الفيديو
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
