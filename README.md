# SpinMi Earn Mini App

Telegram Mini App for the SpinMi Earn rewards program, opened from [@spinmiebot](https://t.me/spinmiebot).

The bot token is read only from the `TELEGRAM_BOT_TOKEN` environment variable on Vercel. Do not hardcode, print, log, or commit it.

Registrations and payouts are stored in Postgres when `DATABASE_URL` is set (Neon). If that variable is missing, the app falls back to the private Vercel Blob store so existing data keeps working. A Blob-to-Postgres copy is `node scripts/migrate-blob.mjs`.

Payouts get a public reference from a Postgres sequence, formatted as `SME-00001`, `SME-00002`, and so on. References are unique and never reused. Admin tools can look up or decide a payout by that reference.

## Screens

1. Welcome — what SpinMi and SpinMi Earn are
2. Sign-up — full name (editable), username and Telegram ID (read-only from Telegram)
3. What you'll do — the earn task, what SpinMi provides, and a short acknowledgement
4. Status — Pending, Approved, or Rejected

The API validates Telegram `initData` with HMAC-SHA256, requires Telegram Premium, uses the ID and username from `initData` (not client-submitted values), allows one registration per Telegram ID, records `acknowledgedAt` when the user confirms the short notice, and stores new sign-ups as pending until the admin approves or rejects them. Sign-up requires a Gram (TON) wallet: a user-friendly or raw TON address, or a TON DNS name such as `name.ton` (also `t.me` usernames). DNS names are resolved server-side through the public tonapi DNS endpoint; names that do not resolve are rejected. Both the typed value (`ton_input`) and the resolved address (`ton_address`) are stored, shown to the admin, and included in CSVs. Members can update the wallet from the status screen; each change is logged.

Admin approvals are decided by the box bot (long polling). It calls `POST /api/admin/decide`, authenticated with an HMAC derived from `TELEGRAM_BOT_TOKEN`. Do not set a Telegram webhook — that would break long polling.

## Admin API

All of these require the HMAC headers `X-SpinMi-Timestamp` and `X-SpinMi-Signature`:

- `POST /api/admin/decide` — approve or reject a sign-up
- `POST /api/admin/payouts` — record a payout request
- `POST /api/admin/payouts/lookup` — look up a payout by `SME-00002` or id
- `POST /api/admin/payouts/decide` — mark a payout paid or declined
- `POST /api/admin/stats` — member and payout totals
- `POST /api/wallet` — update the saved Gram (TON) wallet
- `POST /api/admin/export` — CSV of registrations or payouts (includes payout refs and TON wallet fields)

## Develop

```bash
npm install
npm test
npm run dev
```

Open `/?mock=1&screen=welcome` in a browser to preview screens without Telegram.

## Tests

```bash
npm test
```
