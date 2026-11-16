export const REASON_OK = 'OK';
export const REASON_NOT_PREMIUM = 'NOT_PREMIUM';
export const REASON_ID_MISMATCH = 'ID_MISMATCH';
export const REASON_ALREADY_REGISTERED = 'ALREADY_REGISTERED';
export const REASON_INVALID_ID = 'INVALID_ID';
export const REASON_INVALID_NAME = 'INVALID_NAME';
export const REASON_INVALID_USERNAME = 'INVALID_USERNAME';
export const REASON_TERMS_REQUIRED = 'TERMS_REQUIRED';

export const MSG_NOT_PREMIUM =
  'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.';
export const MSG_ID_MISMATCH =
  'The Telegram account ID you submitted does not match the account you are signed in with. You must register from the same Telegram account whose ID you submit.';
export const MSG_ALREADY_REGISTERED =
  'This Telegram account is already registered for SpinMi Earn. One registration is allowed per Telegram ID.';
export const MSG_INVALID_ID =
  "That doesn't look like a numeric Telegram account ID. Enter only the number for this account.";
export const MSG_INVALID_NAME =
  'Please enter your full name (at least 2 characters, letters and spaces).';
export const MSG_INVALID_USERNAME =
  'Please enter a username between 2 and 32 characters (letters, numbers, or underscores). You can include a leading @.';
export const MSG_TERMS_REQUIRED =
  'You must read and accept the Terms & Conditions before you can register.';

const NAME_OK = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{1,99}$/;
const USERNAME_OK = /^[A-Za-z0-9_]{2,32}$/;
const ID_CANDIDATE = /\d{5,}/g;

export type Decision = {
  allowed: boolean;
  reason: string;
  message: string;
};

export type Registration = {
  telegramId: number;
  fullName: string;
  username: string;
  tgUsername: string | null;
  isPremium: boolean;
  acceptedAt: string;
};

export function parseTelegramId(text: string | number | null | undefined): number | null {
  if (typeof text === 'number' && Number.isInteger(text) && text > 0) {
    return text;
  }
  if (text === null || text === undefined) return null;
  const raw = String(text).trim().replace(/,/g, '');
  if (/^\d{5,}$/.test(raw)) {
    const value = Number(raw);
    return value > 0 ? value : null;
  }
  const found = [...raw.matchAll(ID_CANDIDATE)].map((m) => Number(m[0]));
  const unique = [...new Set(found)];
  if (unique.length === 1 && unique[0] > 0) return unique[0];
  return null;
}

export function normalizeName(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const cleaned = text.trim().split(/\s+/).join(' ');
  if (!NAME_OK.test(cleaned)) return null;
  return cleaned;
}

export function normalizeUsername(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const cleaned = text.trim().replace(/^@/, '').trim();
  if (!USERNAME_OK.test(cleaned)) return null;
  return cleaned;
}

export function isPremiumFlag(flag: boolean | null | undefined): boolean {
  return flag === true;
}

export function evaluateRegistration(input: {
  submittedId: number | null;
  fromUserId: number;
  isPremiumFlag: boolean | null | undefined;
  alreadyRegistered: boolean;
  termsAccepted: boolean;
  fullName: string | null;
  username: string | null;
}): Decision {
  if (!isPremiumFlag(input.isPremiumFlag)) {
    return { allowed: false, reason: REASON_NOT_PREMIUM, message: MSG_NOT_PREMIUM };
  }
  if (!input.fullName) {
    return { allowed: false, reason: REASON_INVALID_NAME, message: MSG_INVALID_NAME };
  }
  if (!input.username) {
    return { allowed: false, reason: REASON_INVALID_USERNAME, message: MSG_INVALID_USERNAME };
  }
  if (input.submittedId === null) {
    return { allowed: false, reason: REASON_INVALID_ID, message: MSG_INVALID_ID };
  }
  if (input.submittedId !== input.fromUserId) {
    return { allowed: false, reason: REASON_ID_MISMATCH, message: MSG_ID_MISMATCH };
  }
  if (input.alreadyRegistered) {
    return { allowed: false, reason: REASON_ALREADY_REGISTERED, message: MSG_ALREADY_REGISTERED };
  }
  if (!input.termsAccepted) {
    return { allowed: false, reason: REASON_TERMS_REQUIRED, message: MSG_TERMS_REQUIRED };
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
