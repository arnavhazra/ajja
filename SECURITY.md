# Security policy

## Reporting

Email security concerns to work.arvhaz@gmail.com with the affected route and a reproduction. Do not attach desk session cookies, database URLs, Blob tokens, customer enquiries, or artwork provenance data.

## Scope

The public site exposes catalogue content and enquiry intake. The private desk requires server-side authorization in every action and API route. Production operation depends on Neon Postgres, Vercel Blob, cron secrets, backup retention, and environment isolation documented in `HANDOFF.md`.

## Boundary

The desk reduces accidental publication and supports undo-oriented workflows, but it does not replace operator judgment about artwork facts, pricing, provenance, or customer communication.
