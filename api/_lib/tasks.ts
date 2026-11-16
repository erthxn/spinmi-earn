/** Placeholder earn tasks until Majek supplies the live list and rates.
 *  Swap this module (or load it from storage) to make tasks admin-configurable. */

export type EarnTask = {
  id: string;
  title: string;
  description: string;
  amount: string;
  currency: string;
};

export const PLACEHOLDER_TASKS: EarnTask[] = [
  {
    id: 'coin-emoji',
    title: 'Create a coin emoji',
    description: 'Design and send one SpinMi animated coin emoji in a private chat using @spinmibot.',
    amount: '5.00',
    currency: 'USD',
  },
  {
    id: 'pack-render',
    title: 'Render a five-emoji pack',
    description: 'Create, animate and render a short pack of five related coin or meme emojis in the SpinMi studio.',
    amount: '15.00',
    currency: 'USD',
  },
  {
    id: 'studio-share',
    title: 'Share a studio render',
    description: 'Export a finished render from the SpinMi studio and send the result to the review chat.',
    amount: '8.00',
    currency: 'USD',
  },
];

export function findTask(id: string | null | undefined, tasks: EarnTask[] = PLACEHOLDER_TASKS): EarnTask | null {
  if (!id) return null;
  return tasks.find((task) => task.id === id) ?? null;
}
