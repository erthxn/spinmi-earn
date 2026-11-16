import { validateInitData } from './initData.js';
import type { Registration } from './registration.js';
import type { DataStore } from './models.js';
import { resolveTonInput, type TonFetcher } from './tonResolve.js';

export type WalletBody = {
  tonInput?: string;
};

export async function updateWallet(
  initData: string | null,
  botToken: string,
  body: WalletBody,
  store: DataStore,
  now: Date = new Date(),
  fetcher?: TonFetcher,
) {
  const validated = validateInitData(initData, botToken, Math.floor(now.getTime() / 1000));
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }

  const existing = await store.get(validated.user.id);
  if (!existing) {
    return {
      http: 404 as const,
      body: { ok: false, reason: 'NOT_FOUND', message: 'No sign-up found for this Telegram account.' },
    };
  }

  const resolved = await resolveTonInput(typeof body.tonInput === 'string' ? body.tonInput : '', fetcher);
  if (!resolved.ok) {
    return { http: 400 as const, body: { ok: false, reason: resolved.reason, message: resolved.message } };
  }

  const previousInput = existing.tonInput ?? '';
  const previousAddress = existing.tonAddress ?? '';
  if (previousInput === resolved.input && previousAddress === resolved.address) {
    return { http: 200 as const, body: { ok: true, registration: existing, unchanged: true } };
  }

  const registration = await store.update(validated.user.id, {
    tonInput: resolved.input,
    tonAddress: resolved.address,
  });
  if (!registration) {
    return {
      http: 404 as const,
      body: { ok: false, reason: 'NOT_FOUND', message: 'No sign-up found for this Telegram account.' },
    };
  }

  await store.logAdminAction({
    adminId: validated.user.id,
    action: 'ton-address-update',
    telegramId: validated.user.id,
    payload: {
      previousInput,
      previousAddress,
      nextInput: resolved.input,
      nextAddress: resolved.address,
    },
  });

  return { http: 200 as const, body: { ok: true, registration: registration as Registration } };
}
