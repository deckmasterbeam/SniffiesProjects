import { neon } from "@neondatabase/serverless";
import type { VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../api/problem-report.js";
import { makeReq, makeRes } from "./_helpers.js";

vi.mock("@neondatabase/serverless", () => ({ neon: vi.fn() }));
const mockNeon = vi.mocked(neon);

const SECRET = "client-secret";
const USER_ID = "abc123def456abc123def456";

const ENV: Record<string, string> = {
  CLIENT_SECRET: SECRET,
  POSTGRES_URL: "postgres://localhost/test",
  PROBLEM_REPORT_ENABLED: "true",
};

const VALID_BODY = {
  description: "The filter menu will not open",
  clientType: "userscript",
  version: "0.5.0",
};

const savedEnv: Record<string, string | undefined> = {};

const setupSql = () => {
  const sqlFn = vi.fn().mockResolvedValue([]);
  mockNeon.mockReturnValue(sqlFn as unknown as ReturnType<typeof neon>);
  return sqlFn;
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(ENV)) {
    savedEnv[k] = process.env[k];
    process.env[k] = ENV[k];
  }
});

afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
});

const call = async (
  body: unknown = VALID_BODY,
  { method = "POST", headers = { authorization: `Bearer ${SECRET}` } } = {},
) => {
  const res = makeRes();
  await handler(makeReq({ method, headers, body }), res as unknown as VercelResponse);
  return { status: res._status, body: res._body };
};

describe("routing and access", () => {
  it("returns 204 for OPTIONS", async () => {
    expect((await call(undefined, { method: "OPTIONS" })).status).toBe(204);
  });

  it("returns 405 for GET", async () => {
    const { status, body } = await call(undefined, { method: "GET" });
    expect(status).toBe(405);
    expect(body.error).toBe("method_not_allowed");
  });

  it("returns 404 while the feature flag is off", async () => {
    delete process.env.PROBLEM_REPORT_ENABLED;
    const { status, body } = await call();
    expect(status).toBe(404);
    expect(body.error).toBe("not_found");
  });

  it("returns 401 for the wrong secret", async () => {
    const { status } = await call(VALID_BODY, { headers: { authorization: "Bearer wrong" } });
    expect(status).toBe(401);
  });

  it("returns 500 when POSTGRES_URL is missing", async () => {
    delete process.env.POSTGRES_URL;
    expect((await call()).status).toBe(500);
  });
});

describe("validation", () => {
  it.each([
    ["no description", { ...VALID_BODY, description: undefined }, "description_required"],
    ["a blank description", { ...VALID_BODY, description: "   " }, "description_required"],
    ["an unknown clientType", { ...VALID_BODY, clientType: "fax" }, "invalid_client"],
    ["no version", { ...VALID_BODY, version: undefined }, "invalid_client"],
    ["a malformed email", { ...VALID_BODY, email: "not-an-email" }, "invalid_email"],
    ["an overlong email", { ...VALID_BODY, email: `${"a".repeat(250)}@b.co` }, "invalid_email"],
    ["a malformed user id", { ...VALID_BODY, userId: "nope" }, "invalid_user_id"],
  ])("returns 400 for %s", async (_name, body, error) => {
    const sqlFn = setupSql();
    const result = await call(body);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe(error);
    expect(sqlFn).not.toHaveBeenCalled();
  });

  it("returns 400 when the body is missing", async () => {
    expect((await call(null)).body.error).toBe("description_required");
  });
});

describe("saving", () => {
  it("stores a report with only the required fields", async () => {
    const sqlFn = setupSql();
    const { status, body } = await call();
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    const [, ...values] = sqlFn.mock.calls[0];
    expect(values).toEqual([null, "userscript", "0.5.0", VALID_BODY.description, null]);
  });

  it("stores the optional user id and email", async () => {
    const sqlFn = setupSql();
    await call({ ...VALID_BODY, userId: USER_ID, email: "me@example.com" });
    const [, ...values] = sqlFn.mock.calls[0];
    expect(values).toEqual([
      USER_ID,
      "userscript",
      "0.5.0",
      VALID_BODY.description,
      "me@example.com",
    ]);
  });

  it("trims the description and caps it at 2000 characters", async () => {
    const sqlFn = setupSql();
    await call({ ...VALID_BODY, description: `  ${"x".repeat(2500)}  ` });
    const [, ...values] = sqlFn.mock.calls[0];
    expect(values[3]).toBe("x".repeat(2000));
  });

  it("returns 500 when the insert fails", async () => {
    mockNeon.mockReturnValue(
      vi.fn().mockRejectedValue(new Error("boom")) as unknown as ReturnType<typeof neon>,
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { status, body } = await call();
    expect(status).toBe(500);
    expect(body.error).toBe("db_error");
  });
});
