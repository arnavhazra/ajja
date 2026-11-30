import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { DeskRowsSkeleton } from "@/components/desk/skeleton";
import { Flash, one } from "@/components/desk/flash";
import { markEnquiries, saveMessageDigest, saveRetention, setEnquiryStatus } from "@/lib/desk-actions/site";
import { loadMessageCounts, loadMessages, requireDesk } from "@/lib/desk-data";
import { deskPath } from "@/lib/desk-path";
import { getSettings } from "@/lib/public-data";
import { digits, whatsAppHref } from "@/lib/whatsapp";

export default function MessagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<DeskRowsSkeleton />}>
      <Messages searchParams={searchParams} />
    </Suspense>
  );
}

function withoutReferencedPieceLinks(message: string, slugs: string[]) {
  let body = message;
  for (const slug of slugs) {
    const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    body = body.replace(new RegExp(`[ \\t]*[—-]?[ \\t]*(?:https?:\\/\\/[^\\s/]+)?\\/p\\/${escaped}(?![a-z0-9-])`, "gi"), "");
  }
  return body.replace(/\n{3,}/g, "\n\n").trim();
}

async function Messages({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireDesk();
  const params = await searchParams;
  const requestedStatus = one(params.status);
  const status = requestedStatus || "new";
  const listStatus = status === "all" ? "" : status;
  const q = one(params.q);
  const [rows, counts, settings] = await Promise.all([loadMessages(listStatus, q), loadMessageCounts(), getSettings()]);
  const tabs = [
    ["new", "Needs reply", counts.new],
    ["replied", "Answered", counts.replied],
    ["closed", "Archived", counts.closed],
    ["spam", "Spam", counts.spam],
    ["all", "All", counts.all],
  ] as const;
  return (
    <main className="desk-page">
      <Flash note={one(params.note)} undo="" back="/messages" />
      <div className="desk-lead">
        <h1 className="text-4xl">Messages</h1>
        <p className="desk-note">Start with messages that need a reply. Old messages are deleted after the number of days you set.</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Message status">
        {tabs.map(([key, label, count]) => (
          <a key={key} className="desk-message-tab" aria-current={status === key ? "page" : undefined} href={`?status=${key}`}>
            {label} <span className="nums ml-2">{count}</span>
          </a>
        ))}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2" method="get">
          <label className="grid gap-1">
            <span className="field-label">Search</span>
            <input className="field" name="q" defaultValue={q} placeholder="Name, message, or contact" />
          </label>
          <input type="hidden" name="status" value={status} />
          <button className="btn btn-primary self-end" type="submit">
            Search
          </button>
        </form>
        <a className="btn btn-secondary" href="/api/desk/messages">
          Export as CSV
        </a>
      </div>
      <form id="bulk-mark" action={markEnquiries} className="flex flex-wrap items-center gap-2">
        <label className="grid gap-1">
          <span className="field-label">Mark ticked messages</span>
          <select className="field min-h-12" name="status" defaultValue="replied">
            <option value="replied">Answered</option>
            <option value="closed">Archived</option>
            <option value="spam">Spam</option>
            <option value="new">Needs reply</option>
          </select>
        </label>
        <button className="btn btn-secondary self-end" type="submit">
          Apply
        </button>
      </form>
      <div className="desk-stack">
        {rows.length === 0 ? <p>No messages in this list.</p> : null}
        {rows.map((row) => {
          const phone = digits(row.contact);
          const href = phone.length >= 10 ? whatsAppHref(phone, `Hello ${row.name}, this is ${settings.businessName}.`) : "";
          const email = row.contact.includes("@") ? row.contact.trim() : "";
          const body = withoutReferencedPieceLinks(row.message, row.referencedPieces.map((piece) => piece.slug));
          return (
            <article key={row.id} className="grid gap-3 border-b border-line pb-5">
              <h2 className="flex items-center gap-2 text-2xl">
                <label className="-ml-2 flex size-11 cursor-pointer items-center justify-center">
                  <input type="checkbox" name="id" value={row.id} form="bulk-mark" aria-label={`Tick ${row.name}`} />
                </label>
                {row.name}
                {row.stale ? (
                  <span className="desk-pill ml-2" data-tone="warn">waiting 3+ days</span>
                ) : null}
              </h2>
              <p>{row.contact}</p>
              {row.referencedPieces.length ? (
                <div className="grid gap-2" aria-label="Pieces asked about">
                  {row.referencedPieces.map((piece) => (
                    <Link key={piece.id} className="desk-piece-ref" href={piece.isPublic ? `/p/${piece.slug}` : `${deskPath}/pieces/${piece.id}`} target={piece.isPublic ? "_blank" : undefined}>
                      {piece.image ? <Image src={piece.image.url} alt="" width={72} height={72} /> : <span className="grid size-18 place-items-center bg-wall-sink">No photo</span>}
                      <span>
                        <span className="block font-semibold">{piece.title.trim() || "Piece not named yet"}</span>
                        <span className="text-tar-soft">{piece.isPublic ? "Open the artwork ↗" : "Open in the desk →"}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}
              {body ? <p className="desk-message-body">{body}</p> : null}
              {row.giftNote ? <p>Gift note: {row.giftNote}</p> : null}
              {row.quantity ? <p>Quantity: {row.quantity}</p> : null}
              {row.bulk ? <p>Asked about a bulk price.</p> : null}
              <p><span className="desk-pill text-xs">{row.status === "new" ? "Needs reply" : row.status === "replied" ? "Answered" : row.status === "spam" ? "Spam" : "Archived"}</span></p>
              <div className="flex flex-wrap gap-2">
                {href ? (
                  <a className="btn btn-primary" href={href}>
                    Reply on WhatsApp
                  </a>
                ) : null}
                {email ? (
                  <a className="btn btn-primary" href={`mailto:${email}?subject=${encodeURIComponent(`Re: your message to ${settings.businessName}`)}`}>
                    Reply by email
                  </a>
                ) : null}
                {row.status !== "replied" ? (
                  <form action={setEnquiryStatus}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="replied" />
                    <button className="btn btn-secondary" type="submit">
                      Mark answered
                    </button>
                  </form>
                ) : null}
                {row.status !== "closed" ? (
                  <form action={setEnquiryStatus}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="closed" />
                    <button className="btn btn-quiet" type="submit">
                      Archive
                    </button>
                  </form>
                ) : null}
                {row.status !== "spam" ? (
                  <form action={setEnquiryStatus}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="spam" />
                    <button className="btn btn-quiet text-sold" type="submit">
                      Mark spam
                    </button>
                  </form>
                ) : null}
                {row.status !== "new" ? (
                  <form action={setEnquiryStatus}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="new" />
                    <button className="btn btn-quiet" type="submit">
                      Mark needs reply
                    </button>
                  </form>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      <details className="hairline-box grid max-w-xl gap-2 p-4">
        <summary className="inline-flex min-h-12 cursor-pointer items-center justify-between gap-4 font-semibold">
          <span>Message reminder</span>
          <span className="text-tar-soft">{settings.messageDigest ? "On — once a day" : "Off"}</span>
        </summary>
        <form action={saveMessageDigest} className="grid gap-2">
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" name="enabled" defaultChecked={settings.messageDigest} />
            Email me once a day if messages are waiting
          </label>
          <button className="btn btn-secondary w-fit" type="submit">
            Save reminder
          </button>
        </form>
      </details>
      <details className="hairline-box grid max-w-xl gap-2 p-4">
        <summary className="inline-flex min-h-12 cursor-pointer items-center justify-between gap-4 font-semibold">
          <span>Message cleanup setting</span>
          <span className="text-tar-soft">Auto-delete after {settings.enquiryRetentionDays} days</span>
        </summary>
        <form action={saveRetention} className="grid gap-2">
          <label className="grid gap-1">
            Keep messages for this many days
            <input className="field" name="days" inputMode="numeric" defaultValue={String(settings.enquiryRetentionDays)} />
          </label>
          <button className="btn btn-secondary w-fit" type="submit">
            Save
          </button>
        </form>
      </details>
    </main>
  );
}
