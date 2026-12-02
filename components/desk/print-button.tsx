"use client";

export function PrintButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <button type="button" className={`btn btn-primary no-print${disabled ? " cursor-not-allowed opacity-45" : ""}`} onClick={() => window.print()} disabled={disabled}>
      Print
    </button>
  );
}
