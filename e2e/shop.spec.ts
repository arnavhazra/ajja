import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { neon } from "@neondatabase/serverless";
import sharp from "sharp";
import { hashPassword } from "../lib/password";
import { e2eDbIsolated } from "./isolated-db";

const title = "Studio test piece";
const slug = "studio-test-piece";
const adminEmail = "e2e-desk@example.test";
const adminPassword = "e2e-desk-password-long";
// Unique fixture ids — cleanup never keys on a generic name that could hit real data.
const uploadTitle = "E2E Uploaded Draft";
const bigUploadTitle = "E2E Big Upload";
const deleteTitle = "E2E Delete Piece";
const smallFile = "e2e-upload-small.jpg";
const bigFile = "e2e-upload-big.jpg";
const fixtureTitles = [title, uploadTitle, bigUploadTitle, deleteTitle];
const fixtureFiles = [smallFile, bigFile];

let smallPhoto: Buffer;

test.describe.configure({ mode: "serial" });
test.skip(!e2eDbIsolated(), "DATABASE_URL is not confirmed isolated — set E2E_ISOLATED=1 and E2E_DATABASE_URL to a test branch");

test.beforeAll(async () => {
  const sql = neon(process.env.DATABASE_URL ?? "");
  await sql`delete from product_images where product_id in (select id from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles}))`;
  await sql`delete from product_versions where product_id in (select id from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles}))`;
  await sql`delete from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles})`;
  await sql`delete from enquiries where name = 'Test buyer'`;
  await sql`delete from rate_limits where bucket like 'enquiry:%'`;
  await sql`delete from sessions where email = ${adminEmail}`;
  await sql`insert into admin_users (email, role, password_hash) values (${adminEmail}, 'owner', ${await hashPassword(adminPassword)})
    on conflict (email) do update set password_hash = excluded.password_hash, failed_attempts = 0, locked_until = null`;
  const [photo] = await sql`select url, width, height, blur_data from product_images order by created_at limit 1`;
  const [piece] = await sql`insert into products (slug, title, status) values (${slug}, ${title}, 'draft') returning id`;
  if (photo) {
    await sql`insert into product_images (product_id, url, width, height, blur_data, alt, sort_order)
      values (${piece.id}, ${photo.url}, ${photo.width}, ${photo.height}, ${photo.blur_data}, ${title}, 0)`;
  }
  // In-memory fixtures — the suite never writes files into the repo.
  smallPhoto = await sharp({
    create: {
      width: 80,
      height: 100,
      channels: 3,
      background: {
        r: Math.floor(Math.random() * 200 + 20),
        g: Math.floor(Math.random() * 200 + 20),
        b: Math.floor(Math.random() * 200 + 20),
      },
    },
  })
    .jpeg()
    .toBuffer();
});

test.afterAll(async () => {
  const sql = neon(process.env.DATABASE_URL ?? "");
  await sql`delete from product_images where product_id in (select id from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles}))`;
  await sql`delete from product_versions where product_id in (select id from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles}))`;
  await sql`delete from products where title = any(${fixtureTitles}) or attributes->>'originalFile' = any(${fixtureFiles})`;
  await sql`delete from enquiries where name = 'Test buyer'`;
  await sql`delete from rate_limits where bucket like 'enquiry:%'`;
  await sql`delete from sessions where email = ${adminEmail}`;
  await sql`delete from admin_users where email = ${adminEmail}`;
});

test("home, redirects, category routes, and a missing page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#index-title").first()).toBeVisible();
  // The index opens on category links — no hero scroll — and All pieces is one of them.
  await expect(page.locator('.idx a[href="/category/all"]').first()).toBeVisible();
  for (const old of ["/shop", "/studio", "/about", "/visit", "/sold", "/saved", "/search"]) {
    await page.goto(old);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#index-title").first()).toBeVisible();
  }
  // /category/all lists only public pieces; unknown slugs are 404.
  await page.goto("/category/all");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/category/not-a-real-art-form");
  await expect(page.getByRole("heading", { name: "That page is not here" })).toBeVisible();
  await page.goto("/desk");
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("cross-page index and inquiry hash links land on their sections", async ({ page }) => {
  for (const hash of ["index", "inquire"]) {
    await page.goto("/category/all");
    await page.locator(`a[href="/#${hash}"]:visible`).first().click();
    await expect(page).toHaveURL(new RegExp(`/#${hash}$`));
    await expect
      .poll(async () => page.evaluate((id) => document.getElementById(id)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY, hash), { timeout: 8_000 })
      .toBeLessThan(220);
    await expect
      .poll(async () => page.evaluate((id) => document.activeElement?.id === id, hash), { timeout: 8_000 })
      .toBe(true);
  }
});

