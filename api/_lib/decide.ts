import { ADMIN_CHAT_ID } from './adminAuth.js';
import type { Registration, RegistrationStatus } from './registration.js';
import type { DataStore, RegistrationStore } from './store.js';

export type DecideBody = {
  telegramId?: number | string;
  decision?: string;
  adminId?: number | string;
};

function asId(value: number | string | undefined): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value);
    return parsed > 0 ? parsed : null;
  }
  return null;
}

export async function decideRegistration(
  body: DecideBody,
  store: RegistrationStore | DataStore,
  now: Date = new Date(),
) {
  const adminId = asId(body.adminId);
  const telegramId = asId(body.telegramId);
  const decision = typeof body.decision === 'string' ? body.decision.trim() : '';

  if (adminId !== ADMIN_CHAT_ID) {
    return {
      http: 403 as const,
      body: { ok: false, reason: 'FORBIDDEN', message: 'Only the designated admin can decide sign-ups.' },
    };
  }
  if (decision !== 'approve' && decision !== 'reject') {
    return {
      http: 400 as const,
      body: { ok: false, reason: 'INVALID_DECISION', message: 'Decision must be approve or reject.' },
    };
  }
  if (telegramId === null) {
    return {
      http: 400 as const,
      body: { ok: false, reason: 'INVALID_ID', message: 'A valid Telegram ID is required.' },
    };
  }

  const existing = await store.get(telegramId);
  if (!existing) {
    return {
      http: 404 as const,
      body: { ok: false, reason: 'NOT_FOUND', message: 'No sign-up was found for that Telegram ID.' },
    };
  }

  const nextStatus: RegistrationStatus = decision === 'approve' ? 'approved' : 'rejected';
  if (existing.status === nextStatus) {
    return { http: 200 as const, body: { ok: true, registration: existing, alreadyDecided: true } };
  }
  if (existing.status === 'approved' || existing.status === 'rejected') {
    return {
      http: 409 as const,
      body: {
        ok: false,
        reason: 'ALREADY_DECIDED',
        message: `This sign-up has already been ${existing.status}.`,
        registration: existing,
      },
    };
  }

  const registration = await store.update(telegramId, {
    status: nextStatus,
    decidedAt: now.toISOString(),
    decidedBy: adminId,
  });
  if ('logAdminAction' in store) {
    await store.logAdminAction({
      adminId,
      action: `registration-${nextStatus}`,
      telegramId,
      payload: { status: nextStatus },
    });
  }
  return { http: 200 as const, body: { ok: true, registration: registration as Registration } };
}

