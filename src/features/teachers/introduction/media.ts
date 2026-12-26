import { Input, MP4, WEBM, UrlSource, type Source } from "mediabunny";
export async function inspectMedia(source: Source, format: string, mb: number, seconds: number) {
  const input = new Input({ source, formats: [MP4, WEBM] });
  const timer = setTimeout(() => input.dispose(), 25000);
  try {
    const bytes = await source.getSize();
    if (!bytes || bytes > mb * 1048576 || (await input.getFormat()) !== (format === "mp4" ? MP4 : WEBM))
      throw Error("format");
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.getDisplayWidth()) || !(await video.getDisplayHeight())) throw Error("video");
    const codec = await video.getCodec();
    if (!codec || !(format === "mp4" ? ["avc", "av1"] : ["vp8", "vp9", "av1"]).includes(codec))
      throw Error("codec");
    const duration = Math.ceil(await input.computeDuration());
    if (!Number.isSafeInteger(duration) || duration < 1 || duration > seconds) throw Error("duration");
    return { bytes, duration };
  } finally {
    clearTimeout(timer);
    input.dispose();
  }
}
export function storageMedia(url: string) {
  return new UrlSource(url, {
    requestInit: { redirect: "error", cache: "no-store" },
    getRetryDelay: () => null,
    maxCacheSize: 8388608,
  });
}
