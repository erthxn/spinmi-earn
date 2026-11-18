import { isAdmin } from './adminAuth.js';
import type { Registration, RegistrationStatus } from './registration.js';
import type { DataStore } from './store.js';
import { allocateTag } from './spinTask.js';

export type DecideBody = {
  telegramId?: number | string;
  decision?: string;
  adminId?: number | string;
  /** Download coins to credit on approval (whole number, 0 or more). */
  downloadCoins?: number | string;
  /** Optional reason sent to the user on rejection. */
  reason?: string;
};

export const MAX_DOWNLOAD_COINS = 1_000_000;

export function parseDownloadCoins(value: number | string | undefined): number | null {
  if (value === undefined || value === null || value === '') return 0;
  const raw = typeof value === 'number' ? value : Number(String(value).trim().replace(/,/g, ''));
  if (!Number.isInteger(raw) || raw < 0 || raw > MAX_DOWNLOAD_COINS) return null;
  return raw;
}

export function cleanReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 500);
}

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
  store: DataStore,
  now: Date = new Date(),
) {
  const adminId = asId(body.adminId);
  const telegramId = asId(body.telegramId);
  const decision = typeof body.decision === 'string' ? body.decision.trim() : '';

  if (adminId === null || !isAdmin(adminId)) {
    return {
      http: 403 as const,
      body: { ok: false, reason: 'FORBIDDEN', message: 'Only a SpinMi Earn admin can decide sign-ups.' },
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

  const coins = decision === 'approve' ? parseDownloadCoins(body.downloadCoins) : 0;
  if (decision === 'approve' && coins === null) {
    return {
      http: 400 as const,
      body: {
        ok: false,
        reason: 'INVALID_COINS',
        message: `Download coins must be a whole number from 0 to ${MAX_DOWNLOAD_COINS}.`,
      },
    };
  }
  const reason = decision === 'reject' ? cleanReason(body.reason) : null;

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

  let tag = existing.tag ?? null;
  if (nextStatus === 'approved' && !tag) {
    tag = await allocateTag(existing, (t, id) => store.claimTag(t, id));
  }
  const registration = await store.update(telegramId, {
    status: nextStatus,
    decidedAt: now.toISOString(),
    decidedBy: adminId,
    tag,
    downloadCoins: (existing.downloadCoins ?? 0) + (coins ?? 0),
    decisionReason: reason,
  });
  await store.logAdminAction({
    adminId,
    action: `registration-${nextStatus}`,
    telegramId,
    payload: { status: nextStatus, downloadCoins: coins ?? 0, tag, reason },
  });
  return {
    http: 200 as const,
    body: { ok: true, registration: registration as Registration, downloadCoinsAdded: coins ?? 0 },
  };
}
