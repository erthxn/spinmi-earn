import { describe, expect, it } from 'vitest';
import { memoryStore } from '../api/_lib/store.js';
import { submitRegistration } from '../api/_lib/register.js';
import { updateWallet } from '../api/_lib/updateWallet.js';
import { formatTonLines } from '../api/_lib/notify.js';
import {
  looksLikeTonAddress,
  looksLikeTonInput,
  MSG_INVALID_TON,
  MSG_TON_UNRESOLVED,
  normalizeTonAddress,
  normalizeTonName,
  shortenWallet,
  toNonBounceableAddress,
  toRawTonAddress,
} from '../api/_lib/tonAddress.js';
import { resolveTonInput, type TonFetcher } from '../api/_lib/tonResolve.js';
import { computeInitDataHash } from '../api/_lib/initData.js';

const TEST_TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const USER_ID = 424242424;
const NOW = 1_737_000_000;
const FRIENDLY = 'EQ' + 'A'.repeat(46);
const RAW = '0:' + 'ab'.repeat(32);
const RAW_UPPER = '0:' + 'AB'.repeat(32);

function signedInitData(user: Record<string, unknown> = {}): string {
  const payload: Record<string, unknown> = {
    id: USER_ID,
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    language_code: 'en',
    is_premium: true,
    ...user,
  };
  const fields: Record<string, string> = {
    user: JSON.stringify(payload),
    auth_date: String(NOW),
    query_id: 'AAEAAATEST',
  };
  const dataCheckString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join('\n');
  const hash = computeInitDataHash(TEST_TOKEN, dataCheckString);
  return new URLSearchParams({ ...fields, hash }).toString();
}

const foundationFetcher: TonFetcher = async (url) => {
  if (String(url).includes('foundation.ton')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ wallet: { address: RAW } }),
    };
  }
  if (String(url).includes('alice.t.me')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ wallet: { address: FRIENDLY } }),
    };
  }
  return { ok: false, status: 404, json: async () => ({ error: 'dns: not resolved' }) };
};

describe('TON address and DNS name parsing', () => {
  it('accepts user-friendly and raw TON addresses', () => {
    expect(normalizeTonAddress(FRIENDLY)).toBe(FRIENDLY);
    expect(normalizeTonAddress(RAW_UPPER)).toBe(RAW);
    expect(looksLikeTonAddress('not-a-wallet')).toBe(false);
    expect(looksLikeTonInput(FRIENDLY)).toBe(true);
  });

  it('normalizes TON DNS names and t.me usernames', () => {
    expect(normalizeTonName('Foundation.TON')).toBe('foundation.ton');
    expect(normalizeTonName('alice.t.me')).toBe('alice.t.me');
    expect(normalizeTonName('https://t.me/alice')).toBe('alice.t.me');
    expect(normalizeTonName('t.me/alice')).toBe('alice.t.me');
    expect(normalizeTonName('@alice')).toBe('alice.t.me');
    expect(normalizeTonName('not a name')).toBeNull();
  });
});

describe('TON resolve', () => {
  it('returns a typed address without calling the resolver', async () => {
    const result = await resolveTonInput(FRIENDLY, async () => {
      throw new Error('should not fetch');
    });
    expect(result).toEqual({ ok: true, input: FRIENDLY, address: FRIENDLY, source: 'address' });
  });

  it('resolves a .ton name through the public DNS endpoint', async () => {
    const result = await resolveTonInput('foundation.ton', foundationFetcher);
    expect(result).toEqual({
      ok: true,
      input: 'foundation.ton',
      address: RAW,
      source: 'dns',
    });
  });

  it('maps a t.me username and resolves it', async () => {
    const result = await resolveTonInput('@alice', foundationFetcher);
    expect(result).toEqual({ ok: true, input: '@alice', address: FRIENDLY, source: 'dns' });
  });

  it('rejects names that do not resolve', async () => {
    const result = await resolveTonInput('missing.ton', foundationFetcher);
    expect(result).toEqual({ ok: false, reason: 'TON_UNRESOLVED', message: MSG_TON_UNRESOLVED });
  });

  it('rejects empty or invalid input', async () => {
    const result = await resolveTonInput('nope', foundationFetcher);
    expect(result).toEqual({ ok: false, reason: 'INVALID_TON', message: MSG_INVALID_TON });
  });
});

