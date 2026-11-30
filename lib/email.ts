import "server-only";

import { getSettings } from "./public-data";

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendOwnerEmail(subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { sent: false as const, reason: "not_configured" };
  let to = process.env.OWNER_EMAIL;
  if (!to) {
    const settings = await getSettings();
    to = settings.email;
  }
  if (!to) return { sent: false as const, reason: "missing_recipient" };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!response.ok) return { sent: false as const, reason: `provider_${response.status}` };
  return { sent: true as const };
}
