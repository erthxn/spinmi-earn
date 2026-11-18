import { describe, expect, it } from 'vitest';
import { computeInitDataHash } from '../api/_lib/initData.js';
import { decideRegistration } from '../api/_lib/decide.js';
import { decidePayout } from '../api/_lib/payouts.js';
import { memoryStore } from '../api/_lib/store.js';
import { submitMemberWork } from '../api/_lib/submitWork.js';
import { ADMIN_CHAT_ID } from '../api/_lib/adminAuth.js';
import {
  allocateTag,
  baseTag,
  lookupMarketCap,
  normalizeCreationLink,
  normalizeGroupLink,
  SPIN_TASK_ID,
} from '../api/_lib/spinTask.js';
import type { Registration } from '../api/_lib/registration.js';

const TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const NOW = 1_737_000_000;

function initData(id: number, username: string): string {
  const fields: Record<string, string> = {
    user: JSON.stringify({ id, first_name: username, username, is_premium: true }),
    auth_date: String(NOW),
    query_id: 'AAEAAATEST',
  };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  return new URLSearchParams({ ...fields, hash: computeInitDataHash(TOKEN, check) }).toString();
}

function reg(id: number, username: string, status: Registration['status'] = 'pending'): Registration {
  return {
    telegramId: id,
    fullName: username,
    username,
    tgUsername: username,
    isPremium: true,
    status,
    acceptedAt: '2026-11-18T10:00:00.000Z',
    acknowledgedAt: '2026-11-18T10:00:00.000Z',
    tonInput: '',
    tonAddress: '',
  };
}

const richCap = async () => ({ pairs: [{ chainId: 'solana', url: 'https://dexscreener.com/solana/abc', marketCap: 54321, baseToken: { symbol: 'PEPE' } }] });
const poorCap = async () => ({ pairs: [{ chainId: 'solana', marketCap: 9000 }] });
const downCap = async () => {
  throw new Error('HTTP 503');
};

describe('tags', () => {
  it('derives a short uppercase tag', () => {
    expect(baseTag('Trenching 2000 X')).toBe('TREN');
    expect(baseTag('ab')).toBe('ABX');
    expect(baseTag('😀')).toBe('SPIN');
  });

  it('never reuses a tag across users', async () => {
    const store = memoryStore();
    const seen = new Set<string>();
    for (let i = 1; i <= 120; i += 1) {
      const tag = await allocateTag({ telegramId: i, tgUsername: 'trenching' }, (t, id) => store.claimTag(t, id));
      expect(seen.has(tag)).toBe(false);
      seen.add(tag);
    }
    expect(seen.has('TREN')).toBe(true);
    expect(seen.has('TREN2')).toBe(true);
    // Same user asking again keeps their tag.
    expect(await store.claimTag('TREN', 1)).toBe(true);
    expect(await store.claimTag('TREN', 2)).toBe(false);
  });
});

describe('link normalization', () => {
  it('maps group link variants to one key', () => {
    const key = 't.me/pepecoin';
    for (const v of ['https://t.me/PepeCoin', 't.me/pepecoin/', 'http://telegram.me/pepecoin?x=1', 'https://t.me/pepecoin/123', 'https://www.t.me/s/pepecoin']) {
      expect(normalizeGroupLink(v)).toBe(key);
    }
    expect(normalizeGroupLink('https://example.com/pepecoin')).toBeNull();
  });
  it('normalizes creation links', () => {
    expect(normalizeCreationLink('https://T.me/addemoji/Spin_ABC/?ref=1#x')).toBe('t.me/addemoji/spin_abc');
    expect(normalizeCreationLink('not a link')).toBeNull();
  });
});

describe('market cap lookup', () => {
  it('reads the best pair from DexScreener', async () => {
    const r = await lookupMarketCap('https://dexscreener.com/solana/abc', richCap);
    expect(r).toMatchObject({ checked: true, marketCapUsd: 54321 });
  });
  it('reports failures without throwing', async () => {
    const r = await lookupMarketCap('So11111111111111111111111111111111111111112', downCap);
    expect(r.checked).toBe(false);
  });
});

