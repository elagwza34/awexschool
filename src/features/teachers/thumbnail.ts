import sharp from "sharp";

export async function teacherThumbnail(file: File) {
  if (!file.size || file.size > 750_000) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = file.type;
  if (!(type === "image/jpeg" && bytes.subarray(0,3).toString("hex")==="ffd8ff")
    && !(type === "image/png" && bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a")
    && !(type === "image/webp" && bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP")) return null;
  try {
    const image = sharp(bytes,{limitInputPixels: 12_000_000,failOn:"warning"});
    const meta = await image.metadata();
    if ((meta.pages ?? 1) !== 1 || type !== "image/"+meta.format) return null;
    const output = await image.rotate().resize(320,320,{fit:"cover"}).webp({quality:82}).toBuffer();
    return output.length <= 131072 ? output.toString("base64") : null;
  } catch { return null; }
}
