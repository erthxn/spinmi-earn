/** "Group or channel link" for Spin emoji submissions. Shared by the Mini App and the API (no Node imports). */

export const MSG_COMMUNITY_LINK =
  'Paste the group or channel link: a public link like t.me/yourgroup or an invite link like t.me/+invite.';

const HOSTS = new Set(['t.me', 'telegram.me']);
// Telegram public usernames: 4–32 chars, letters/digits/underscores, starting with a letter.
const PUBLIC_NAME = /^[a-z][a-z0-9_]{3,31}$/i;
const INVITE_HASH = /^[A-Za-z0-9_-]{10,64}$/;
const RESERVED = new Set(['c', 's', 'joinchat', 'addemoji', 'addstickers', 'share', 'proxy', 'socks', 'iv', 'login', 'setlanguage', 'addtheme', 'bg', 'confirmphone', 'invoice', 'boost', 'contact']);

/**
 * Returns the canonical link (t.me/name or t.me/+HASH) for a public group/channel link or an
 * invite link, or null when the input is anything else. Whitespace is trimmed.
 */
export function normalizeCommunityLink(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 200 || /\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? null : `https://${trimmed}`;
  if (!withScheme) return null;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port || url.search || url.hash) return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length === 1) {
    const part = parts[0];
    if (part.startsWith('+')) {
      const hash = part.slice(1);
      return INVITE_HASH.test(hash) ? `t.me/+${hash}` : null;
    }
    if (PUBLIC_NAME.test(part) && !RESERVED.has(part.toLowerCase())) return `t.me/${part.toLowerCase()}`;
    return null;
  }
  if (parts.length === 2 && parts[0].toLowerCase() === 'joinchat' && INVITE_HASH.test(parts[1])) {
    return `t.me/+${parts[1]}`;
  }
  return null;
}
