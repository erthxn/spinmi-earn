import { describe, expect, it } from 'vitest';
import { formatPayoutRef, parsePayoutRef } from '../api/_lib/payoutRef.js';
import { createPayout, decidePayout } from '../api/_lib/payouts.js';
import { payoutsCsv, registrationsCsv } from '../api/_lib/csv.js';
import { ADMIN_CHAT_ID } from '../api/_lib/adminAuth.js';
import { memoryStore } from '../api/_lib/store.js';

describe('payout reference IDs', () => {
  it('formats a Postgres sequence value as SME-00001', () => {
    expect(formatPayoutRef(1)).toBe('SME-00001');
    expect(formatPayoutRef(2)).toBe('SME-00002');
    expect(formatPayoutRef(12)).toBe('SME-00012');
    expect(formatPayoutRef(100000)).toBe('SME-100000');
  });

  it('parses padded and short forms, and rejects zero', () => {
    expect(parsePayoutRef('SME-00002')).toBe('SME-00002');
    expect(parsePayoutRef('sme-2')).toBe('SME-00002');
    expect(parsePayoutRef('SME-00000')).toBeNull();
    expect(parsePayoutRef('PAY-00001')).toBeNull();
  });
});

describe('payout flow and stats', () => {
  async function seeded() {
    const store = memoryStore();
    await store.create({
      telegramId: 424242424,
      fullName: 'Ada Lovelace',
      username: 'ada',
      tgUsername: 'ada',
      isPremium: true,
      status: 'approved',
      acceptedAt: '2026-11-16T14:20:00.000Z',
      acknowledgedAt: '2026-11-16T14:20:00.000Z',
      tonInput: 'foundation.ton',
      tonAddress: '0:abababababababababababababababababababababababababababababababab',
    });
    return store;
  }

  it('assigns unique never-reused references in sequence', async () => {
    const store = await seeded();
    const first = await createPayout(store, { adminId: ADMIN_CHAT_ID, telegramId: 424242424, amount: '10' });
    const second = await createPayout(store, { adminId: ADMIN_CHAT_ID, telegramId: 424242424, amount: 15.5, note: 'batch 2' });
    expect(first.http).toBe(201);
    expect(second.http).toBe(201);
    const a = (first.body.payout as { ref: string; id: number }).ref;
    const b = (second.body.payout as { ref: string }).ref;
    expect(a).toBe('SME-00001');
    expect(b).toBe('SME-00002');
    expect(a).not.toBe(b);
  });

  it('approves a payout as paid and looks it up by public ref', async () => {
    const store = await seeded();
    const created = await createPayout(store, { adminId: ADMIN_CHAT_ID, telegramId: 424242424, amount: '25.00' });
    const payout = created.body.payout as { id: number; ref: string };
    const decided = await decidePayout(store, { adminId: ADMIN_CHAT_ID, ref: 'SME-00001', decision: 'approve' });
    expect(decided.http).toBe(200);
    expect(decided.body.payout).toMatchObject({ ref: 'SME-00001', status: 'approved' });
    const paid = await decidePayout(store, { adminId: ADMIN_CHAT_ID, ref: 'SME-00001', decision: 'paid' });
    expect(paid.body.payout).toMatchObject({ ref: 'SME-00001', status: 'paid' });
    const found = await store.getPayoutByRef('SME-00001');
    expect(found?.id).toBe(payout.id);
    expect(found?.status).toBe('paid');
  });

  it('records stats and includes the ref in the payouts CSV', async () => {
    const store = await seeded();
    await createPayout(store, { adminId: ADMIN_CHAT_ID, telegramId: 424242424, amount: '25' });
    await createPayout(store, { adminId: ADMIN_CHAT_ID, telegramId: 424242424, amount: '10' });
    await decidePayout(store, { adminId: ADMIN_CHAT_ID, ref: 'SME-00001', decision: 'paid' });
    await decidePayout(store, { adminId: ADMIN_CHAT_ID, ref: 'sme-2', decision: 'decline' });
    const stats = await store.stats();
    expect(stats.members).toMatchObject({ approved: 1, pending: 0, rejected: 0, total: 1 });
    expect(stats.payouts.paid).toMatchObject({ count: 1, amount: '25.00' });
    expect(stats.payouts.declined).toMatchObject({ count: 1, amount: '10.00' });
    expect(stats.payouts.pending).toMatchObject({ count: 0, amount: '0.00' });
    const membersList = await store.listRegistrations();
    const csv = payoutsCsv(await store.listPayouts(), membersList);
    expect(csv).toContain('ref,id,telegram_id,amount,currency,status');
    expect(csv).toContain('ton_input,ton_address');
    expect(csv).toContain('SME-00001');
    expect(csv).toContain('SME-00002');
    expect(csv).toContain('foundation.ton');
    expect(csv).toContain('0:abababababababababababababababababababababababababababababababab');
    const members = registrationsCsv(membersList);
    expect(members).toContain('424242424');
    expect(members).toContain('Ada Lovelace');
    expect(members).toContain('ton_input,ton_address');
    expect(members).toContain('foundation.ton');
  });

  it('rejects payouts from anyone but the admin', async () => {
    const store = await seeded();
    const result = await createPayout(store, { adminId: 1, telegramId: 424242424, amount: '5' });
    expect(result.http).toBe(403);
  });
});
