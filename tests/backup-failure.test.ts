import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const putStorageObject = vi.fn();
const listStorageObjects = vi.fn();
vi.mock("@/lib/storage", () => ({ putStorageObject, listStorageObjects }));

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
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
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
    putStorageObject.mockRejectedValue(new Error("upload broke"));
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
    listStorageObjects.mockResolvedValue([]);
    const { checkSiteHealth } = await import("@/lib/health");
    const health = await checkSiteHealth();

    expect(health.ok).toBe(false);
    expect(health.checks.backup).toBe("failed");
  });
});
