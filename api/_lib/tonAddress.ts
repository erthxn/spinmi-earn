/** Gram (TON) wallet addresses and TON DNS names. */

export const MSG_INVALID_TON =
  'Enter a TON wallet address (starts with EQ, UQ, kQ, or 0Q, or 0: followed by 64 hex characters) or a TON DNS name like name.ton.';
export const MSG_TON_UNRESOLVED =
  'That TON DNS name could not be resolved to a wallet address. Check it and try again.';
export const REASON_INVALID_TON = 'INVALID_TON';
export const REASON_TON_UNRESOLVED = 'TON_UNRESOLVED';

const FRIENDLY = /^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/;
const RAW = /^0:[0-9a-fA-F]{64}$/;
const DNS_TON = /^[a-z0-9](?:[a-z0-9-]{0,126}[a-z0-9])?\.ton$/i;
const DNS_TME = /^[a-z0-9_]{4,32}\.t\.me$/i;
const TME_URL = /^(?:https?:\/\/)?t\.me\/([a-z0-9_]{4,32})\/?$/i;
const AT_USER = /^@([a-z0-9_]{4,32})$/i;

export function normalizeTonAddress(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/\s+/g, '');
  if (FRIENDLY.test(cleaned)) return cleaned;
  if (RAW.test(cleaned)) return `0:${cleaned.slice(2).toLowerCase()}`;
  return null;
}

export function looksLikeTonAddress(text: string | null | undefined): boolean {
  return normalizeTonAddress(text) !== null;
}

/** Returns a TON DNS name such as name.ton or name.t.me, or null. */
export function normalizeTonName(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/\s+/g, '');
  if (DNS_TON.test(cleaned)) return cleaned.toLowerCase();
  if (DNS_TME.test(cleaned)) return cleaned.toLowerCase();
  const url = cleaned.match(TME_URL);
  if (url) return `${url[1].toLowerCase()}.t.me`;
  const at = cleaned.match(AT_USER);
  if (at) return `${at[1].toLowerCase()}.t.me`;
  return null;
}

export function looksLikeTonInput(text: string | null | undefined): boolean {
  return looksLikeTonAddress(text) || normalizeTonName(text) !== null;
}

export function displayTonInput(text: string): string {
  return text.trim();
}
