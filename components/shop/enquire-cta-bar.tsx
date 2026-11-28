"use client";

import { useEffect, useState } from "react";

/**
 * Mobile-only enquiry shortcut pinned to the bottom of piece pages.
 * Hides while the enquiry form or the footer is on screen so the bar never
 * covers the fields, the send button, or the footer links, and returns
 * when the visitor scrolls back into the piece.
 */
export function EnquireCtaBar() {
  const [formInView, setFormInView] = useState(false);
  const [footerInView, setFooterInView] = useState(false);

  useEffect(() => {
    const options = { rootMargin: "0px 0px -10% 0px", threshold: 0 };
    const form = document.getElementById("enquire");
    const footer = document.querySelector("footer");
    const observers: IntersectionObserver[] = [];
    if (form) {
      const observer = new IntersectionObserver(([entry]) => setFormInView(entry.isIntersecting), options);
      observer.observe(form);
      observers.push(observer);
    }
    if (footer) {
      const observer = new IntersectionObserver(([entry]) => setFooterInView(entry.isIntersecting), options);
      observer.observe(footer);
      observers.push(observer);
    }
    return () => observers.forEach((observer) => observer.disconnect());
  }, []);

  if (formInView || footerInView) return null;

  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-line bg-wall/95 p-3 backdrop-blur md:hidden">
      <a className="btn btn-primary flex-1 text-center" href="#enquire">
        Ask about piece
      </a>
    </div>
  );
}
