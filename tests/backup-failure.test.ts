import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const put = vi.fn();
const list = vi.fn();
const del = vi.fn();
vi.mock("@vercel/blob", () => ({ put, list, del }));

const buildBackupZip = vi.fn();
const encryptBackup = vi.fn();
vi.mock("@/lib/backup", () => ({ buildBackupZip, encryptBackup }));

const sendOwnerEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendOwnerEmail }));

const getSettings = vi.fn();
vi.mock("@/lib/public-data", () => ({ getSettings }));

const execute = vi.fn();
const select = vi.fn();
const insert = vi.fn();
vi.mock("@/lib/db", () => ({
  getDb: () => ({ execute, select, insert }),
}));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

describe("automatic backup failure handling", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SESSION_SECRET", "test-session-secret");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test");
    execute.mockResolvedValue({ rows: [] });
    select.mockReturnValue({ from: vi.fn().mockResolvedValue([]) });
    insert.mockReturnValue({
      values: vi.fn().mockReturnValue({ onConflictDoUpdate: vi.fn().mockResolvedValue(undefined) }),
    });
    getSettings.mockResolvedValue({ lastBackupAt: "2026-12-01T00:00:00.000Z", lastBackupError: "upload broke" });
  });

  it("persists failure state and alerts the owner when backup upload fails", async () => {
    buildBackupZip.mockResolvedValue({ zipped: new Uint8Array([1, 2, 3]), createdAt: "2026-12-01T00:00:00.000Z" });
    encryptBackup.mockReturnValue(new Uint8Array([4, 5, 6]));
    put.mockRejectedValue(new Error("upload broke"));
    sendOwnerEmail.mockResolvedValue({ sent: true });

    const { runScheduledBackup } = await import("@/lib/backup-job");
    const result = await runScheduledBackup();

    expect(result).toEqual({ ok: false, message: "upload broke" });
    expect(insert).toHaveBeenCalled();
    expect(sendOwnerEmail).toHaveBeenCalledWith(
      "Automatic site backup failed",
      expect.stringContaining("upload broke"),
    );
  });

  it("surfaces the persisted backup failure through site health", async () => {
    list.mockResolvedValue({ blobs: [] });
    const { checkSiteHealth } = await import("@/lib/health");
    const health = await checkSiteHealth();

    expect(health.ok).toBe(false);
    expect(health.checks.backup).toBe("failed");
    expect(health.checks.backupError).toBe("upload broke");
  });
});
