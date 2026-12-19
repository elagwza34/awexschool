import { chromium, expect } from "@playwright/test";
import { sessionTest as test, prepareLegacyPage, openAttachmentThread, checkedFilePermission } from "./portal-fixtures";

test("group attachment is shared with members and visible to staff in read-only mode", async ({ page }) => {
  await page.goto("/workspace/teacher/group-chat?group=group-math-prep-1");
  const fileInput = page.getByLabel("إرفاق ملف أو صورة أو صوت");
  await expect(fileInput).toBeEnabled();
  await fileInput.setInputFiles({
    name: "practice.txt", mimeType: "text/plain", buffer: Buffer.from("Practice"),
  });
  await page.getByRole("button", { name: "إرسال في المعاينة" }).click();
  await expect(page.getByRole("log").getByRole("link", { name: "practice.txt" })).toBeVisible();
  await page.getByLabel("تبديل اللوحة").selectOption("support");
  await page.getByRole("link", { name: "مراقبة شات المجموعات" }).click();
  await page.locator('a[href$="group=group-math-prep-1"]').click();
  await expect(page.getByRole("log").getByRole("link", { name: "practice.txt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "إرسال في المعاينة" })).toHaveCount(0);
});

// The unrelated-group direct-link case runs with an isolated student in teacher-guest-preview.spec.ts.

test("direct administration chat accepts an attachment without a text message", async ({ page }) => {
  await openAttachmentThread(page);
  await expect(page.getByRole("heading", { name: "الإدارة", exact: true })).toBeVisible();
  const fileInput = page.locator('input[type=file][name=file]');
  await expect(fileInput).toBeEnabled();
  const send = page.getByRole("button", {name: "إرسال", exact: true});
  await expect(send).toBeDisabled();
  const files = [
    {name:"note.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.7\\n%Synthetic attachment\\n%%EOF")},
    {name:"note.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cS3sAAAAASUVORK5CYII=", "base64")},
  ];
  for (const [index, file] of files.entries()) {
    await fileInput.setInputFiles(file);
    await expect(page.getByLabel("رسالتك", {exact:true})).toHaveValue("");
    const request = page.waitForResponse(r => r.url().includes("/api/portal-file?thread="));
    await send.click();
    const response = await request;
    expect(checkedFilePermission(), "server checked the conversation permission").toBe(true);
    expect(response.status()).toBe(204);
    const links = page.getByRole("link", {name:"فتح المرفق", exact:true});
    await expect(links).toHaveCount(index + 1);
    const link = links.last();
    await expect(link).toBeVisible();
    const url = new URL((await link.getAttribute("href"))!, page.url()).href;
    expect(new URL(url).pathname).toBe("/api/portal-file");
    const download = await page.request.get(url);
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toBe(file.mimeType);
    expect(await download.body()).toEqual(file.buffer);
    if (file.mimeType === "image/png") {
      expect(await page.evaluate(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image.naturalWidth;
      }, url)).toBe(1);
    }
    await expect(send).toBeDisabled();
  }
});

test("a voice recording can be made and played from group chat", async ({ baseURL }) => {
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  try {
    const page = await browser.newPage({ baseURL });
    if (baseURL === "http://127.0.0.1:3101") await prepareLegacyPage(page, baseURL);
    await page.goto("/workspace/student/group-chat?group=group-math-prep-1");
    await page.getByRole("button", { name: "تسجيل صوتي", exact: true }).click();
    await expect(page.getByRole("button", { name: "إيقاف التسجيل" })).toBeVisible();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "إيقاف التسجيل" }).click();
    await expect(page.getByRole("button", { name: "إزالة المرفق" })).toBeVisible();
    await page.getByRole("button", { name: "إرسال في المعاينة" }).click();
    const audio = page.getByRole("log").locator("audio");
    await expect(audio).toBeVisible();
    await audio.evaluate((node: HTMLAudioElement) => node.play());
    await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime)).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});
