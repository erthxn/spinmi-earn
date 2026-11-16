/** Full names: any script, emoji or symbol. Trim, strip controls, 1–64 visible characters. */

function stripControls(text: string): string {
  let cleaned = '';
  for (const char of text) {
    if (!/\p{Cc}/u.test(char)) cleaned += char;
  }
  return cleaned;
}

function visibleLength(text: string): number {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
  }
  return [...text].length;
}

export function normalizeName(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const trimmed = stripControls(text).trim();
  const length = visibleLength(trimmed);
  if (length < 1 || length > 64) return null;
  return trimmed;
}

export function isValidFullName(text: string): boolean {
  return normalizeName(text) !== null;
}
