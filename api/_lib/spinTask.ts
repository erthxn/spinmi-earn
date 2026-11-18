/** Spin emoji task helpers: member tags, link normalization, and DexScreener market cap checks. */

export const SPIN_TASK_ID = 'spin-emoji-buybot';
export const MIN_MARKET_CAP_USD = 20_000;

/** Short uppercase tag from a username or display name, e.g. "Trenching 2000 X" -> "TREN". */
export function baseTag(source: string | null | undefined): string {
  const raw = (source || '').normalize('NFKD').toUpperCase();
  const letters = raw.replace(/[^A-Z]/g, '');
  if (letters.length >= 3) return letters.slice(0, 4);
  const alnum = raw.replace(/[^A-Z0-9]/g, '');
  if (alnum.length >= 3) return alnum.slice(0, 4);
  const short = letters || alnum;
  if (!short) return 'SPIN';
  return short.padEnd(3, 'X');
}

/** Ordered tag candidates: TREN, TREN2 … TREN99, then TREN + 3 random characters. */
export function tagCandidates(source: string | null | undefined, random: () => number = Math.random): string[] {
  const base = baseTag(source);
  const list = [base];
  for (let n = 2; n <= 99; n += 1) list.push(`${base}${n}`);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 20; i += 1) {
    let suffix = '';
    for (let j = 0; j < 3; j += 1) suffix += alphabet[Math.floor(random() * alphabet.length)];
    list.push(`${base}${suffix}`);
  }
  return list;
}

export function tagSource(member: { tgUsername?: string | null; username?: string | null; fullName?: string | null }): string {
  return (member.tgUsername || member.username || member.fullName || '').trim();
}

/** Allocate a tag nobody else holds. `claim` must be atomic in the store and return true when this member owns the tag. */
export async function allocateTag(
  member: { telegramId: number; tgUsername?: string | null; username?: string | null; fullName?: string | null },
  claim: (tag: string, telegramId: number) => Promise<boolean>,
  random?: () => number,
): Promise<string> {
  for (const candidate of tagCandidates(tagSource(member), random)) {
    if (await claim(candidate, member.telegramId)) return candidate;
  }
  throw new Error('TAG_EXHAUSTED');
}

function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url;
  } catch {
    return null;
  }
}

const TELEGRAM_HOSTS = new Set(['t.me', 'telegram.me', 'telegram.dog']);

function cleanHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

export function isTelegramLink(input: string): boolean {
  const url = toUrl(input);
  return Boolean(url && TELEGRAM_HOSTS.has(cleanHost(url)));
}

/** Normalized group key. t.me/name, t.me/name/123 and telegram.me/Name all map to t.me/name. */
export function normalizeGroupLink(input: string): string | null {
  const url = toUrl(input);
  if (!url) return null;
  const host = cleanHost(url);
  if (!TELEGRAM_HOSTS.has(host)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts[0] === 's' && parts[1]) parts.shift();
  const first = parts[0].toLowerCase();
  if (first === 'c' && parts[1]) return `t.me/c/${parts[1]}`;
  if (first === 'joinchat' && parts[1]) return `t.me/+${parts[1]}`;
  if (first.startsWith('+')) return `t.me/${parts[0]}`;
  return `t.me/${first}`;
}

/** True for a link to a specific message in a group, e.g. t.me/group/123 or t.me/c/123456/789. */
export function isTelegramMessageLink(input: string): boolean {
  const url = toUrl(input);
  if (!url || !TELEGRAM_HOSTS.has(cleanHost(url))) return false;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] === 's') parts.shift();
  if (!parts.length) return false;
  const rest = parts[0].toLowerCase() === 'c' ? parts.slice(2) : parts.slice(1);
  return rest.length >= 1 && rest.length <= 2 && rest.every((p) => /^\d+$/.test(p));
}

/** Normalized creation link: lowercase host, no scheme, www, query, hash or trailing slash. */
export function normalizeCreationLink(input: string): string | null {
  const url = toUrl(input);
  if (!url) return null;
  let host = cleanHost(url);
  if (TELEGRAM_HOSTS.has(host)) host = 't.me';
  const path = url.pathname.replace(/\/+$/, '');
  const lowerPath = host === 't.me' ? path.toLowerCase() : path;
  return `${host}${lowerPath}`;
}

export type MarketCapResult =
  | { checked: true; marketCapUsd: number; pairUrl: string | null; chainId: string | null; symbol: string | null }
  | { checked: false; error: string };

export type JsonFetcher = (url: string) => Promise<unknown>;

async function defaultFetcher(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

type DexPair = {
  chainId?: string;
  url?: string;
  marketCap?: number;
  fdv?: number;
  baseToken?: { symbol?: string };
};

function pickPairs(data: unknown): DexPair[] {
  if (Array.isArray(data)) return data as DexPair[];
  if (data && typeof data === 'object') {
    const obj = data as { pairs?: unknown; pair?: unknown };
    if (Array.isArray(obj.pairs)) return obj.pairs as DexPair[];
    if (obj.pair && typeof obj.pair === 'object') return [obj.pair as DexPair];
  }
  return [];
}

function best(pairs: DexPair[]): MarketCapResult | null {
  let top: DexPair | null = null;
  let topCap = -1;
  for (const pair of pairs) {
    const cap = Number(pair.marketCap ?? pair.fdv);
    if (Number.isFinite(cap) && cap > topCap) {
      top = pair;
      topCap = cap;
    }
  }
  if (!top) return null;
  return {
    checked: true,
    marketCapUsd: Math.round(topCap),
    pairUrl: top.url ?? null,
    chainId: top.chainId ?? null,
    symbol: top.baseToken?.symbol ?? null,
  };
}

/** Parse a DexScreener link or a bare contract address. */
export function parseDexInput(input: string): { chain: string | null; id: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const url = /dexscreener\.com/i.test(trimmed) ? toUrl(trimmed) : null;
  if (url) {
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length >= 2) return { chain: parts[0].toLowerCase(), id: parts[1] };
    return null;
  }
  if (/^[A-Za-z0-9:_-]{20,100}$/.test(trimmed)) return { chain: null, id: trimmed };
  return null;
}

export async function lookupMarketCap(input: string, fetcher: JsonFetcher = defaultFetcher): Promise<MarketCapResult> {
  const parsed = parseDexInput(input);
  if (!parsed) return { checked: false, error: 'not a DexScreener link or contract address' };
  const id = encodeURIComponent(parsed.id);
  const urls = parsed.chain
    ? [
        `https://api.dexscreener.com/latest/dex/pairs/${encodeURIComponent(parsed.chain)}/${id}`,
        `https://api.dexscreener.com/tokens/v1/${encodeURIComponent(parsed.chain)}/${id}`,
      ]
    : [`https://api.dexscreener.com/latest/dex/tokens/${id}`];
  let lastError = 'no pairs found';
  for (const url of urls) {
    try {
      const result = best(pickPairs(await fetcher(url)));
      if (result) return result;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'lookup failed';
    }
  }
  return { checked: false, error: lastError };
}
