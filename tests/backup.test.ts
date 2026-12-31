import { beforeEach, describe, expect, it, vi } from "vitest";

let size: number;
let dumpError: { message: string } | null;
const put = vi.fn(async (...args: unknown[]) => ({ args }));
const sendToAll = vi.fn(async (...args: unknown[]) => args.length);
const rpc = async (name: string) =>
  name === "db_size_mb" ? { data: size, error: null } : { data: dumpError ? null : { customers: [{ id: "c1" }] }, error: dumpError };
vi.mock("@vercel/blob", () => ({ put }));
vi.mock("@/lib/push", () => ({ sendToAll }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ rpc }) }));

const { GET } = await import("@/app/api/cron/backup/route");
const call = (auth = "Bearer s3cret") => GET(new Request("https://gv.test/api/cron/backup", { headers: { authorization: auth } }));

beforeEach(() => {
  process.env.CRON_SECRET = "s3cret";
  size = 40;
  dumpError = null;
  vi.clearAllMocks();
});

describe("cron backup", () => {
  it("refuses without the secret", async () => {
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
  });
  it("saves a private copy and stays quiet when all is well", async () => {
    expect((await call()).status).toBe(200);
    const [path, body, options] = put.mock.calls[0];
    expect(path).toMatch(/^backups\/day-\d\d\.json$/);
    expect(JSON.parse(body as string).tables).toEqual({ customers: [{ id: "c1" }] });
    expect(options).toMatchObject({ access: "private", allowOverwrite: true });
    expect(sendToAll).not.toHaveBeenCalled();
  });
  it("warns when the database is getting full, and still backs up", async () => {
    size = 300;
    expect((await call()).status).toBe(200);
    expect(put).toHaveBeenCalled();
    expect(sendToAll.mock.calls[0][1]).toContain("300 MB");
  });
  it("warns when the dump or the upload fails", async () => {
    dumpError = { message: "down" };
    expect((await call()).status).toBe(500);
    expect(put).not.toHaveBeenCalled();
    dumpError = null;
    put.mockRejectedValueOnce(new Error("blob down"));
    expect((await call()).status).toBe(500);
    expect(sendToAll).toHaveBeenCalledTimes(2);
  });
});
