import { get, put } from '@vercel/blob';
import type { Registration } from '../../shared/registration';

export type RegistrationStore = {
  get(telegramId: number): Promise<Registration | null>;
  create(record: Registration): Promise<{ created: boolean; record: Registration }>;
};

function pathnameFor(telegramId: number): string {
  return `registrations/${telegramId}.json`;
}

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return await new Response(stream).text();
}

export function blobStore(): RegistrationStore {
  return {
    async get(telegramId: number) {
      const result = await get(pathnameFor(telegramId), { access: 'private', useCache: false });
      if (!result || result.statusCode !== 200) return null;
      const text = await streamToText(result.stream);
      return JSON.parse(text) as Registration;
    },
    async create(record: Registration) {
      try {
        await put(pathnameFor(record.telegramId), JSON.stringify(record), {
          access: 'private',
          addRandomSuffix: false,
          allowOverwrite: false,
          contentType: 'application/json',
        });
        return { created: true, record };
      } catch (error) {
        const existing = await this.get(record.telegramId);
        if (existing) return { created: false, record: existing };
        throw error;
      }
    },
  };
}

export function memoryStore(seed: Iterable<Registration> = []): RegistrationStore {
  const map = new Map<number, Registration>();
  for (const record of seed) map.set(record.telegramId, record);
  return {
    async get(telegramId) {
      return map.get(telegramId) ?? null;
    },
    async create(record) {
      const existing = map.get(record.telegramId);
      if (existing) return { created: false, record: existing };
      map.set(record.telegramId, record);
      return { created: true, record };
    },
  };
}
