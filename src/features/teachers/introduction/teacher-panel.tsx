"use client";
import { useRef, useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { compressVideo, storageLimit } from "./compress-video";
import { uploadIntro } from "./upload";
import { beginIntro, submitIntro } from "./actions";
import { date, states, embed, externalSource, sourceName, type Settings, type Version } from "./sources";
import { IntroPlayer } from "./player";

export function TeacherPanel({ config, rows, teacher }: { config: Settings; rows: Version[]; teacher: string }) {
  const router = useRouter(),
    task = useRef<AbortController | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [busy, start] = useTransition(),
    [progress, setProgress] = useState<number | null>(null);
  const [link, setLink] = useState(""),
    [file, setFile] = useState<File>(),
    [url, setUrl] = useState(""),
    [message, setMessage] = useState("");
  const draft = rows.find((v) => v.state === "draft"),
    waiting = rows.some((v) => ["submitted", "under_review"].includes(v.state));
  const [method, choose] = useState(
    draft ? (draft.source === "upload" ? "upload" : "external") : config.uploads ? "upload" : "external",
  );
  const [local, setLocal] = useState<string | null>(null);
  const source = externalSource(link.trim()),
    external = source && config.providers.includes(source.source) ? embed(source.source, source.media) : null;
  const uploading = method === "upload";
  const active = local || draft?.id;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(
    () => () => {
      void task.current?.abort();
    },
    [],
  );
  function pick(f?: File) {
    if (!f) return;
    setMessage("");
    setFile(undefined);
    setUrl("");
    const format = f.name.split(".").pop()?.toLowerCase();
    if (
      !format ||
      !config.formats.includes(format) ||
      f.type !== "video/" + format ||
      !f.size ||
      f.size > config.max_mb * 1048576
    ) {
      setMessage("راجع صيغة الفيديو وحجمه.");
      return;
    }
    const localUrl = URL.createObjectURL(f),
      probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (probe.duration === Infinity) {
        probe.ondurationchange = () => {
          if (Number.isFinite(probe.duration)) {
            probe.ondurationchange = null;
            probe.onloadedmetadata?.(new Event("loadedmetadata"));
          }
        };
        probe.currentTime = 1e8;
        return;
      }
      if (
        !Number.isFinite(probe.duration) ||
        probe.duration <= 0 ||
        probe.duration > config.max_seconds ||
        !probe.videoWidth
      ) {
        URL.revokeObjectURL(localUrl);
        setMessage("الفيديو غير صالح أو أطول من المدة المحددة.");
        return;
      }
      setFile(f);
      setUrl(localUrl);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(localUrl);
      setMessage("تعذّر قراءة الفيديو. جرّب MP4 بترميز H.264.");
    };
    probe.src = localUrl;
  }
  async function upload(f: File, id: string, format: string) {
    const controller = new AbortController();
    task.current = controller;
    setProgress(0);
    try {
      const error = await uploadIntro(f, teacher, id, format, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      if (error) {
        setMessage(error);
        return;
      }
      setProgress(null);
      setFile(undefined);
      start(() => submitUpload(id));
    } catch {
      if (!controller.signal.aborted) setMessage("تعذر الاتصال بخدمة الرفع. استأنف بنفس الملف.");
    } finally {
      if (task.current === controller) {
        task.current = null;
        setProgress(null);
      }
    }
  }
  async function submitUpload(id: string) {
    const ok = await submitIntro(id).catch(() => false);
    if (ok) {
      setLocal(null);
      setUrl("");
      setFile(undefined);
    }
    setMessage(
      ok
        ? "اكتمل التحقق وأُرسل الفيديو تلقائيًا للمراجعة."
        : "تعذّر تأكيد إرسال الفيديو للمراجعة. راجع حالة الطلب وأعد المحاولة إذا ظل مسودة.",
    );
    router.refresh();
  }
  function act(action: "save" | "submit" | "discard") {
    setMessage("");
    start(async () => {
      try {
        if (action === "save") {
          const format = file?.type.split("/")[1];
          if (draft && uploading && draft.media !== format) {
            setMessage("استأنف بنفس صيغة الملف أو تجاهل المسودة أولًا.");
            return;
          }
          if ((uploading && !format) || (!uploading && !external)) throw Error();
          let prepared = file;
          if (uploading && file && file.size > storageLimit) {
            const controller = new AbortController();
            task.current = controller;
            setProgress(0);
            setCompressing(true);
            try {
              prepared = await compressVideo(file, controller.signal, setProgress);
              if (controller.signal.aborted) return;
              setFile(prepared);
              setUrl(URL.createObjectURL(prepared));
            } catch {
              if (!controller.signal.aborted)
                setMessage(
                  "تعذّر ضغط الفيديو على جهازك. جرّب متصفح Chrome محدثًا أو اختر نسخة لا تتجاوز 50 ميجا.",
                );
              return;
            } finally {
              setCompressing(false);
              setProgress(null);
              task.current = null;
            }
          }
          const id = active || (await beginIntro(uploading ? format! : link.trim(), uploading));
          if (!id) throw Error();
          setLocal(id);
          if (uploading && prepared) void upload(prepared, id, format!);
          else {
            const verified = await submitIntro(id, false, true).catch(() => false);
            setMessage(
              verified
                ? "تم التحقق من الرابط وحفظ المسودة."
                : "تعذّر التحقق من الرابط. تأكد من إتاحته ومدته قبل الإرسال.",
            );
            router.refresh();
          }
        } else if (active) {
          if (!(await submitIntro(active, action === "discard"))) {
            setMessage("تعذّر التحقق من الفيديو. راجع المدة والصيغة وإتاحة الرابط، ثم أعد المحاولة.");
            return;
          }
          choose(config.uploads ? "upload" : "external");
          setLocal(null);
          setFile(undefined);
          setUrl("");
          setLink("");
          setMessage(action === "submit" ? "أُرسل الفيديو للمراجعة." : "تم تجاهل المسودة.");
          router.refresh();
        }
      } catch {
        setProgress(null);
        setMessage("تعذر تنفيذ الطلب. راجع إعدادات الفيديو وحاول مجددًا.");
      }
    });
  }
  const draftLink = draft && embed(draft.source, draft.media);
  return (
    <section id="intro-video" className="soft-card grid min-w-0 gap-4 p-5">
      <h2 className="text-lg font-bold">الفيديو التعريفي</h2>
      {rows.map((v) => (
        <details
          key={v.id}
          open={["published", "submitted", "under_review", "draft"].includes(v.state)}
          className="min-w-0 rounded-xl border p-3"
        >
          <summary className="cursor-pointer font-bold">
            {states[v.state]} · {sourceName(v)}
          </summary>
          <p className="my-2 text-sm">
            التقديم {date(v.submitted)} · {v.duration ? v.duration + " ثانية" : "المدة بانتظار التحقق"}{" "}
            {v.bytes ? " · " + (v.bytes / 1048576).toFixed(1) + " MB" : ""}
          </p>
          {v.reason && <p className="break-words">ملاحظة الإدارة · {v.reason}</p>}
          {v.verified && (v.state !== "draft" || v.source === "upload") && (
            <div className="max-w-md">
              <IntroPlayer id={v.id} />
            </div>
          )}
        </details>
      ))}
      {waiting ? (
        <p>طلبك قيد المراجعة. يظل الفيديو المعتمد منشورًا لحين اعتماد البديل.</p>
      ) : !config.enabled ? (
        <p>الفيديو التعريفي متوقف مؤقتًا.</p>
      ) : (
        <fieldset disabled={busy || progress !== null} className="grid min-w-0 gap-3">
          <legend className="mb-2 font-bold">{rows.length ? "تحديث الفيديو" : "إضافة فيديو"}</legend>
          <p>
            المدة القصوى {config.max_seconds} ثانية{" "}
            {config.uploads ? " · " + config.max_mb + " MB · " + config.formats.join(" / ") : ""}
          </p>
          {!active && (
            <div className="flex flex-wrap gap-3">
              {config.uploads && (
                <label>
                  <input type="radio" checked={uploading} onChange={() => choose("upload")} /> رفع فيديو من الجهاز
                </label>
              )}
              {config.external && (
                <label>
                  <input type="radio" checked={!uploading} onChange={() => choose("external")} /> إضافة رابط فيديو
                  خارجي
                </label>
              )}
            </div>
          )}
          {(draft ? draft.source === "upload" : uploading) && config.uploads && !draft?.verified ? (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy && progress === null) pick(e.dataTransfer.files[0]);
              }}
              className="grid gap-2 rounded-xl border border-dashed p-4"
            >
              اختر الفيديو أو اسحبه هنا · يفضّل MP4
              <input
                className="min-w-0 max-w-full"
                type="file"
                accept={config.formats.map((f) => "video/" + f).join(",")}
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </label>
          ) : (
            !active &&
            config.external && (
              <label>
                رابط الفيديو · {config.providers.join(" / ")}
                <input
                  className="field"
                  type="url"
                  dir="ltr"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                />
              </label>
            )
          )}
          {!uploading && link && !external && <p role="alert">أدخل رابطًا مباشرًا من مزوّد مسموح.</p>}
          {draftLink || (!uploading && external) ? (
            <div className="max-w-lg">
              <bdi>
                {draft?.source ?? source?.source} · {draft?.media ?? source?.media}
              </bdi>
              <IntroPlayer key={draftLink || external!} preview={{ url: draftLink || external!, upload: false }} />
            </div>
          ) : (
            url && (
              <video
                controls
                aria-label="معاينة الفيديو"
                className="aspect-video w-full max-w-lg bg-black"
                src={url}
              />
            )
          )}
          {uploading && <p>بعد اكتمال الرفع والتحقق، يُرسل الفيديو تلقائيًا للإدارة للمراجعة قبل النشر.</p>}
          {uploading && file && file.size > storageLimit && (
            <p>
              حجم الفيديو {(file.size / 1048576).toFixed(1)} ميجا. هنضغطه على جهازك قبل الرفع لحد 50 ميجا، والملف
              الأصلي هيفضل زي ما هو.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {((uploading && file) || (!active && !uploading && external)) && (
              <button type="button" className="ts-action" onClick={() => act("save")}>
                {uploading && file && file.size > storageLimit
                  ? "ضغط ورفع الفيديو"
                  : uploading
                    ? active
                      ? "استئناف الرفع"
                      : "رفع الفيديو"
                    : "حفظ المسودة"}
              </button>
            )}
            {active && (
              <>
                {uploading ? (
                  !file && (
                    <button type="button" className="ts-action" onClick={() => start(() => submitUpload(active))}>
                      إعادة التحقق والإرسال
                    </button>
                  )
                ) : (
                  <button type="button" className="ts-action" onClick={() => act("submit")}>
                    إرسال للمراجعة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("تجاهل هذه المسودة؟")) act("discard");
                  }}
                >
                  تجاهل المسودة
                </button>
              </>
            )}
          </div>
        </fieldset>
      )}
      {progress !== null && (
        <div className="flex items-center gap-2">
          {compressing && <span>جارٍ ضغط الفيديو</span>}
          <progress aria-label={compressing ? "تقدم الضغط" : "تقدم الرفع"} max="100" value={progress} />
          {progress}%{" "}
          <button
            type="button"
            onClick={async () => {
              task.current?.abort();
              task.current = null;
              setProgress(null);
              setMessage(compressing ? "تم إلغاء الضغط." : "توقف الرفع. يمكنك استئنافه بنفس الملف.");
            }}
          >
            {compressing ? "إلغاء الضغط" : "إلغاء الرفع"}
          </button>
        </div>
      )}
      <p
        role="status"
        className={
          !busy && /^(تعذ|رُفض|حجم|انتهت|صيغة|محاولات|يوجد)/.test(message) ? "text-red-800 bg-red-50" : undefined
        }
      >
        {compressing ? "" : busy ? "جارٍ التحقق…" : message}
      </p>
    </section>
  );
}
