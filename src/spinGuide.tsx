import { openTelegramLink } from './telegram';

export const GUIDE_DEX_URL = 'https://t.me/spinmiguide/4';
export const GUIDE_SAMPLE_URL = 'https://t.me/spinmiguide/5';
export const SPINMI_BOT_URL = 'https://t.me/spinmibot';

export function GuideLink({ url, children }: { url: string; children: string }) {
  return (
    <button type="button" className="link-btn guide-link" onClick={() => openTelegramLink(url)}>
      {children}
    </button>
  );
}

export function TagChip({ tag }: { tag?: string | null }) {
  return <code className="tag-chip">{tag || 'assigned on approval'}</code>;
}

/** Step-by-step instructions for the Spin emoji task (from the SpinMi Hiring guide). */
export function SpinTaskSteps({ tag }: { tag?: string | null }) {
  return (
    <ol className="guide-steps">
      <li>
        <strong>Find a coin.</strong> Go to dexscreener.com and look for meme coins with a market cap of at
        least 20,000 USD that have a Telegram community. Pair age does not matter. Skip coins with no Telegram.
        <GuideLink url={GUIDE_DEX_URL}>Video guide to navigate</GuideLink>
      </li>
      <li>
        <strong>Check the buybot.</strong> Join the group and see whether its buybot uses a static emoji (like 🟢
        or 🐸). Skip groups whose buybot already has an animated emoji. No buybot? You can suggest one or skip.
      </li>
      <li>
        <strong>Make the Spin emoji.</strong> Save the coin's logo (PNG) and open @spinmibot to create a Spin
        emoji. It takes about 60 seconds. Use the exact coin logo and include your tag <TagChip tag={tag} /> plus
        the coin name.
        <GuideLink url={GUIDE_SAMPLE_URL}>Video sample here</GuideLink>
      </li>
      <li>
        <strong>Send it to the group.</strong> Reply to the pinned admin message or tag an admin, for example:
        <em> “Hello {'{admin name}'}, I made this free for your buybot, you like it?”</em> The goal is to get them
        to add it to their buybot.
      </li>
      <li>
        <strong>Submit.</strong> Once the buybot shows your emoji, paste the buybot message link (proof), your
        Spin emoji link, the coin name and the DexScreener link below.
      </li>
    </ol>
  );
}

export function SpinTaskRules() {
  return (
    <ul className="guide-rules">
      <li>Pay: 1.99 USD per successful submission. Only successful work that is not farmed is paid.</li>
      <li>The coin must have a market cap of 20,000 USD or more when you submit. We check it on DexScreener.</li>
      <li>Your tag and the coin name must be in the emoji. Missing tag = reward declined.</li>
      <li>Each group counts once. Duplicate or copied buybot message (group) or Spin emoji links are rejected.</li>
      <li>You pay nothing. SpinMi adds download coins to your Spin Me bots balance.</li>
    </ul>
  );
}

const FAQ: { q: string; a: string }[] = [
  {
    q: 'What is a Spin emoji?',
    a: 'An animated emoji made from a coin logo with @spinmibot (spinmi.xyz). Meme coin groups can use it in their buybot instead of a static emoji.',
  },
  {
    q: 'Do I have to pay for anything?',
    a: 'No. When you are approved, SpinMi adds download coins to your Spin Me bots balance, so creating Spin emojis costs you nothing.',
  },
  {
    q: 'What is my tag and why does it matter?',
    a: 'Every member gets a unique tag made from their username. Put your tag and the coin name in each emoji. It proves the work is yours. Emojis without your tag are declined.',
  },
  {
    q: 'Which coins count?',
    a: 'Meme coins with 20,000 USD or more market cap at the time you submit, with a Telegram community whose buybot uses a static emoji, or has no animated emoji yet.',
  },
  {
    q: 'What counts as a successful submission?',
    a: 'You made the Spin emoji for that group, sent it to their admins, and it was not farmed or copied. The goal is for the group to add it to their buybot.',
  },
  {
    q: 'Why was my submission rejected?',
    a: 'Common reasons: the group or Spin emoji link was already submitted, the market cap was under 20,000 USD, the tag or coin name was missing, or the work looked farmed. The admin may send you a reason.',
  },
  {
    q: 'How do I get paid?',
    a: 'Each submission gets a reference like SME-00001. Payouts are reviewed by hand first, then paid to the Gram wallet on your profile. Track them in the Payouts tab.',
  },
];

export function HowItWorks({ tag }: { tag?: string | null }) {
  return (
    <>
      <div className="card">
        <h2>The task, step by step</h2>
        <SpinTaskSteps tag={tag} />
      </div>
      <div className="card">
        <h2>Rules</h2>
        <SpinTaskRules />
      </div>
      <div className="card">
        <h2>Videos</h2>
        <div className="link-actions">
          <GuideLink url={GUIDE_DEX_URL}>Video guide to navigate</GuideLink>
          <GuideLink url={GUIDE_SAMPLE_URL}>Video sample here</GuideLink>
          <GuideLink url={SPINMI_BOT_URL}>Open @spinmibot</GuideLink>
        </div>
      </div>
      <div className="card faq">
        <h2>FAQ</h2>
        {FAQ.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </>
  );
}
