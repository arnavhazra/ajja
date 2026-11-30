import { Suspense } from "react";
import { DeskRowsSkeleton } from "@/components/desk/skeleton";
import { Flash, one } from "@/components/desk/flash";
import { requireDesk } from "@/lib/desk-data";
import { leaveDesk, signOutOtherDevices, updatePassword } from "@/lib/desk-actions/auth";
import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { and, desc, eq, gt } from "drizzle-orm";

export default function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<DeskRowsSkeleton />}>
      <Account searchParams={searchParams} />
    </Suspense>
  );
}

async function Account({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, params] = await Promise.all([requireDesk(), searchParams]);
  const deviceRows = session.userId
    ? await getDb()
        .select()
        .from(sessions)
        .where(and(eq(sessions.userId, session.userId), gt(sessions.expiresAt, new Date())))
        .orderBy(desc(sessions.createdAt))
    : [];
  return (
    <main className="desk-page max-w-xl">
      <Flash note={one(params.note)} undo="" back="/account" />
      <div>
        <h1 className="text-4xl">Account</h1>
        <p className="desk-note">Signed in as {session.email}.</p>
      </div>
      <form action={leaveDesk}>
        <button className="btn btn-secondary" type="submit">
          Sign out
        </button>
      </form>
      <section className="grid gap-3 border-t border-line pt-5">
        <div>
          <h2 className="text-2xl">Signed-in devices</h2>
          <p className="desk-note">These devices can open the desk right now.</p>
        </div>
        <ul className="grid gap-2">
          {deviceRows.map((device) => (
            <li key={device.id} className="rounded border border-line bg-surface-low p-3">
              <p className="font-medium">{device.id === session.id ? "This device" : device.deviceLabel || "Another device"}</p>
              <p className="text-sm text-tar-soft">
                Signed in {device.createdAt.toISOString().slice(0, 10)} · stays signed in until {device.expiresAt.toISOString().slice(0, 10)}
              </p>
            </li>
          ))}
        </ul>
        {deviceRows.length > 1 ? (
          <form action={signOutOtherDevices}>
            <button className="btn btn-secondary" type="submit">
              Sign out of all other devices
            </button>
          </form>
        ) : (
          <p className="text-sm text-tar-soft">No other devices are signed in.</p>
        )}
      </section>
      <form action={updatePassword} className="grid gap-4">
        <h2 className="text-2xl">Change password</h2>
        <label className="grid gap-1.5">
          <span className="field-label">Current password</span>
          <input className="field" name="current" type="password" autoComplete="current-password" />
          <span className="field-hint">Leave empty if you have never set one.</span>
        </label>
        <label className="grid gap-1.5">
          <span className="field-label">New password</span>
          <input className="field" name="next" type="password" autoComplete="new-password" minLength={12} required />
          <span className="field-hint">At least 12 characters.</span>
        </label>
        <label className="grid gap-1.5">
          <span className="field-label">New password again</span>
          <input className="field" name="confirm" type="password" autoComplete="new-password" minLength={12} required />
        </label>
        <button className="btn btn-primary justify-self-start" type="submit">
          Save password
        </button>
      </form>
    </main>
  );
}
