import {
  MSG_INVALID_TON,
  MSG_TON_UNRESOLVED,
  REASON_INVALID_TON,
  REASON_TON_UNRESOLVED,
  normalizeTonAddress,
  normalizeTonName,
} from './tonAddress.js';

export type TonResolveOk = {
  ok: true;
  input: string;
  address: string;
  source: 'address' | 'dns';
};

export type TonResolveFail = {
  ok: false;
  reason: typeof REASON_INVALID_TON | typeof REASON_TON_UNRESOLVED;
  message: string;
};

export type TonResolveResult = TonResolveOk | TonResolveFail;
export type TonFetcher = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const TONAPI_RESOLVE = 'https://tonapi.io/v2/dns';
const RESOLVE_TIMEOUT_MS = 8000;

function readWalletAddress(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as { wallet?: { address?: string; account?: { address?: string } } };
  const raw = record.wallet?.address || record.wallet?.account?.address;
  return raw ? normalizeTonAddress(raw) : null;
}

export async function resolveTonName(
  domain: string,
  fetcher: TonFetcher = fetch as TonFetcher,
): Promise<string | null> {
  const url = `${TONAPI_RESOLVE}/${encodeURIComponent(domain)}/resolve`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESOLVE_TIMEOUT_MS);
  try {
    const response = await fetcher(url, { signal: controller.signal });
    if (!response.ok) return null;
    const address = readWalletAddress(await response.json());
    return address;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveTonInput(
  text: string | null | undefined,
  fetcher: TonFetcher = fetch as TonFetcher,
): Promise<TonResolveResult> {
  const typed = (text ?? '').trim();
  if (!typed) {
    return { ok: false, reason: REASON_INVALID_TON, message: MSG_INVALID_TON };
  }

  const address = normalizeTonAddress(typed);
  if (address) {
    return { ok: true, input: typed, address, source: 'address' };
  }

  const domain = normalizeTonName(typed);
  if (!domain) {
    return { ok: false, reason: REASON_INVALID_TON, message: MSG_INVALID_TON };
  }

  const resolved = await resolveTonName(domain, fetcher);
  if (!resolved) {
    return { ok: false, reason: REASON_TON_UNRESOLVED, message: MSG_TON_UNRESOLVED };
  }
  return { ok: true, input: typed, address: resolved, source: 'dns' };
}
