"use client";

import type { ReactNode } from "react";

export function FillSuggestion({ target, value, children }: { target: string; value: string; children: ReactNode }) {
  return (
    <button
      className="btn btn-quiet min-h-11 px-3 text-sm"
      type="button"
      onClick={(event) => {
        const form = event.currentTarget.closest("form");
        const field = form?.elements.namedItem(target);
        if (!(field instanceof HTMLInputElement) && !(field instanceof HTMLTextAreaElement)) return;
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.focus();
      }}
    >
      {children}
    </button>
  );
}
