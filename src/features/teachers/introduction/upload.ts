import { createClient, readPublicSupabaseEnvironment } from "@/lib/supabase/browser";
import { submitIntro } from "./actions";

function failure(status: number, body = "") {
  if (status === 413 || /too large|exceeded.*size|EntityTooLarge/i.test(body))
    return "حجم الفيديو أكبر من حد التخزين. اضغط الفيديو واختر النسخة الأصغر.";
  if (status === 401 || /jwt.*expired/i.test(body)) return "انتهت جلسة الدخول. سجّل الدخول مجددًا واستأنف الرفع.";
  if (status === 403 || /row.level security/i.test(body))
    return "رُفض إذن الرفع. حدّث الصفحة وتأكد من صلاحية المسودة.";
  if (status === 409 || /already exists|duplicate/i.test(body))
    return "يوجد ملف لهذه المسودة. أعد التحقق منه قبل الإرسال.";
  if (status === 415 || /mime.?type/i.test(body)) return "صيغة الملف غير مدعومة. جرّب ملف MP4.";
  if (status === 429) return "محاولات كثيرة. انتظر قليلًا ثم استأنف الرفع.";
  return "تعذّر رفع الفيديو" + (status ? " (" + status + ")" : " بسبب الاتصال") + ". استأنف الرفع بنفس الملف.";
}

export async function uploadIntro(
  file: File,
  teacher: string,
  id: string,
  format: string,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const { Upload } = await import("tus-js-client");
  const client = createClient(),
    endpoint = readPublicSupabaseEnvironment();
  if (!endpoint) throw Error();
  const origin = new URL(endpoint.url).origin;
  const direct = origin.replace(/^(https:\/\/[a-z0-9]+)\.supabase\.co$/, "$1.storage.supabase.co");
  const path = "/storage/v1/upload/resumable";
  const objectName = teacher + "/" + id + "." + format;
  const verify = () => submitIntro(id, false, true).catch(() => false);
  const sessionToken = async () => {
    const { data } = await client.auth.getSession();
    signal.throwIfAborted();
    if (data.session?.user.id !== teacher) return null;
    return "Bearer " + data.session.access_token;
  };
  let expired = false;
  const transfer = new Upload(file, {
    endpoint: direct + path,
    chunkSize: 6 * 1024 * 1024,
    uploadDataDuringCreation: false,
    removeFingerprintOnSuccess: true,
    retryDelays: [0, 1500, 4000],
    fingerprint: async () => ["intro-resume-v2", teacher, id, file.name, file.size, file.lastModified].join("-"),
    onBeforeRequest: async (req) => {
      const url = new URL(req.getURL());
      if (
        ![origin, direct].includes(url.origin) ||
        !(url.pathname === path || url.pathname.startsWith(path + "/"))
      )
        throw Error();
      const token = await sessionToken();
      if (!token) {
        expired = true;
        throw Error();
      }
      req.setHeader("authorization", token);
      req.setHeader("apikey", endpoint.key);
      req.setHeader("x-upsert", "false");
    },
    metadata: { bucketName: "teacher-intros", objectName, contentType: "video/" + format, cacheControl: "0" },
    onProgress: (done, total) => {
      if (!signal.aborted) progress(Math.round((done / total) * 100));
    },
  });
  const previous = await transfer.findPreviousUploads().catch(() => []);
  const resume = previous.find((p) => p.uploadUrl?.startsWith(direct + path + "/"));
  if (resume) transfer.resumeFromPreviousUpload(resume);
  signal.throwIfAborted();
  let stop: () => void = () => {};
  const result = await new Promise<{ status: number; body?: string }>((resolve) => {
    stop = () => {
      void transfer.abort();
      resolve({ status: 0 });
    };
    signal.addEventListener("abort", stop, { once: true });
    transfer.options.onSuccess = () => resolve({ status: 200 });
    transfer.options.onError = (e) => {
      const response = "originalResponse" in e ? e.originalResponse : null;
      resolve({ status: response?.getStatus() ?? 0, body: response?.getBody() });
    };
    transfer.start();
  }).finally(() => signal.removeEventListener("abort", stop));
  signal.throwIfAborted();
  if (expired) return failure(401);
  if (result.status === 200) return null;
  // A lost final PATCH response can leave a complete, immutable object.
  if (await verify()) return null;
  signal.throwIfAborted();
  if ([401, 403, 413, 415, 429].includes(result.status)) return failure(result.status, result.body);
  const token = await sessionToken();
  if (!token) return failure(401);
  progress(0);
  const response = await fetch(origin + "/storage/v1/object/teacher-intros/" + objectName, {
    method: "POST",
    signal,
    body: file,
    redirect: "error",
    headers: {
      authorization: token,
      apikey: endpoint.key,
      "x-upsert": "false",
      "Content-Type": file.type,
      "Cache-Control": "max-age=0",
    },
  }).catch(() => null);
  signal.throwIfAborted();
  if (response?.ok || (await verify())) return null;
  return failure(response?.status ?? 0, await response?.text().catch(() => ""));
}
