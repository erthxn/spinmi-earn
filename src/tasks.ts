/** Earn tasks shown to approved members. Keep in sync with api/_lib/tasks.ts. */

export type EarnTask = {
  id: string;
  title: string;
  description: string;
  amount: string;
  currency: string;
  /** 'spin-emoji' uses the structured Spin emoji form; 'proof' uses the generic proof form. */
  kind?: 'spin-emoji' | 'proof';
};

export const PLACEHOLDER_TASKS: EarnTask[] = [
  {
    id: 'spin-emoji-buybot',
    title: 'Create a Spin emoji for a meme coin community',
    description:
      'Make a Spin emoji with @spinmibot for a meme coin Telegram community whose buybot does not have an animated emoji yet, then submit the buybot message link (proof) and your Spin emoji link. Coin must have a market cap of 20K+ USD when you submit.',
    amount: '1.99',
    currency: 'USD',
    kind: 'spin-emoji',
  },

];

export function findTask(id: string | null | undefined, tasks: EarnTask[] = PLACEHOLDER_TASKS): EarnTask | null {
  if (!id) return null;
  return tasks.find((task) => task.id === id) ?? null;
}
