# Architecture

Ajja separates public catalogue reads from the private studio desk and external storage/control planes.

```mermaid
flowchart LR
  visitor[Collector browser] --> public[Public catalogue routes]
  public --> cache[Cached catalogue reads]
  cache --> neon[(Neon Postgres)]
  operator[Studio operator] --> desk[Private desk]
  desk --> actions[Authorized server actions]
  actions --> neon
  actions --> blob[(Vercel Blob)]
  cron[Vercel cron] --> retention[Publishing and retention jobs]
  retention --> neon
  enquiry[Enquiry form] --> validation[Zod validation]
  validation --> neon
```

## Boundaries

- `app/(home)` and `app/(shop)` are public reading surfaces.
- `app/desk` is the private operator workspace. Routing is never authorization; server actions authorize independently.
- `lib/` owns database, authentication, image processing, validation, and copy helpers.
- `drizzle/` is the schema and migration source.
- `tests/` and `e2e/` separate unit behavior from production-build browser verification.

## Failure handling

Public reads are cached with explicit tags; desk writes update those tags. Empty or unverified artwork facts stay unpublished rather than being filled with generated copy.
