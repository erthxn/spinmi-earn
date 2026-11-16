# SpinMi Earn Mini App

Telegram Mini App for the SpinMi Earn rewards program, opened from [@spinmiebot](https://t.me/spinmiebot).

The bot token is read only from the `TELEGRAM_BOT_TOKEN` environment variable on Vercel. Do not hardcode, print, log, or commit it. Registrations are stored in a private Vercel Blob store (`registrations/{telegramId}.json`).

## Screens

1. Welcome — what SpinMi and SpinMi Earn are
2. Sign-up — full name, username, Telegram account ID
3. Terms & Conditions — scroll to the end, tick the box, Accept
4. Registered — status plus “earning tasks coming soon”

The API validates Telegram `initData` with HMAC-SHA256, requires Telegram Premium, requires the submitted ID to match `initData`’s `user.id`, allows one registration per Telegram ID, and requires terms acceptance.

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
