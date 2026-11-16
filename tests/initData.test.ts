import { describe, expect, it } from 'vitest';
import {
  MSG_EXPIRED,
  MSG_INVALID_INIT,
  MSG_UNSIGNED,
  computeInitDataHash,
  validateInitData,
} from '../api/_lib/initData.js';
import {
  MSG_ALREADY_REGISTERED,
  MSG_ID_MISMATCH,
  MSG_NOT_PREMIUM,
  MSG_TERMS_REQUIRED,
} from '../api/_lib/registration.js';
import { memoryStore } from '../api/_lib/store.js';
import { lookupRegistration, submitRegistration } from '../api/_lib/register.js';

const TEST_TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const USER_ID = 424242424;
const NOW = 1_737_000_000;

type UserOpts = {
  id?: number;
  is_premium?: boolean;
  first_name?: string;
  username?: string;
};

function signedInitData(user: UserOpts = {}, extra: Record<string, string> = {}, authDate = NOW): string {
  const payload = {
    id: user.id ?? USER_ID,
    first_name: user.first_name ?? 'Ada',
    username: user.username ?? 'ada',
    language_code: 'en',
    ...(user.is_premium === true ? { is_premium: true } : {}),
  };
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
  const body = {
    fullName: 'Ada Lovelace',
    username: 'ada',
    telegramId: USER_ID,
    termsAccepted: true,
  };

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

  it('rejects a submitted ID that does not match initData user.id', async () => {
    const initData = signedInitData({ is_premium: true });
    const result = await submitRegistration(
      initData,
      TEST_TOKEN,
      { ...body, telegramId: USER_ID + 1 },
      memoryStore(),
      new Date(NOW * 1000),
    );
    expect(result.http).toBe(403);
    expect(result.body).toMatchObject({ ok: false, reason: 'ID_MISMATCH', message: MSG_ID_MISMATCH });
  });

  it('rejects registration when terms were not accepted', async () => {
    const initData = signedInitData({ is_premium: true });
    const result = await submitRegistration(
      initData,
      TEST_TOKEN,
      { ...body, termsAccepted: false },
      memoryStore(),
      new Date(NOW * 1000),
    );
    expect(result.http).toBe(400);
    expect(result.body).toMatchObject({ ok: false, reason: 'TERMS_REQUIRED', message: MSG_TERMS_REQUIRED });
  });

  it('registers a valid premium user once, then rejects a duplicate', async () => {
    const store = memoryStore();
    const initData = signedInitData({ is_premium: true });
    const first = await submitRegistration(initData, TEST_TOKEN, body, store, new Date(NOW * 1000));
    expect(first.http).toBe(201);
    expect(first.body.ok).toBe(true);
    if ('registration' in first.body) {
      expect(first.body.registration?.telegramId).toBe(USER_ID);
      expect(first.body.registration?.fullName).toBe('Ada Lovelace');
      expect(first.body.registration?.username).toBe('ada');
    }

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
});
