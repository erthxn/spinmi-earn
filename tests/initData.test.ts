import { describe, expect, it } from 'vitest';
import {
  MSG_EXPIRED,
  MSG_INVALID_INIT,
  MSG_UNSIGNED,
  computeInitDataHash,
  validateInitData,
} from '../api/_lib/initData.js';
import { MSG_ACK_REQUIRED, MSG_ALREADY_REGISTERED, MSG_NOT_PREMIUM } from '../api/_lib/registration.js';
import { memoryStore } from '../api/_lib/store.js';
import { lookupRegistration, submitRegistration } from '../api/_lib/register.js';
import { decideRegistration } from '../api/_lib/decide.js';
import { ADMIN_CHAT_ID, signAdminRequest, verifyAdminRequest } from '../api/_lib/adminAuth.js';
import { formatAdminSignupMessage } from '../api/_lib/notify.js';
import { toNonBounceableAddress } from '../api/_lib/tonAddress.js';

const TEST_TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const USER_ID = 424242424;
const NOW = 1_737_000_000;

type UserOpts = {
  id?: number;
  is_premium?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string | null;
};

function signedInitData(user: UserOpts = {}, extra: Record<string, string> = {}, authDate = NOW): string {
  const payload: Record<string, unknown> = {
    id: user.id ?? USER_ID,
    first_name: user.first_name ?? 'Ada',
    language_code: 'en',
  };
  if (user.last_name) payload.last_name = user.last_name;
  if (user.username !== null && (user.username || user.username === undefined)) {
    payload.username = user.username ?? 'ada';
  }
  if (user.is_premium === true) payload.is_premium = true;
  const fields: Record<string, string> = {
    user: JSON.stringify(payload),
    auth_date: String(authDate),
    query_id: 'AAEAAATEST',
    ...extra,
  };
  const dataCheckString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join('\n');
  const hash = computeInitDataHash(TEST_TOKEN, dataCheckString);
  const params = new URLSearchParams({ ...fields, hash });
  return params.toString();
}

const validPremium = () => signedInitData({ is_premium: true });

describe('initData validation', () => {
  it('accepts a valid signed payload', () => {
    const result = validateInitData(validPremium(), TEST_TOKEN, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.id).toBe(USER_ID);
      expect(result.user.is_premium).toBe(true);
      expect(result.authDate).toBe(NOW);
    }
  });

  it('rejects a missing signature', () => {
    const result = validateInitData('', TEST_TOKEN, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'MISSING_INIT_DATA', message: MSG_UNSIGNED });
  });

  it('rejects unsigned fields with no hash', () => {
    const result = validateInitData(`user=${encodeURIComponent(JSON.stringify({ id: USER_ID }))}&auth_date=${NOW}`, TEST_TOKEN, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'MISSING_INIT_DATA', message: MSG_UNSIGNED });
  });

  it('rejects a tampered payload', () => {
    const valid = validPremium();
    const tampered = valid.replace('Ada', 'Eve');
    const result = validateInitData(tampered, TEST_TOKEN, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'TAMPERED_INIT_DATA', message: MSG_INVALID_INIT });
  });

  it('rejects a hash computed with the wrong bot token', () => {
    const result = validateInitData(validPremium(), '999:OTHER_TOKEN', NOW);
    expect(result).toMatchObject({ ok: false, reason: 'TAMPERED_INIT_DATA', message: MSG_INVALID_INIT });
  });

  it('rejects expired initData', () => {
    const stale = signedInitData({ is_premium: true }, {}, NOW - 25 * 60 * 60);
    const result = validateInitData(stale, TEST_TOKEN, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'EXPIRED_INIT_DATA', message: MSG_EXPIRED });
  });
});

