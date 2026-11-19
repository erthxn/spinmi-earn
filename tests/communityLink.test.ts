import { describe, expect, it } from 'vitest';
import { computeInitDataHash } from '../api/_lib/initData.js';
import { MSG_COMMUNITY_LINK, normalizeCommunityLink } from '../api/_lib/communityLink.js';
import { payoutsCsv } from '../api/_lib/csv.js';
import { formatAdminPayoutMessage } from '../api/_lib/notify.js';
import { memoryStore } from '../api/_lib/store.js';
import { submitMemberWork } from '../api/_lib/submitWork.js';
import type { Payout } from '../api/_lib/models.js';
import type { Registration } from '../api/_lib/registration.js';

const TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const now = new Date('2026-11-19T08:00:00Z');

function initData(id: number): string {
  const p = new URLSearchParams({
    auth_date: String(Math.floor(now.getTime() / 1000)),
    user: JSON.stringify({ id, first_name: 'Ada', username: `ada${id}`, is_premium: true }),
  });
  const dcs = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  p.set('hash', computeInitDataHash(TOKEN, dcs));
  return p.toString();
}

function member(id: number): Registration {
  return {
    telegramId: id, fullName: 'Ada', username: `ada${id}`, tgUsername: `ada${id}`, isPremium: true, status: 'approved',
    acceptedAt: '2026-11-18T10:00:00.000Z', acknowledgedAt: '2026-11-18T10:00:00.000Z', tonInput: '', tonAddress: '',
  } as Registration;
}

describe('group or channel link validator', () => {
  it.each([
    ['t.me/yourgroup', 't.me/yourgroup'],
    ['t.me/+XXXX', 't.me/+XXXX'],
    ['t.me/joinchat/XXXX', 't.me/+XXXX'],
    ['t.me/abc', 't.me/abc'],
    ['https://t.me/YourGroup', 't.me/yourgroup'],
    ['http://t.me/pepe_coin', 't.me/pepe_coin'],
    ['telegram.me/pepecoin', 't.me/pepecoin'],
    ['https://telegram.me/pepecoin/', 't.me/pepecoin'],
    ['  t.me/pepecoin  ', 't.me/pepecoin'],
    ['t.me/+AbCdEfGhIjK123', 't.me/+AbCdEfGhIjK123'],
    ['https://t.me/+AbCdEfGhIjK123', 't.me/+AbCdEfGhIjK123'],
    ['t.me/joinchat/AbCdEfGhIjK123', 't.me/+AbCdEfGhIjK123'],
    ['https://telegram.me/joinchat/AbCdEfGhIjK123', 't.me/+AbCdEfGhIjK123'],
  ])('accepts %s', (input, canonical) => {
    expect(normalizeCommunityLink(input)).toBe(canonical);
  });

  it.each([
    '', '   ', undefined, 'pepecoin', '@pepecoin', 'https://example.com/pepecoin', 'https://t.me.evil.com/pepecoin',
    't.me/c/4227694911/55053', 't.me/pepecoin/1234', 't.me/c/4227694911', 't.me/123', 't.me/addemoji/spin_pepe',
    't.me/+', 't.me/joinchat/', 't.me/pepecoin?start=1', 'javascript:alert(1)', 'tg://resolve?domain=pepecoin', 't.me/pepe coin',
  ])('rejects %s', (input) => {
    expect(normalizeCommunityLink(input)).toBeNull();
  });
});

describe('submit endpoint and admin views', () => {
  const body = {
    taskId: 'spin-emoji-buybot',
    buybotLink: 'https://t.me/c/4227694911/55053',
    creationLink: 'https://t.me/addemoji/spin_pepe_ada',
  };

  it('fails without the field, and with a bad link, with the clear message', async () => {
    const store = memoryStore([member(1)]);
    for (const communityLink of [undefined, '', 'https://example.com/x', 't.me/c/4227694911/55053']) {
      const r = await submitMemberWork(initData(1), TOKEN, { ...body, communityLink }, store, now);
      expect(r.http).toBe(400);
      expect(r.body.reason).toBe('INVALID_COMMUNITY_LINK');
      expect(r.body.message).toBe(MSG_COMMUNITY_LINK);
    }
    expect(await store.listPayouts()).toHaveLength(0);
    expect(await store.hasLink('group:t.me/c/4227694911')).toBe(false);
  });

  it('stores the link and shows it on the admin card and in the payouts CSV', async () => {
    const store = memoryStore([member(1)]);
    const r = await submitMemberWork(initData(1), TOKEN, { ...body, communityLink: ' https://t.me/+AbCdEfGhIjK123 ' }, store, now);
    expect(r.http).toBe(201);
    const payout = (r.body as { payout: Payout }).payout;
    expect(payout.details?.communityLink).toBe('t.me/+AbCdEfGhIjK123');

    const card = formatAdminPayoutMessage(payout, member(1));
    expect(card).toContain('Group: t.me/c/4227694911');
    expect(card).toContain('Group/channel link: t.me/+AbCdEfGhIjK123');

    const csv = payoutsCsv(await store.listPayouts(), [member(1)]);
    const [header, row] = csv.trim().split('\n');
    const cols = header.split(',');
    const values = row.split(',');
    expect(values[cols.indexOf('group_channel_link')]).toBe('t.me/+AbCdEfGhIjK123');
    expect(values[cols.indexOf('group')]).toBe('t.me/c/4227694911');
  });

  it('accepts each link type end to end', async () => {
    const links = ['t.me/pepecoin', 'https://t.me/pepecoin', 'telegram.me/pepecoin', 't.me/+AbCdEfGhIjK123', 't.me/joinchat/AbCdEfGhIjK123'];
    for (const [i, communityLink] of links.entries()) {
      const store = memoryStore([member(1)]);
      const r = await submitMemberWork(initData(1), TOKEN, { ...body, buybotLink: `https://t.me/c/42${i}/1`, communityLink }, store, now);
      expect(r.http, communityLink).toBe(201);
    }
  });
});
