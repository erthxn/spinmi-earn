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

const RAW_WC = /^(-1|0):([0-9a-fA-F]{64})$/;

function crc16Xmodem(data: Uint8Array): number {
  let crc = 0;
  for (const byte of data) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if (crc & 0x8000) crc = (crc << 1) ^ 0x1021;
      else crc <<= 1;
      crc &= 0xffff;
    }
  }
  return crc;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text: string): Uint8Array | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/');
    const withPad = padded.length % 4 === 0 ? padded : padded + '='.repeat(4 - (padded.length % 4));
    const binary = atob(withPad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export type ParsedTonAddress = {
  workchain: number;
  hash: Uint8Array;
  testOnly: boolean;
};

export function parseTonAddress(text: string | null | undefined): ParsedTonAddress | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/\s+/g, '');
  const raw = cleaned.match(RAW_WC);
  if (raw) {
    const hash = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) hash[i] = Number.parseInt(raw[2].slice(i * 2, i * 2 + 2), 16);
    return { workchain: Number(raw[1]), hash, testOnly: false };
  }
  if (!FRIENDLY.test(cleaned)) return null;
  const bytes = base64UrlToBytes(cleaned);
  if (!bytes || bytes.length !== 36) return null;
  const crc = crc16Xmodem(bytes.subarray(0, 34));
  if (bytes[34] !== (crc >> 8) || bytes[35] !== (crc & 0xff)) return null;
  const tag = bytes[0];
  const testOnly = (tag & 0x80) !== 0;
  const base = tag & 0x7f;
  if (base !== 0x11 && base !== 0x51) return null;
  const workchain = bytes[1] === 0xff ? -1 : bytes[1];
  return { workchain, hash: bytes.subarray(2, 34), testOnly };
}

export function toNonBounceableAddress(text: string | null | undefined): string | null {
  const parsed = parseTonAddress(text);
  if (!parsed) return null;
  const tag = parsed.testOnly ? 0xd1 : 0x51;
  const payload = new Uint8Array(34);
  payload[0] = tag;
  payload[1] = parsed.workchain & 0xff;
  payload.set(parsed.hash, 2);
  const crc = crc16Xmodem(payload);
  const full = new Uint8Array(36);
  full.set(payload);
  full[34] = crc >> 8;
  full[35] = crc & 0xff;
  return bytesToBase64Url(full);
}

export function displayTonAddress(text: string | null | undefined): string {
  if (!text) return '';
  return toNonBounceableAddress(text) || text.trim();
}

export function toRawTonAddress(text: string | null | undefined): string | null {
  const parsed = parseTonAddress(text);
  if (!parsed) return null;
  let hex = '';
  for (const byte of parsed.hash) hex += byte.toString(16).padStart(2, '0');
  return `${parsed.workchain}:${hex}`;
}

export function shortenWallet(address: string, head = 6, tail = 6): string {
  const text = address.trim();
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}
