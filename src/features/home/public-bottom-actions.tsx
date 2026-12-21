"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/class-names";
import "./public-bottom-actions.css";

export function PublicBottomActions({ dashboardHref }: { dashboardHref?: string }) {
  const path = usePathname();
  const [visiblePath, setVisiblePath] = useState<string | null>(null);
  const visible = visiblePath === path;

  useEffect(() => {
    const hero = document.getElementById(path === "/" ? "home-top" : "public-hero");
    const update = () => {
      const pastHero = hero ? hero.getBoundingClientRect().bottom <= 0 : window.scrollY >= window.innerHeight;
      setVisiblePath(pastHero ? path : null);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [path]);

  return <>
    <div aria-hidden="true" className={cn("public-bottom-actions-space", !visible && "hidden")} />
    <nav aria-label="روابط التسجيل والمراحل التعليمية" inert={!visible} aria-hidden={!visible}
      className={cn("public-bottom-actions", !visible && "public-bottom-actions-hidden")}>
      <div className="container-shell grid max-w-xl grid-cols-2 gap-2">
        <Button asChild className="min-h-11"><Link href={dashboardHref ?? "/register"}>{dashboardHref ? "لوحة التحكم" : "انضم الآن"}</Link></Button>
        <Button asChild className="min-h-11" variant="outline"><Link href="/stages">المراحل التعليمية</Link></Button>
      </div>
    </nav>
  </>;
}
