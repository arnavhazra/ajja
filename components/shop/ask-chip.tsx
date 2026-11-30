"use client";

import { useEffect, useState } from "react";

export function AskChip() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const inquire = document.getElementById("inquire");
    const footer = document.querySelector("footer");
    const watched = [inquire, footer].filter((item): item is HTMLElement => item instanceof HTMLElement);
    if (!watched.length) return;
    const visible = new Map<Element, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
        setHidden(Array.from(visible.values()).some(Boolean));
      },
      { rootMargin: "-8% 0px 0px 0px" },
    );
    for (const item of watched) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  return (
    <a className="ask-chip no-print" href="#inquire" style={hidden ? { opacity: 0, pointerEvents: "none" } : undefined}>
      ask →
    </a>
  );
}
