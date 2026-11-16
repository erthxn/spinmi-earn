/** Public payout reference IDs: SME-00001, SME-00002, … */

export const PAYOUT_REF_PREFIX = 'SME-';
export const PAYOUT_REF_DIGITS = 5;

export function formatPayoutRef(seq: string | number | bigint): string {
  const raw = String(seq).trim();
  if (!/^\d+$/.test(raw)) {
    throw new Error('Payout sequence must be a positive integer');
  }
  const digits = raw.replace(/^0+/, '') || '0';
  if (digits === '0') {
    throw new Error('Payout sequence must be a positive integer');
  }
  return `${PAYOUT_REF_PREFIX}${digits.padStart(PAYOUT_REF_DIGITS, '0')}`;
}

export function parsePayoutRef(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.trim().toUpperCase().match(/^SME-0*([0-9]+)$/);
  if (!match) return null;
  const digits = match[1].replace(/^0+/, '') || '0';
  if (digits === '0') return null;
  return formatPayoutRef(digits);
}

export function isPayoutRef(text: string | null | undefined): boolean {
  return parsePayoutRef(text) !== null;
}
