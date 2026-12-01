"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function ConfirmSubmit({
  children,
  confirmLabel = "Yes, do it",
  message,
  className,
  danger = false,
  onConfirm,
  formAction,
  disabled = false,
}: {
  children: React.ReactNode;
  confirmLabel?: string;
  message: string;
  className?: string;
  danger?: boolean;
  onConfirm?: () => void;
  formAction?: React.ButtonHTMLAttributes<HTMLButtonElement>["formAction"];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    yesRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button className={className} type="button" disabled={disabled} onClick={() => setOpen(true)}>
        {children}
      </button>
      {!onConfirm ? <button ref={submitRef} className="hidden" type="submit" formAction={formAction} tabIndex={-1} aria-hidden="true" /> : null}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 grid place-items-center bg-tar/45 p-4" role="presentation" onClick={() => setOpen(false)}>
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Are you sure?"
                className="grid w-full max-w-md gap-4 border border-line bg-wall p-5 text-left shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                <span className="display text-2xl text-tar">Are you sure?</span>
                <span className="leading-relaxed text-tar-soft">{message}</span>
                <span className="flex flex-wrap gap-2 pt-1">
                  <button
                    ref={yesRef}
                    className={danger ? "btn bg-sold text-wall" : "btn btn-primary"}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (onConfirm) onConfirm();
                      else submitRef.current?.click();
                    }}
                  >
                    {confirmLabel}
                  </button>
                  <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>
                    Cancel
                  </button>
                </span>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
