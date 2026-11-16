/** Display TON addresses in user-friendly non-bounceable form (UQ…). */

const FRIENDLY = /^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/;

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
