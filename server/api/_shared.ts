import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { VercelRequest, VercelResponse } from "@vercel/node";

export const SNIFFIES_USER_ID_REGEX = /^[a-f0-9]{24}$/i;

export const PHONE_E164_REGEX = /^\+[1-9]\d{6,14}$/;

export const CLIENT_TYPES = ["chrome-client", "userscript", "bookmarklet"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const isClientType = (value: string): value is ClientType =>
  (CLIENT_TYPES as readonly string[]).includes(value);

/**
 * Reads an untrusted request field as a trimmed string.
 *
 * @param value - The raw field from a request body or query.
 * @param maxLength - Optional cap applied after trimming.
 * @returns The trimmed (and capped) string, or "" when `value` is not a string.
 */
export const readTrimmed = (value: unknown, maxLength?: number): string => {
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  return maxLength === undefined ? trimmed : trimmed.slice(0, maxLength);
};

export const json = (res: VercelResponse, status: number, body: Record<string, unknown>): void => {
  res.status(status).json(body);
};

const isAllowedOrigin = (origin: string | undefined): boolean => {
  const allow = process.env.ALLOWED_ORIGINS?.trim();
  if (!allow) {
    return true;
  }
  if (!origin) {
    return false;
  }
  return allow
    .split(",")
    .map((s) => s.trim())
    .includes(origin);
};

export const applyCors = (
  req: VercelRequest,
  res: VercelResponse,
  methods = "POST, OPTIONS",
  openCors = false,
): void => {
  if (openCors) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else {
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "600");
};

// Used by client-facing endpoints. CLIENT_SECRET is baked into the extension
// dist, so it prevents casual scraping but is not truly private.
export const requireClientAuth = (req: VercelRequest, res: VercelResponse): boolean => {
  const secret = process.env.CLIENT_SECRET;
  if (!secret) {
    json(res, 500, { error: "server_misconfigured", detail: "CLIENT_SECRET not set" });
    return false;
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    json(res, 401, { error: "unauthorized" });
    return false;
  }
  return true;
};

// Used by watcher-facing endpoints. WATCHER_SECRET is never distributed and
// must be kept private — only the sideloaded watcher build contains it.
export const requireWatcherAuth = (req: VercelRequest, res: VercelResponse): boolean => {
  const secret = process.env.WATCHER_SECRET;
  if (!secret) {
    json(res, 500, { error: "server_misconfigured", detail: "WATCHER_SECRET not set" });
    return false;
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    json(res, 401, { error: "unauthorized" });
    return false;
  }
  return true;
};

// Used to hard-gate endpoints for features that are not yet launched. Set the
// named env var to "true" in Vercel to turn the endpoint on; leave it unset
// (or anything else) to keep it responding as if it doesn't exist. Checked
// before requireClientAuth so a disabled endpoint doesn't even confirm it
// requires auth.
export const requireFeatureFlag = (res: VercelResponse, envVar: string): boolean => {
  if (process.env[envVar] !== "true") {
    json(res, 404, { error: "not_found" });
    return false;
  }
  return true;
};

export const requireDb = (res: VercelResponse): NeonQueryFunction<false, false> | null => {
  const postgresUrl = process.env.POSTGRES_URL;
  if (!postgresUrl) {
    json(res, 500, { error: "server_misconfigured", detail: "POSTGRES_URL not set" });
    return null;
  }
  return neon(postgresUrl);
};
