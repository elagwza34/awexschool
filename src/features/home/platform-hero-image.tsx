const widths = [640, 1024, 1440, 1942];

export function PlatformHeroImage({ priority = false }: { priority?: boolean }) {
  // Static WebP variants keep responsive selection independent of the image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/hero-bg-1024.webp"
    srcSet={widths.map((width) => `/hero-bg-${width}.webp ${width}w`).join(", ")}
    sizes="(max-width: 767px) max(100vw, 34rem), max(56vw, min(185svh, 132rem))"
    alt="" width={1942} height={809} className="absolute inset-0 size-full"
    loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "low"} decoding="async" />;
}