describe('registration API rules', () => {
  const body = { fullName: 'Ada Lovelace', acknowledged: true, tonInput: 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' };

  it('rejects unsigned requests', async () => {
    const result = await lookupRegistration(null, TEST_TOKEN, memoryStore(), NOW);
    expect(result.http).toBe(401);
    expect(result.body.ok).toBe(false);
    expect(result.body).toMatchObject({ message: MSG_UNSIGNED });
  });

  it('rejects a non-premium account with a clear message', async () => {
    const initData = signedInitData({ is_premium: false });
    const result = await submitRegistration(initData, TEST_TOKEN, body, memoryStore(), new Date(NOW * 1000));
    expect(result.http).toBe(403);
    expect(result.body).toMatchObject({ ok: false, reason: 'NOT_PREMIUM', message: MSG_NOT_PREMIUM });
  });

  it('uses initData user id and username even if the client sends different values', async () => {
    const store = memoryStore();
    const initData = signedInitData({ is_premium: true, username: 'ada' });
    const result = await submitRegistration(
      initData,
      TEST_TOKEN,
      { fullName: 'Ada Lovelace', acknowledged: true, tonInput: 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
      store,
      new Date(NOW * 1000),
    );
    expect(result.http).toBe(201);
    expect(result.body.ok).toBe(true);
    if ('registration' in result.body) {
      expect(result.body.registration?.telegramId).toBe(USER_ID);
      expect(result.body.registration?.username).toBe('ada');
      expect(result.body.registration?.status).toBe('pending');
    }
  });

  it('allows registration when the Telegram username is empty', async () => {
    const initData = signedInitData({ is_premium: true, username: null });
    const result = await submitRegistration(initData, TEST_TOKEN, body, memoryStore(), new Date(NOW * 1000));
    expect(result.http).toBe(201);
    if ('registration' in result.body) {
      expect(result.body.registration?.username).toBe('');
      expect(result.body.registration?.tgUsername).toBeNull();
      expect(result.body.registration?.status).toBe('pending');
    }
  });

  it('rejects registration when the acknowledgement is missing', async () => {
    const initData = signedInitData({ is_premium: true });
    const result = await submitRegistration(
      initData,
      TEST_TOKEN,
      { fullName: 'Ada Lovelace', acknowledged: false },
      memoryStore(),
      new Date(NOW * 1000),
    );
    expect(result.http).toBe(400);
    expect(result.body).toMatchObject({ ok: false, reason: 'ACK_REQUIRED', message: MSG_ACK_REQUIRED });
  });

    it('registers a valid premium user as pending, then rejects a duplicate', async () => {
    const store = memoryStore();
    const initData = signedInitData({ is_premium: true });
    const notifications: number[] = [];
    const first = await submitRegistration(
      initData,
      TEST_TOKEN,
      body,
      store,
      new Date(NOW * 1000),
      async (record) => {
        notifications.push(record.telegramId);
        return { notified: true };
      },
    );
    expect(first.http).toBe(201);
    expect(first.body.ok).toBe(true);
    if ('registration' in first.body) {
      expect(first.body.registration?.telegramId).toBe(USER_ID);
      expect(first.body.registration?.fullName).toBe('Ada Lovelace');
      expect(first.body.registration?.username).toBe('ada');
      expect(first.body.registration?.status).toBe('pending');
      expect(first.body.registration?.acknowledgedAt).toBe(new Date(NOW * 1000).toISOString());
      expect(first.body.registration?.tonInput).toBe('EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
      expect(first.body.registration?.tonAddress).toBe('EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    }
    expect(notifications).toEqual([USER_ID]);

    const second = await submitRegistration(initData, TEST_TOKEN, body, store, new Date(NOW * 1000));
    expect(second.http).toBe(409);
    expect(second.body).toMatchObject({
      ok: false,
      reason: 'ALREADY_REGISTERED',
      message: MSG_ALREADY_REGISTERED,
    });

    const me = await lookupRegistration(initData, TEST_TOKEN, store, NOW);
    expect(me.http).toBe(200);
    expect(me.body).toMatchObject({ ok: true, registered: true });
  });

  it('formats an admin notification without leaking a token', () => {
    const text = formatAdminSignupMessage({
      telegramId: USER_ID,
      fullName: 'Ada Lovelace',
      username: 'ada',
      tgUsername: 'ada',
      isPremium: true,
      status: 'pending',
      acceptedAt: '2026-11-16T15:05:00.000Z',
      acknowledgedAt: '2026-11-16T15:05:00.000Z',
      tonInput: 'foundation.ton',
      tonAddress: '0:abababababababababababababababababababababababababababababababab',
    });
    expect(text).toContain('New SpinMi Earn sign-up');
    expect(text).toContain('Ada Lovelace');
    expect(text).toContain('@ada');
    expect(text).toContain(String(USER_ID));
    expect(text).toContain('Premium: Yes');
    expect(text).toContain('foundation.ton');
    expect(text).toContain(toNonBounceableAddress('0:abababababababababababababababababababababababababababababababab')!);
    expect(text).not.toContain('0:abababababababababababababababababababababababababababababababab');
    expect(text).toContain('16 Nov 2026 at 15:05 UTC');
    expect(text).not.toContain('WAT');
    expect(text.toLowerCase()).not.toContain('token');
  });
});

describe('admin HMAC and decide', () => {
  it('accepts a valid HMAC and rejects a bad or stale one', () => {
    const timestamp = String(NOW);
    const signature = signAdminRequest(TEST_TOKEN, timestamp, ADMIN_CHAT_ID, USER_ID, 'approve');
    expect(
      verifyAdminRequest({
        botToken: TEST_TOKEN,
        timestamp,
        signature,
        adminId: ADMIN_CHAT_ID,
        telegramId: USER_ID,
        decision: 'approve',
        nowSeconds: NOW,
      }).ok,
    ).toBe(true);

    expect(
      verifyAdminRequest({
        botToken: TEST_TOKEN,
        timestamp,
        signature: '00' + signature.slice(2),
        adminId: ADMIN_CHAT_ID,
        telegramId: USER_ID,
        decision: 'approve',
        nowSeconds: NOW,
      }),
    ).toMatchObject({ ok: false, reason: 'UNAUTHORIZED' });

    expect(
      verifyAdminRequest({
        botToken: TEST_TOKEN,
        timestamp: String(NOW - 10 * 60),
        signature: signAdminRequest(TEST_TOKEN, String(NOW - 10 * 60), ADMIN_CHAT_ID, USER_ID, 'approve'),
        adminId: ADMIN_CHAT_ID,
        telegramId: USER_ID,
        decision: 'approve',
        nowSeconds: NOW,
      }),
    ).toMatchObject({ ok: false, reason: 'UNAUTHORIZED' });
  });

  it('approves and rejects pending sign-ups, and only accepts the admin id', async () => {
    const store = memoryStore();
    const initData = signedInitData({ is_premium: true });
    const created = await submitRegistration(initData, TEST_TOKEN, { fullName: 'Ada Lovelace', acknowledged: true, tonInput: 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }, store, new Date(NOW * 1000));
    expect(created.http).toBe(201);

    const forbidden = await decideRegistration(
      { telegramId: USER_ID, decision: 'approve', adminId: 1 },
      store,
      new Date(NOW * 1000),
    );
    expect(forbidden.http).toBe(403);

    const approved = await decideRegistration(
      { telegramId: USER_ID, decision: 'approve', adminId: ADMIN_CHAT_ID },
      store,
      new Date(NOW * 1000),
    );
    expect(approved.http).toBe(200);
    expect(approved.body.ok).toBe(true);
    if ('registration' in approved.body) {
      expect(approved.body.registration?.status).toBe('approved');
    }

    const again = await decideRegistration(
      { telegramId: USER_ID, decision: 'approve', adminId: ADMIN_CHAT_ID },
      store,
      new Date(NOW * 1000),
    );
    expect(again.http).toBe(200);

    const conflict = await decideRegistration(
      { telegramId: USER_ID, decision: 'reject', adminId: ADMIN_CHAT_ID },
      store,
      new Date(NOW * 1000),
    );
    expect(conflict.http).toBe(409);
  });
});
