import { ADMIN_CHAT_ID } from './adminAuth.js';
import { money, type DataStore, type Payout } from './models.js';
import { parsePayoutRef } from './payoutRef.js';
import { cleanReason } from './decide.js';

export type PayoutDecision = 'approve' | 'paid' | 'decline';

export function parseAmount(value: string | number | undefined): string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return money(value);
  }
  if (!value) return null;
  const raw = String(value).trim().replace(/^[\$£€]/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return money(amount);
}

export function parseCurrency(value: string | undefined): string {
  const raw = (value || 'USD').trim().toUpperCase();
  return /^[A-Z]{3,5}$/.test(raw) ? raw : 'USD';
}

export async function createPayout(store: DataStore, input: {
  adminId: number;
  telegramId: number;
  amount: string | number;
  currency?: string;
  note?: string | null;
}): Promise<{ http: 201 | 400 | 403 | 404; body: Record<string, unknown> }> {
  if (input.adminId !== ADMIN_CHAT_ID) {
    return { http: 403, body: { ok: false, reason: 'FORBIDDEN', message: 'Only the designated admin can record payouts.' } };
  }
  const amount = parseAmount(input.amount);
  if (!amount) {
    return { http: 400, body: { ok: false, reason: 'INVALID_AMOUNT', message: 'Enter a payout amount greater than zero.' } };
  }
  const member = await store.get(input.telegramId);
  if (!member) {
    return { http: 404, body: { ok: false, reason: 'NOT_FOUND', message: 'No registration was found for that Telegram ID.' } };
  }
  try {
    const payout = await store.createPayout({
      telegramId: input.telegramId,
      amount,
      currency: parseCurrency(input.currency),
      note: input.note ?? null,
    });
    await store.logAdminAction({
      adminId: input.adminId,
      action: 'payout-create',
      telegramId: input.telegramId,
      payload: { ref: payout.ref, amount: payout.amount, currency: payout.currency },
    });
    return { http: 201, body: { ok: true, payout, registration: member } };
  } catch (error) {
    const message = error instanceof Error && error.message === 'NOT_FOUND'
      ? 'No registration was found for that Telegram ID.'
      : 'Could not record the payout.';
    return { http: 404, body: { ok: false, reason: 'NOT_FOUND', message } };
  }
}

export async function findPayout(store: DataStore, input: { payoutId?: number | string; ref?: string }): Promise<Payout | null> {
  const ref = parsePayoutRef(input.ref) || (typeof input.payoutId === 'string' ? parsePayoutRef(input.payoutId) : null);
  if (ref) return store.getPayoutByRef(ref);
  const id = typeof input.payoutId === 'number' ? input.payoutId : Number(input.payoutId);
  if (Number.isInteger(id) && id > 0) return store.getPayoutById(id);
  return null;
}

export function normalizePayoutDecision(value: string | undefined): 'approved' | 'paid' | 'declined' | null {
  const raw = (value || '').trim().toLowerCase();
  if (raw === 'approve' || raw === 'approved' || raw === 'ok') return 'approved';
  if (raw === 'paid') return 'paid';
  if (raw === 'decline' || raw === 'declined' || raw === 'reject' || raw === 'rejected' || raw === 'no') return 'declined';
  return null;
}

export async function decidePayout(store: DataStore, input: {
  adminId: number;
  payoutId?: number | string;
  ref?: string;
  decision: string;
  reason?: string | null;
  now?: Date;
}): Promise<{ http: 200 | 400 | 403 | 404 | 409; body: Record<string, unknown> }> {
  if (input.adminId !== ADMIN_CHAT_ID) {
    return { http: 403, body: { ok: false, reason: 'FORBIDDEN', message: 'Only the designated admin can decide payouts.' } };
  }
  const status = normalizePayoutDecision(input.decision);
  if (!status) {
    return { http: 400, body: { ok: false, reason: 'INVALID_DECISION', message: 'Decision must be approve, paid, or decline.' } };
  }
  const existing = await findPayout(store, input);
  if (!existing) {
    return { http: 404, body: { ok: false, reason: 'NOT_FOUND', message: 'No payout was found for that reference.' } };
  }
  if (existing.status === status) {
    return { http: 200, body: { ok: true, payout: existing, alreadyDecided: true } };
  }
  if (existing.status === 'paid' || existing.status === 'declined') {
    return {
      http: 409,
      body: {
        ok: false,
        reason: 'ALREADY_DECIDED',
        message: `Payout ${existing.ref} has already been ${existing.status}.`,
        payout: existing,
      },
    };
  }
  const payout = await store.updatePayout(existing.id, {
    status,
    decidedAt: (input.now ?? new Date()).toISOString(),
    decidedBy: input.adminId,
    decisionReason: status === 'declined' ? cleanReason(input.reason) : null,
  });
  await store.logAdminAction({
    adminId: input.adminId,
    action: `payout-${status}`,
    telegramId: existing.telegramId,
    payload: { ref: existing.ref, id: existing.id, status, reason: status === 'declined' ? cleanReason(input.reason) : null },
  });
  return { http: 200, body: { ok: true, payout } };
}
