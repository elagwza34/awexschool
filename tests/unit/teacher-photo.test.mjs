import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {teacherThumbnail} from "../../src/features/teachers/thumbnail.ts";

test("public portrait is decoded, cropped, stripped and encoded as WebP", async()=>{
  const data=await sharp({create:{width:640,height:351,channels:3,background:"blue"}}).withMetadata().png().toBuffer();
  const output=await teacherThumbnail(new File([data],"photo.png",{type:"image/png"}));
  const meta=await sharp(Buffer.from(output,"base64")).metadata();
  assert.deepEqual([meta.format,meta.width,meta.height,meta.exif],["webp",320,320,undefined]);
  assert.equal(await teacherThumbnail(new File([data],"photo.jpg",{type:"image/jpeg"})),null);
});
test("reject active content, oversized files and corrupt images",async()=>{
  for(const data of ["<svg/>",Buffer.alloc(750001),Buffer.from("ffd8ff","hex")])
    assert.equal(await teacherThumbnail(new File([data],"a.jpeg",{type:"image/jpeg"})),null);
});
