/** Client-side shape check only. The server resolves DNS names to a wallet. */
export const TON_FIELD_HINT =
  'A TON address (starts with EQ, UQ, kQ, or 0Q, or 0: plus 64 hex characters) or a name like name.ton.';

const FRIENDLY = /^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/;
const RAW = /^0:[0-9a-fA-F]{64}$/;
const DNS_TON = /^[a-z0-9](?:[a-z0-9-]{0,126}[a-z0-9])?\.ton$/i;
const DNS_TME = /^[a-z0-9_]{4,32}\.t\.me$/i;
const TME_URL = /^(?:https?:\/\/)?t\.me\/([a-z0-9_]{4,32})\/?$/i;
const AT_USER = /^@([a-z0-9_]{4,32})$/i;

export function looksLikeTonInput(text: string): boolean {
  const cleaned = text.trim().replace(/\s+/g, '');
  if (!cleaned) return false;
  if (FRIENDLY.test(cleaned) || RAW.test(cleaned)) return true;
  if (DNS_TON.test(cleaned) || DNS_TME.test(cleaned)) return true;
  if (TME_URL.test(cleaned) || AT_USER.test(cleaned)) return true;
  return false;
}
