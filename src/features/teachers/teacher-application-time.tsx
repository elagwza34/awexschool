const cairoTime = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  dateStyle: "long",
  timeStyle: "short",
  hour12: true,
});

export function TeacherApplicationTime({ createdAt }: { createdAt: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      وقت التقديم بتوقيت القاهرة{" "}
      <time dateTime={createdAt}>{cairoTime.format(new Date(createdAt))}</time>
    </p>
  );
}
