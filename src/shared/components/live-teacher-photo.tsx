import Image from "next/image";

export function LiveTeacherPhoto({ name, path, square = false }: { name: string; path: string | null; square?: boolean }) {
  const shape = square ? "aspect-square w-full rounded-xl" : "size-20 shrink-0 rounded-full";
  if (!path || !/^\/teachers\/[a-z0-9-]+\.webp$/.test(path)) {
    return <span aria-hidden="true" className={`${shape} grid place-items-center bg-accent font-bold text-primary ${square ? "text-5xl" : "text-xl"}`}>
      {name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join(" ")}
    </span>;
  }
  const uploaded = /^\/teachers\/u-([a-f0-9-]{36})\.webp$/.exec(path);
  const size = square ? 640 : 80;
  return <Image unoptimized={!!uploaded} src={uploaded ? "/api/teacher-photo/"+uploaded[1] : path}
    alt="" width={size} height={size} className={`${shape} border object-cover`} />;
}