test("owner signs in with a password, prices, publishes, hides, undoes, and shares", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
  await page.goto("/desk");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("status")).toContainText("did not match");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  await page.goto("/desk/pieces");
  await page.getByRole("link", { name: `Full edit for ${title}` }).click();
  await expect(page.getByRole("heading", { name: "Edit this piece" })).toBeVisible();
  await page.getByLabel("Price in US dollars").fill("40");
  await page.getByRole("button", { name: "Save piece" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.getByRole("button", { name: "Put on the site" }).click();
  await page.getByRole("button", { name: "Put it on the site" }).click();
  await expect(page.getByRole("status")).toContainText("Put on the site");

  await page.goto("/desk/home");
  await page.getByText("Ways to reach you", { exact: true }).click();
  await page.getByLabel("WhatsApp number").fill("15555550100");
  await page.getByRole("button", { name: "Save home page" }).click();
  await expect(page.getByRole("status")).toBeVisible();

  await page.goto(`/p/${slug}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  // One enquiry action — the note form — not a row of contact buttons.
  await expect(page.locator('main a[href*="wa.me"]')).toHaveCount(0);

  const enquire = page.locator("#enquire");
  await enquire.getByLabel("Your name").first().fill("Test buyer");
  await enquire.getByLabel("Phone or email").first().fill("test@example.com");
  await enquire.getByLabel("Your note").first().fill("Is the studio test piece still here?");
  await enquire.getByRole("button", { name: "Send a note" }).first().click();
  await expect(page.getByRole("status")).toContainText("Message saved");

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();

  // The funnel ends on the desk: the note shows under Messages with a reply path.
  await page.goto("/desk/messages");
  const note = page.locator("article").filter({ hasText: "Is the studio test piece still here?" });
  await expect(note.getByRole("heading", { name: "Test buyer" })).toBeVisible();
  await expect(note.getByRole("link", { name: "Reply by email" })).toBeVisible();
  // Marking it answered moves it out of the default Needs reply list.
  await note.getByRole("button", { name: "Mark answered" }).click();
  await expect(note).toBeHidden();
  await page.goto("/desk/messages?status=replied");
  await expect(page.locator("article").filter({ hasText: "Is the studio test piece still here?" })).toContainText("Answered");

  await page.goto("/desk/pieces");
  await page.getByRole("link", { name: `Full edit for ${title}` }).click();
  await expect(page.getByRole("heading", { name: "Edit this piece" })).toBeVisible();
  await page.getByRole("button", { name: "Hide" }).click();
  await page.getByRole("button", { name: "Hide it" }).click();
  await expect(page.getByRole("status")).toContainText("Hidden");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("status")).toContainText("undone");

  // The published piece is listed under All pieces, and hides show up on the index.
  await page.goto("/category/all");
  await expect(page.getByText(title).first()).toBeVisible();
});

test("photo upload makes a private draft that publishes through review", async ({ page }) => {
  test.skip(!process.env.E2E_BLOB_READ_WRITE_TOKEN, "Needs E2E_BLOB_READ_WRITE_TOKEN for a separate test Blob store");
  await page.goto("/desk");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.goto("/desk/add", { waitUntil: "load" });
  await page.locator('input[type="file"]').first().setInputFiles({ name: smallFile, mimeType: "image/jpeg", buffer: smallPhoto });
  // Step 2 — about this piece. The draft is private until "Show on site".
  await expect(page.getByRole("heading", { name: "About this piece" })).toBeVisible({ timeout: 60_000 });
  await page.getByLabel("Name").fill(uploadTitle);
  await page.getByRole("button", { name: "Save and continue" }).click();
  // Step 3 — review shows the visitor view before anything goes live.
  await expect(page.getByRole("heading", { name: "Review" })).toBeVisible();
  await expect(page.getByText(/only you can see this/i)).toBeVisible();
  await page.getByRole("button", { name: "Show on site" }).click();
  await page.getByRole("button", { name: "Put it on the site" }).click();
  await expect(page.getByRole("status")).toContainText("Put on the site");
  await page.goto("/category/all");
  await expect(page.getByText(uploadTitle).first()).toBeVisible();
});

test("owner can trash, restore, import, crop, reorder, and empty old trash", async ({ page }) => {
  test.slow();
  test.skip(!process.env.E2E_BLOB_READ_WRITE_TOKEN, "Needs E2E_BLOB_READ_WRITE_TOKEN for photo mutation coverage");
  const sql = neon(process.env.DATABASE_URL ?? "");
  await page.goto("/desk");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  // Trash and restore use the shared fixture piece, then leave it as a private draft.
  const [fixture] = await sql`select id from products where slug = ${slug}`;
  await page.goto(`/desk/pieces/${fixture.id}`);
  await page.getByRole("button", { name: "Mark sold" }).first().click();
  await page.getByRole("button", { name: "Mark sold" }).last().click();
  await expect(page.getByRole("status")).toContainText("Marked sold");
  await page.getByRole("button", { name: "Move to trash" }).first().click();
  await page.getByRole("button", { name: "Move to trash" }).last().click();
  await expect(page.getByRole("status")).toContainText("Moved to trash");
  await page.goto(`/desk/pieces?trash=1&q=${encodeURIComponent(title)}`);
  const trashRow = page.locator(".desk-trow").filter({ has: page.getByLabel(`Select ${title}`) });
  await expect(trashRow).toBeVisible();
  await trashRow.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("status")).toContainText("Restored as a private draft");

  // CSV import fills real owner-entered measurements without inventing catalog data.
  await page.goto("/desk/files");
  await page.getByLabel("Or paste the rows").fill(`slug,size\n${slug},24 × 36 inches`);
  await page.getByRole("button", { name: "Bring these in" }).click();
  await expect(page.getByRole("status")).toContainText("1 pieces updated");
  const [imported] = await sql`select attributes->>'size' as size from products where slug = ${slug}`;
  expect(imported.size).toBe("24 × 36 inches");

  // Crop one photo and reorder it against a second attached copy in the isolated branch.
  const [piece] = await sql`select id from products where slug = ${slug}`;
  const [photo] = await sql`select id, url, width, height, blur_data from product_images where product_id = ${piece.id} order by sort_order limit 1`;
  await sql`insert into product_images (product_id, url, width, height, blur_data, alt, sort_order)
    values (${piece.id}, ${photo.url}, ${photo.width}, ${photo.height}, ${photo.blur_data}, ${`${title} detail`}, 1)
    on conflict do nothing`;
  await page.goto(`/desk/pieces/${piece.id}`);
  await page.getByText("Trim photo edges (optional)").first().click();
  await page.getByLabel("Left %").first().fill("10");
  await page.getByLabel("Width %").first().fill("90");
  await page.getByRole("button", { name: "Apply crop" }).first().click();
  await expect(page.getByRole("status")).toContainText("Cropped a photo");
  await page.getByRole("button", { name: "Move down" }).first().click();
  await expect(page.getByRole("status")).toContainText("Photo order saved");

  // Permanent deletion is exercised only on a fixture already aged past the retention window.
  const [doomed] = await sql`insert into products (slug, title, status, deleted_at) values ('e2e-delete-piece', ${deleteTitle}, 'draft', now() - interval '31 days') returning id`;
  await page.goto("/desk/pieces?trash=1");
  await page.getByRole("button", { name: "Empty trash older than 30 days" }).click();
  await page.getByRole("button", { name: "Remove them for good" }).click();
  await expect(page.getByRole("status")).toContainText("pieces removed for good");
  const [{ count }] = await sql`select count(*)::int as count from products where id = ${doomed.id}`;
  expect(count).toBe(0);
  await sql`update products set status = 'published', deleted_at = null where slug = ${slug}`;
});

test("automatic encrypted backup restores through the guarded desk flow", async ({ page }) => {
  test.slow();
  test.skip(!process.env.E2E_BLOB_READ_WRITE_TOKEN, "Needs E2E_BLOB_READ_WRITE_TOKEN for backup storage coverage");
  const sql = neon(process.env.DATABASE_URL ?? "");
  await page.goto("/desk");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  const cron = await page.request.get("/api/cron/publish", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  expect(cron.status()).toBe(200);
  const cronBody = (await cron.json()) as { backup?: { ok?: boolean } };
  expect(cronBody.backup?.ok).toBe(true);

  const changedTitle = `${title} changed after backup`;
  await sql`update products set title = ${changedTitle} where slug = ${slug}`;
  await page.goto("/desk/files");
  const restoreSection = page.locator("section").filter({ hasText: "Restore an automatic backup" });
  await expect(restoreSection.getByLabel("Backup copy")).toBeVisible();
  await restoreSection.getByLabel("Type RESTORE to confirm").fill("RESTORE");
  await restoreSection.getByRole("button", { name: "Restore this copy" }).click();
  await expect(restoreSection.getByRole("status")).toContainText("backup was restored", { timeout: 120_000 });
  const [restored] = await sql`select title from products where slug = ${slug}`;
  expect(restored.title).toBe(title);
});

test("pages stay accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/category/all", "/policies", "/privacy", `/p/${slug}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, path).toEqual([]);
  }
  await page.goto("/desk");
  await expect(page.getByLabel("Password")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations, "sign in").toEqual([]);
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  // Every desk screen gets the same axe gate, including the senior-critical
  // add/review/history/help flows rather than only the primary nav.
  for (const [label, path, heading] of [
    ["Today", "/desk", "Today"],
    ["Add a piece", "/desk/add", "Add a piece"],
    ["My pieces", "/desk/pieces", "Pieces"],
    ["Messages", "/desk/messages", "Messages"],
    ["More", "/desk/settings", "More"],
    ["Groups", "/desk/groups", "Groups"],
    ["Numbers", "/desk/insights", "Numbers"],
    ["Files", "/desk/files", "Files"],
    ["Home page", "/desk/home", "Home page"],
    ["Poster", "/desk/poster", "Poster"],
    ["Review", "/desk/review", "Finish naming & pricing"],
    ["History", "/desk/history", "History"],
    ["Account", "/desk/account", "Account"],
    ["Help", "/desk/help", "Help"],
    ["Printable help", "/desk/help/print", "megele.art desk, one page"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, label).toEqual([]);
  }
  const sql = neon(process.env.DATABASE_URL ?? "");
  const [piece] = await sql`select id from products where slug = ${slug} limit 1`;
  if (!piece) throw new Error("fixture piece missing");
  await page.goto(`/desk/pieces/${piece.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Edit this piece" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations, "Piece editor").toEqual([]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of [360, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width > 1000 ? "dark" : "light" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});
