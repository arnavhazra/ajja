"use client";

import { type MouseEvent, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useFolio } from "./collectors-folio";

type Props = {
  id: string;
  slug: string;
  title: string;
  priceMinor: number | null;
  imageUrl?: string;
  kind?: string;
  dimensions?: string;
  variant?: "inline" | "button";
};

/** The [save] toggle under a piece card — the only client leaf on the card. */
export function PieceSaveButton({ id, slug, title, priceMinor, imageUrl, kind, dimensions, variant = "inline" }: Props) {
  const { hasItem, toggleItem } = useFolio();
  const [notice, setNotice] = useState(false);
  const inFolio = hasItem(id);

  const handleClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleItem({ id, slug, title, priceMinor, imageUrl, kind, dimensions });
    if (!inFolio) setNotice(true);
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(false), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <>
    <button
      type="button"
      onClick={handleClick}
      className={cn(variant === "button" ? "btn btn-secondary" : "cap-act", inFolio && "saved")}
      aria-label={inFolio ? `Remove ${title} from saved` : `Save ${title}`}
    >
      {inFolio ? "saved ✓" : "save"}
    </button>
    {notice ? (
      <span role="status" className="fixed bottom-20 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 border border-line bg-wall px-4 py-3 text-sm font-semibold text-tar shadow-xl">
        Saved. Open “saved” above when you are ready.
      </span>
    ) : null}
    </>
  );
}
