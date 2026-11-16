/**
 * Copy existing Vercel Blob registrations into Postgres.
 * Usage: DATABASE_URL=... BLOB_READ_WRITE_TOKEN=... node scripts/migrate-blob.mjs
 * Never prints secrets.
 */
import { get, list } from '@vercel/blob';
import { neon } from '@neondatabase/serverless';

function required(name) {
  const value = (process.env[name] || '').trim();
  if (!value) {
    console.error(`missing ${name}`);
    process.exit(1);
  }
  return value;
}

const databaseUrl = required('DATABASE_URL');
required('BLOB_READ_WRITE_TOKEN');
const sql = neon(databaseUrl);

async function streamToText(stream) {
  return await new Response(stream).text();
}

const listed = [];
let cursor;
do {
  const page = await list({ prefix: 'registrations/', cursor, limit: 1000 });
  listed.push(...page.blobs);
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);

let inserted = 0;
let skipped = 0;
for (const blob of listed) {
  const result = await get(blob.pathname, { access: 'private', useCache: false });
  if (!result || result.statusCode !== 200) continue;
  const record = JSON.parse(await streamToText(result.stream));
  const telegramId = record.telegramId;
  const rows = await sql`
    INSERT INTO registrations (
      telegram_id, full_name, username, is_premium, status, acknowledged_at, created_at, decided_at, decided_by, ton_input, ton_address
    ) VALUES (
      ${telegramId},
      ${record.fullName},
      ${record.username ?? ''},
      ${record.isPremium === true},
      ${record.status ?? 'pending'},
      ${record.acknowledgedAt ?? record.acceptedAt},
      ${record.createdAt ?? record.acceptedAt},
      ${record.decidedAt ?? null},
      ${record.decidedBy ?? null},
      ${record.tonInput ?? ''},
      ${record.tonAddress ?? ''}
    )
    ON CONFLICT (telegram_id) DO NOTHING
    RETURNING telegram_id
  `;
  if (rows.length) inserted += 1;
  else skipped += 1;
}
console.log(`migration complete: inserted=${inserted} skipped=${skipped} scanned=${listed.length}`);
