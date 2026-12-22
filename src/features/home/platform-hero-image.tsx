const widths = [640, 1024, 1536];

export function PlatformHeroImage({ priority = false }: { priority?: boolean }) {
  // Static WebP variants keep responsive selection independent of the image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/school-home/img/awex-hero-1024.webp"
    srcSet={widths.map((width) => `/school-home/img/awex-hero-${width}.webp ${width}w`).join(", ")}
    sizes="(max-width: 767px) 100vw, max(56vw, 50rem)"
    alt="" width={1536} height={1024} className="absolute inset-0 size-full"
    loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "low"} decoding="async" />;
}
