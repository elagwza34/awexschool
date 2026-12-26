// The project's per-object ceiling is lower than the teacher's allowed input size.
export const storageLimit = 50 * 1024 * 1024;

export async function compressVideo(file: File, signal: AbortSignal, progress: (value: number) => void) {
  const { Input, BlobSource, MP4, WEBM, Conversion, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat } =
    await import("mediabunny");
  signal.throwIfAborted();
  const input = new Input({ source: new BlobSource(file), formats: [MP4, WEBM] });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw Error("missing video");
    const duration = await input.computeDuration();
    const width = await video.getDisplayWidth(),
      height = await video.getDisplayHeight();
    const scale = Math.min(1, 1280 / Math.max(width, height));
    const mp4 = file.type === "video/mp4";
    const target = new BufferTarget();
    const output = new Output({ target, format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat() });
    // Leave headroom for the original audio, container and variable video bitrate.
    const bitrate = Math.min(4000000, Math.floor((storageLimit * 8 * 0.8) / duration) - 256000);
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: {
        width: Math.max(2, Math.round((width * scale) / 2) * 2),
        height: Math.max(2, Math.round((height * scale) / 2) * 2),
        fit: "contain",
        codec: mp4 ? "avc" : "vp8",
        bitrate,
        forceTranscode: true,
      },
    });
    if (!conversion.isValid || conversion.discardedTracks.length) throw Error("unsupported tracks");
    conversion.onProgress = (value) => {
      if (!signal.aborted) progress(Math.round(value * 100));
    };
    signal.throwIfAborted();
    const cancel = () => {
      void conversion.cancel().catch(() => {});
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await conversion.execute();
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    signal.throwIfAborted();
    if (!target.buffer?.byteLength || target.buffer.byteLength > storageLimit) throw Error("size");
    return new File([target.buffer], file.name, { type: file.type });
  } finally {
    input.dispose();
  }
}
