/**
 * Validate Telegram Mini App initData with HMAC-SHA256.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const REASON_OK = 'OK';
export const REASON_MISSING = 'MISSING_INIT_DATA';
export const REASON_INVALID = 'INVALID_INIT_DATA';
export const REASON_TAMPERED = 'TAMPERED_INIT_DATA';
export const REASON_EXPIRED = 'EXPIRED_INIT_DATA';
export const REASON_NO_USER = 'NO_USER';

export const MSG_UNSIGNED =
  'This request is not signed. Open SpinMi Earn from Telegram to continue.';
export const MSG_INVALID_INIT =
  'We could not verify this Telegram session. Close the app and open it again from @spinmiebot.';
export const MSG_EXPIRED =
  'This Telegram session has expired. Close the app and open it again from @spinmiebot.';

/** Reject initData older than 24 hours. */
export const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;

export type TelegramUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  allows_write_to_pm?: boolean;
  photo_url?: string;
};

export type InitDataResult =
  | { ok: true; user: TelegramUser; authDate: number; raw: Record<string, string> }
  | { ok: false; reason: string; message: string };

export function parseInitData(initData: string): Record<string, string> {
  const params = new URLSearchParams(initData);
  const out: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    out[key] = value;
  }
  return out;
}

export function buildDataCheckString(fields: Record<string, string>): string {
  return Object.keys(fields)
    .filter((key) => key !== 'hash')
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((key) => `${key}=${fields[key]}`)
    .join('\n');
}

export function computeInitDataHash(botToken: string, dataCheckString: string): string {
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  return createHmac('sha256', secret).update(dataCheckString).digest('hex');
}

export function hashesMatch(expectedHex: string, receivedHex: string): boolean {
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const received = Buffer.from(receivedHex, 'hex');
    if (expected.length === 0 || expected.length !== received.length) {
      return false;
    }
    return timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

export function parseUser(raw: string | undefined): TelegramUser | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as TelegramUser;
    if (!value || typeof value.id !== 'number' || !Number.isInteger(value.id) || value.id <= 0) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function validateInitData(
  initData: string | null | undefined,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): InitDataResult {
  const token = botToken.trim();
  if (!token) {
    return { ok: false, reason: REASON_INVALID, message: MSG_INVALID_INIT };
  }
  if (!initData || !initData.trim()) {
    return { ok: false, reason: REASON_MISSING, message: MSG_UNSIGNED };
  }

  const fields = parseInitData(initData.trim());
  const hash = fields.hash;
  if (!hash) {
    return { ok: false, reason: REASON_MISSING, message: MSG_UNSIGNED };
  }

  const dataCheckString = buildDataCheckString(fields);
  const computed = computeInitDataHash(token, dataCheckString);
  if (!hashesMatch(computed, hash)) {
    return { ok: false, reason: REASON_TAMPERED, message: MSG_INVALID_INIT };
  }

  const authDate = Number(fields.auth_date);
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, reason: REASON_INVALID, message: MSG_INVALID_INIT };
  }
  if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS) {
    return { ok: false, reason: REASON_EXPIRED, message: MSG_EXPIRED };
  }

  const user = parseUser(fields.user);
  if (!user) {
    return { ok: false, reason: REASON_NO_USER, message: MSG_INVALID_INIT };
  }

  return { ok: true, user, authDate, raw: fields };
}

export function extractInitData(request: {
  headers: { get?(name: string): string | null; [key: string]: unknown };
  body?: { initData?: string };
}): string | null {
  const headers = request.headers;
  const auth =
    (typeof headers.get === 'function' ? headers.get('authorization') : null) ||
    (typeof headers.get === 'function' ? headers.get('Authorization') : null) ||
    (typeof (headers as { authorization?: string }).authorization === 'string'
      ? (headers as { authorization?: string }).authorization
      : null);
  if (auth && auth.toLowerCase().startsWith('tma ')) {
    return auth.slice(4).trim() || null;
  }
  if (request.body && typeof request.body.initData === 'string') {
    return request.body.initData;
  }
  return null;
}
