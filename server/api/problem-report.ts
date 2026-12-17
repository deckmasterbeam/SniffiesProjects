import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  applyCors,
  isClientType,
  json,
  readTrimmed,
  requireClientAuth,
  requireDb,
  requireFeatureFlag,
  SNIFFIES_USER_ID_REGEX,
} from "./_shared.js";

const DESCRIPTION_MAX_LENGTH = 2000;
const EMAIL_MAX_LENGTH = 254;
const VERSION_MAX_LENGTH = 32;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+$/;

interface ProblemReportBody {
  description?: unknown;
  email?: unknown;
  userId?: unknown;
  clientType?: unknown;
  version?: unknown;
}

const handler = async (req: VercelRequest, res: VercelResponse): Promise<void> => {
  applyCors(req, res, "POST, OPTIONS", true);

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    json(res, 405, { error: "method_not_allowed" });
    return;
  }

  if (!requireFeatureFlag(res, "PROBLEM_REPORT_ENABLED")) {
    return;
  }

  if (!requireClientAuth(req, res)) {
    return;
  }

  const body = (req.body ?? {}) as ProblemReportBody;
  const description = readTrimmed(body.description, DESCRIPTION_MAX_LENGTH);
  const email = readTrimmed(body.email);
  const userId = readTrimmed(body.userId);
  const clientType = typeof body.clientType === "string" ? body.clientType : "";
  const version = readTrimmed(body.version, VERSION_MAX_LENGTH);

  if (!description) {
    json(res, 400, { error: "description_required" });
    return;
  }

  if (!isClientType(clientType) || !version) {
    json(res, 400, { error: "invalid_client" });
    return;
  }

  if (email && (email.length > EMAIL_MAX_LENGTH || !EMAIL_REGEX.test(email))) {
    json(res, 400, { error: "invalid_email" });
    return;
  }

  if (userId && !SNIFFIES_USER_ID_REGEX.test(userId)) {
    json(res, 400, { error: "invalid_user_id" });
    return;
  }

  const sql = requireDb(res);
  if (!sql) {
    return;
  }

  try {
    await sql`
      INSERT INTO problem_reports (user_id, client_type, version, description, contact_email)
      VALUES (${userId || null}, ${clientType}, ${version}, ${description}, ${email || null})
    `;
    json(res, 200, { ok: true });
  } catch (err) {
    console.error("[problem-report] db error", err);
    json(res, 500, { error: "db_error" });
  }
};

export default handler;