describe('approval with download coins, tags, and decline reasons', () => {
  it('credits coins and assigns a unique tag on approval', async () => {
    const store = memoryStore([reg(1, 'trenching'), reg(2, 'TrenchKing')]);
    const a = await decideRegistration({ telegramId: 1, decision: 'approve', adminId: ADMIN_CHAT_ID, downloadCoins: 50 }, store);
    const b = await decideRegistration({ telegramId: 2, decision: 'approve', adminId: ADMIN_CHAT_ID, downloadCoins: '10' }, store);
    expect(a.body.ok).toBe(true);
    const ra = (a.body as { registration: Registration }).registration;
    const rb = (b.body as { registration: Registration }).registration;
    expect(ra.downloadCoins).toBe(50);
    expect(ra.tag).toBe('TREN');
    expect(rb.tag).toBe('TREN2');
    expect(rb.downloadCoins).toBe(10);
  });
  it('rejects bad coin amounts', async () => {
    const store = memoryStore([reg(1, 'x')]);
    const r = await decideRegistration({ telegramId: 1, decision: 'approve', adminId: ADMIN_CHAT_ID, downloadCoins: '-3' }, store);
    expect(r.body.ok).toBe(false);
    expect(r.body.reason).toBe('INVALID_COINS');
  });
  it('stores a decline reason', async () => {
    const store = memoryStore([reg(1, 'x')]);
    const r = await decideRegistration({ telegramId: 1, decision: 'reject', adminId: ADMIN_CHAT_ID, reason: '  Not Premium long enough ' }, store);
    expect((r.body as { registration: Registration }).registration.decisionReason).toBe('Not Premium long enough');
  });
});

describe('spin emoji submissions', () => {
  const body = {
    taskId: SPIN_TASK_ID,
    creationLink: 'https://t.me/addemoji/spin_pepe_tren',
    buybotLink: 'https://t.me/pepecoin/1234',
    coinName: 'PEPE',
    dexLink: 'https://dexscreener.com/solana/abc',
  };
  const at = new Date(NOW * 1000);

  it('accepts, records market cap and tag, then rejects duplicate group links from anyone', async () => {
    const store = memoryStore([reg(1, 'trenching', 'approved'), reg(2, 'other', 'approved')]);
    const first = await submitMemberWork(initData(1, 'trenching'), TOKEN, body, store, at, undefined, undefined, { fetcher: richCap });
    expect(first.http).toBe(201);
    const payout = (first.body as { payout: { amount: string; details: Record<string, unknown> } }).payout;
    expect(payout.amount).toBe('1.99');
    expect(payout.details.marketCapUsd).toBe(54321);
    expect(payout.details.tag).toBe('TREN');

    const copy = await submitMemberWork(
      initData(2, 'other'),
      TOKEN,
      { ...body, creationLink: 'https://t.me/addemoji/other_one', buybotLink: 'telegram.me/PEPECOIN/55' },
      store,
      at,
      undefined,
      undefined,
      { fetcher: richCap },
    );
    expect(copy.http).toBe(409);
    expect(copy.body.reason).toBe('DUPLICATE_GROUP_LINK');

    const sameCreation = await submitMemberWork(
      initData(2, 'other'),
      TOKEN,
      { ...body, buybotLink: 'https://t.me/dogecoin/77' },
      store,
      at,
      undefined,
      undefined,
      { fetcher: richCap },
    );
    expect(sameCreation.body.reason).toBe('DUPLICATE_CREATION_LINK');
    // The failed attempt must not burn the dogecoin group link.
    expect(await store.hasLink('group:t.me/dogecoin')).toBe(false);
  });

  it('rejects coins under 20K market cap', async () => {
    const store = memoryStore([reg(1, 'trenching', 'approved')]);
    const r = await submitMemberWork(initData(1, 'trenching'), TOKEN, body, store, at, undefined, undefined, { fetcher: poorCap });
    expect(r.body.reason).toBe('MARKET_CAP_TOO_LOW');
    expect(await store.hasLink('group:t.me/pepecoin')).toBe(false);
  });

  it('accepts for admin review when DexScreener is unreachable', async () => {
    const store = memoryStore([reg(1, 'trenching', 'approved')]);
    const r = await submitMemberWork(initData(1, 'trenching'), TOKEN, body, store, at, undefined, undefined, { fetcher: downCap });
    expect(r.http).toBe(201);
    expect((r.body as { payout: { details: Record<string, unknown> } }).payout.details.marketCapChecked).toBe(false);
  });

  it('stores a payout decline reason', async () => {
    const store = memoryStore([reg(1, 'trenching', 'approved')]);
    const r = await submitMemberWork(initData(1, 'trenching'), TOKEN, body, store, at, undefined, undefined, { fetcher: richCap });
    const id = (r.body as { payout: { id: number } }).payout.id;
    const d = await decidePayout(store, { adminId: ADMIN_CHAT_ID, payoutId: id, decision: 'decline', reason: 'Tag missing' });
    expect((d.body as { payout: { decisionReason: string } }).payout.decisionReason).toBe('Tag missing');
  });

  it('wipes everything', async () => {
    const store = memoryStore([reg(1, 'trenching', 'approved')]);
    await submitMemberWork(initData(1, 'trenching'), TOKEN, body, store, at, undefined, undefined, { fetcher: richCap });
    const counts = await store.wipeAll();
    expect(counts.registrations).toBe(1);
    expect(await store.listRegistrations()).toHaveLength(0);
    expect(await store.listPayouts()).toHaveLength(0);
    expect(await store.hasLink('group:t.me/pepecoin')).toBe(false);
  });
});
