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
  'Please enter your full name (at least 2 characters, letters and spaces).';
export const MSG_ACK_REQUIRED =
  'Please confirm that you understand and agree before you sign up.';

const NAME_OK = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{1,99}$/;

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
};

export function normalizeName(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const cleaned = text.trim().split(/\s+/).join(' ');
  if (!NAME_OK.test(cleaned)) return null;
  return cleaned;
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
