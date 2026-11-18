import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The brand is "SpinMi". "Spin Me" / "spin-me" must never appear in anything users can see. */
const ROOTS = ['src', 'api', 'public', 'index.html', 'terms.md', '../spinmi-earn-bot/bot', '../spinmi-earn-bot/terms.md'];
const EXT = /\.(tsx?|css|html|md|json|py|txt|svg)$/;
const BAD = /spin[\s_-]*me\b/i;

function files(path: string): string[] {
  let st;
  try { st = statSync(path); } catch { return []; }
  if (st.isFile()) return EXT.test(path) ? [path] : [];
  return readdirSync(path).filter((n) => n !== 'node_modules' && n !== '__pycache__').flatMap((n) => files(join(path, n)));
}

describe('brand name', () => {
  it('never says "Spin Me"', () => {
    const hits = ROOTS.flatMap(files).flatMap((f) =>
      readFileSync(f, 'utf8').split('\n').map((line, i) => (BAD.test(line) ? `${f}:${i + 1}: ${line.trim()}` : null)).filter(Boolean),
    );
    expect(hits).toEqual([]);
  });
});
