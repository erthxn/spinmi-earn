import { createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_HMAC_CONTEXT = 'SpinMiEarnAdminV1';
export const ADMIN_MAX_SKEW_SECONDS = 5 * 60;
export const ADMIN_CHAT_ID = 7608551523;

export function signAdminRequest(
  botToken: string,
  timestamp: string,
  adminId: number,
  telegramId: number,
  decision: string,
): string {
  const key = createHmac('sha256', ADMIN_HMAC_CONTEXT).update(botToken).digest();
  const message = `${timestamp}.${adminId}.${telegramId}.${decision}`;
  return createHmac('sha256', key).update(message).digest('hex');
}

export function signaturesMatch(expectedHex: string, receivedHex: string): boolean {
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const received = Buffer.from(receivedHex, 'hex');
    if (expected.length === 0 || expected.length !== received.length) return false;
    return timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

export function verifyAdminRequest(input: {
  botToken: string;
  timestamp: string;
  signature: string;
  adminId: number;
  telegramId: number;
  decision: string;
  nowSeconds?: number;
}): { ok: true } | { ok: false; reason: string; message: string } {
  const token = input.botToken.trim();
  if (!token) {
    return { ok: false, reason: 'SERVER_MISCONFIGURED', message: 'The server is missing its Telegram token.' };
  }
  if (!input.timestamp || !/^\d+$/.test(input.timestamp) || !input.signature) {
    return { ok: false, reason: 'UNAUTHORIZED', message: 'Missing or invalid admin signature.' };
  }
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ts = Number(input.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > ADMIN_MAX_SKEW_SECONDS) {
    return { ok: false, reason: 'UNAUTHORIZED', message: 'Admin request timestamp is stale.' };
  }
  const expected = signAdminRequest(token, input.timestamp, input.adminId, input.telegramId, input.decision);
  if (!signaturesMatch(expected, input.signature)) {
    return { ok: false, reason: 'UNAUTHORIZED', message: 'Admin signature is invalid.' };
  }
  return { ok: true };
}
