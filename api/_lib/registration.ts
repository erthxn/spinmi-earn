import { toNonBounceableAddress } from './tonAddress.js';

export const REASON_OK = 'OK';
export const REASON_NOT_PREMIUM = 'NOT_PREMIUM';
export const REASON_ALREADY_REGISTERED = 'ALREADY_REGISTERED';
export const REASON_INVALID_NAME = 'INVALID_NAME';
export const REASON_ACK_REQUIRED = 'ACK_REQUIRED';

export const MSG_NOT_PREMIUM =
  'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.';
export const MSG_ALREADY_REGISTERED =
  'This Telegram account is already registered for SpinMi Earn. One registration is allowed per Telegram ID.';
export const MSG_INVALID_NAME =
  'Please enter your name (1 to 64 characters).';
export const MSG_ACK_REQUIRED =
  'Please confirm that you understand and agree before you sign up.';

function stripControls(text: string): string {
  let cleaned = '';
  for (const char of text) {
    if (!/\p{Cc}/u.test(char)) cleaned += char;
  }
  return cleaned;
}

function visibleLength(text: string): number {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
  }
  return [...text].length;
}

export type Decision = {
  allowed: boolean;
  reason: string;
  message: string;
};

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export type Registration = {
  telegramId: number;
  fullName: string;
  username: string;
  tgUsername: string | null;
  isPremium: boolean;
  status: RegistrationStatus;
  acceptedAt: string;
  acknowledgedAt: string;
  decidedAt?: string | null;
  decidedBy?: number | null;
  createdAt?: string;
  tonInput: string;
  tonAddress: string;
  tonAddressFriendly?: string;
  /** Unique member tag, e.g. TREN. Assigned on approval. */
  tag?: string | null;
  /** Download coins credited to the member's Spin Me bots balance. */
  downloadCoins?: number;
  /** Optional admin reason sent with a decline. */
  decisionReason?: string | null;
};

export function normalizeName(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const trimmed = stripControls(text).trim();
  const length = visibleLength(trimmed);
  if (length < 1 || length > 64) return null;
  return trimmed;
}

export function isPremiumFlag(flag: boolean | null | undefined): boolean {
  return flag === true;
}

export function normalizeRegistration(record: Registration): Registration {
  return {
    ...record,
    username: record.username ?? '',
    status: record.status ?? 'pending',
    acknowledgedAt: record.acknowledgedAt ?? record.acceptedAt,
    decidedAt: record.decidedAt ?? null,
    decidedBy: record.decidedBy ?? null,
    createdAt: record.createdAt ?? record.acceptedAt,
    tonInput: record.tonInput ?? '',
    tonAddress: record.tonAddress ?? '',
    tonAddressFriendly: toNonBounceableAddress(record.tonAddress) || record.tonAddress || '',
    tag: record.tag ? String(record.tag).toUpperCase() : null,
    downloadCoins: Math.max(0, Math.floor(Number(record.downloadCoins ?? 0) || 0)),
    decisionReason: record.decisionReason ?? null,
  };
}

export function evaluateRegistration(input: {
  isPremiumFlag: boolean | null | undefined;
  alreadyRegistered: boolean;
  fullName: string | null;
  acknowledged: boolean;
}): Decision {
  if (!isPremiumFlag(input.isPremiumFlag)) {
    return { allowed: false, reason: REASON_NOT_PREMIUM, message: MSG_NOT_PREMIUM };
  }
  if (!input.fullName) {
    return { allowed: false, reason: REASON_INVALID_NAME, message: MSG_INVALID_NAME };
  }
  if (input.alreadyRegistered) {
    return { allowed: false, reason: REASON_ALREADY_REGISTERED, message: MSG_ALREADY_REGISTERED };
  }
  if (!input.acknowledged) {
    return { allowed: false, reason: REASON_ACK_REQUIRED, message: MSG_ACK_REQUIRED };
  }
  return { allowed: true, reason: REASON_OK, message: '' };
}

export function publicUser(user: {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  is_premium?: boolean;
}) {
  return {
    id: user.id,
    firstName: user.first_name ?? '',
    lastName: user.last_name ?? '',
    username: user.username ?? null,
    isPremium: user.is_premium === true,
  };
}
