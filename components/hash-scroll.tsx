"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Streamed public pages can finish rendering after the browser's one-shot
 * hash scroll has already run. Retry briefly, then leave the target focused
 * so keyboard users land in the same place pointer users see.
 */
export function HashScroll() {
  const pathname = usePathname();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false;

    const scrollToHash = () => {
      if (cancelled) return false;
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return true;
      const target = document.getElementById(id);
      if (!target) return false;
      target.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      return true;
    };

    const timers = [0, 120, 350, 800, 1400].map((delay) => window.setTimeout(scrollToHash, delay));
    const onHashChange = () => scrollToHash();
    window.addEventListener("hashchange", onHashChange);
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [pathname]);

  return null;
}
