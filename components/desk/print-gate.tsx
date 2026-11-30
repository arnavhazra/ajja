"use client";

import { useState } from "react";
import { PrintButton } from "./print-button";

export function PrintGate({ incompleteCount }: { incompleteCount: number }) {
  const [accepted, setAccepted] = useState(false);
  if (!incompleteCount) return <PrintButton />;
  return (
    <div className="grid max-w-2xl gap-3 rounded border border-warn bg-surface-low p-4">
      <p className="font-semibold text-sold">
        {incompleteCount} {incompleteCount === 1 ? "piece is" : "pieces are"} missing a real name. The sticker sheet will say “Name not written yet” for those pieces.
      </p>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
        I understand, print anyway
      </label>
      <span className={accepted ? "" : "pointer-events-none opacity-45"} aria-hidden={!accepted}>
        <PrintButton />
      </span>
    </div>
  );
}