describe('registration and wallet update with TON input', () => {
  it('stores both the typed value and the resolved address', async () => {
    const store = memoryStore();
    const result = await submitRegistration(
      signedInitData(),
      TEST_TOKEN,
      { fullName: 'Ada Lovelace', acknowledged: true, tonInput: 'foundation.ton' },
      store,
      new Date(NOW * 1000),
      undefined,
      foundationFetcher,
    );
    expect(result.http).toBe(201);
    if ('registration' in result.body) {
      expect(result.body.registration?.tonInput).toBe('foundation.ton');
      expect(result.body.registration?.tonAddress).toBe(RAW);
    }
  });

  it('rejects a sign-up when the DNS name does not resolve', async () => {
    const result = await submitRegistration(
      signedInitData(),
      TEST_TOKEN,
      { fullName: 'Ada Lovelace', acknowledged: true, tonInput: 'missing.ton' },
      memoryStore(),
      new Date(NOW * 1000),
      undefined,
      foundationFetcher,
    );
    expect(result.http).toBe(400);
    expect(result.body).toMatchObject({ ok: false, reason: 'TON_UNRESOLVED', message: MSG_TON_UNRESOLVED });
  });

  it('updates a saved wallet and logs the change', async () => {
    const store = memoryStore();
    const created = await submitRegistration(
      signedInitData(),
      TEST_TOKEN,
      { fullName: 'Ada Lovelace', acknowledged: true, tonInput: FRIENDLY },
      store,
      new Date(NOW * 1000),
    );
    expect(created.http).toBe(201);
    const actions: unknown[] = [];
    const original = store.logAdminAction.bind(store);
    store.logAdminAction = async (entry) => {
      actions.push(entry);
      await original(entry);
    };
    const updated = await updateWallet(
      signedInitData(),
      TEST_TOKEN,
      { tonInput: 'foundation.ton' },
      store,
      new Date(NOW * 1000),
      foundationFetcher,
    );
    expect(updated.http).toBe(200);
    if ('registration' in updated.body) {
      expect(updated.body.registration?.tonInput).toBe('foundation.ton');
      expect(updated.body.registration?.tonAddress).toBe(RAW);
    }
    expect(actions).toEqual([
      expect.objectContaining({
        action: 'ton-address-update',
        telegramId: USER_ID,
        payload: {
          previousInput: FRIENDLY,
          previousAddress: FRIENDLY,
          nextInput: 'foundation.ton',
          nextAddress: RAW,
        },
      }),
    ]);
  });
});

describe('admin display of both TON fields', () => {
  it('shows the resolved address and the typed name when they differ', () => {
    const lines = formatTonLines({ tonInput: 'foundation.ton', tonAddress: RAW });
    const friendly = toNonBounceableAddress(RAW)!;
    expect(lines.join('\n')).toContain(friendly);
    expect(lines.join('\n')).not.toContain(RAW);
    expect(lines.join('\n')).toContain('foundation.ton');
  });

  it('converts raw and bounceable addresses to non-bounceable UQ form', () => {
    const raw = '0:83dfd552e63729b472fcbcc8c45ebcc6691702558b68ec7527e1ba403a0f31a8';
    const bounceable = 'EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N';
    const expected = 'UQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqEBI';
    expect(toNonBounceableAddress(raw)).toBe(expected);
    expect(toNonBounceableAddress(bounceable)).toBe(expected);
    expect(toNonBounceableAddress(expected)).toBe(expected);
    expect(toRawTonAddress(expected)).toBe(raw);
    expect(toRawTonAddress(bounceable)).toBe(raw);
  });
});

describe('shortenWallet', () => {
  it('shortens a UQ address as UQCD39…8xqEBI', () => {
    const full = 'UQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqEBI';
    expect(shortenWallet(full)).toBe('UQCD39…8xqEBI');
  });
});
