import type { VercelRequest } from '@vercel/node';
import { verifyAdminRequest } from './adminAuth.js';
import { botToken, readJsonBody } from './http.js';

export function readAdminHeaders(req: VercelRequest): { timestamp: string; signature: string } {
  const timestampHeader = req.headers['x-spinmi-timestamp'];
  const signatureHeader = req.headers['x-spinmi-signature'];
  return {
    timestamp: Array.isArray(timestampHeader) ? timestampHeader[0] : timestampHeader || '',
    signature: Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader || '',
  };
}

export function authorizeAdmin(
  req: VercelRequest,
  resourceId: number,
  action: string,
): { ok: true; token: string; body: Record<string, unknown>; adminId: number } | { ok: false; http: 401 | 500; body: Record<string, unknown> } {
  const token = botToken();
  if (!token) {
    return {
      ok: false,
      http: 500,
      body: { ok: false, reason: 'SERVER_MISCONFIGURED', message: 'The server is missing its Telegram token.' },
    };
  }
  const body = readJsonBody(req);
  const adminId = typeof body.adminId === 'number' ? body.adminId : Number(body.adminId);
  const { timestamp, signature } = readAdminHeaders(req);
  const verified = verifyAdminRequest({
    botToken: token,
    timestamp,
    signature,
    adminId: Number.isFinite(adminId) ? adminId : 0,
    telegramId: resourceId,
    decision: action,
  });
  if (!verified.ok) {
    return {
      ok: false,
      http: verified.reason === 'SERVER_MISCONFIGURED' ? 500 : 401,
      body: { ok: false, reason: verified.reason, message: verified.message },
    };
  }
  return { ok: true, token, body, adminId };
}
