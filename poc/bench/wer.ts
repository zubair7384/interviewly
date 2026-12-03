// Word error rate for the speech bake-off (milestone 4 target: at most 12% overall, 18% per speaker group).
// Usage:
//   node bench/wer.ts reference.txt hypothesis.txt
//   node bench/wer.ts <dir>   (pairs NAME.ref.txt with NAME.hyp.txt; prints per-file and pooled WER)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function normalise(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9؀-ۿ' ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Returns errors (substitutions + deletions + insertions) and reference length. */
export function wordErrors(reference: string, hypothesis: string) {
  const r = normalise(reference), h = normalise(hypothesis);
  const prev = new Array(h.length + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= h.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (r[i - 1] === h[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return { errors: prev[h.length], words: r.length };
}

export function wer(reference: string, hypothesis: string) {
  const { errors, words } = wordErrors(reference, hypothesis);
  return words === 0 ? (errors === 0 ? 0 : 1) : errors / words;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [a, b] = process.argv.slice(2);
  if (!a) { console.log('usage: node bench/wer.ts ref.txt hyp.txt | node bench/wer.ts <dir>'); process.exit(1); }
  if (b) {
    console.log(`WER ${(wer(readFileSync(a, 'utf8'), readFileSync(b, 'utf8')) * 100).toFixed(2)}%`);
  } else if (existsSync(a) && statSync(a).isDirectory()) {
    let errs = 0, words = 0;
    for (const f of readdirSync(a).filter((x) => x.endsWith('.ref.txt')).sort()) {
      const hyp = join(a, f.replace('.ref.txt', '.hyp.txt'));
      if (!existsSync(hyp)) { console.log(`skip ${f}: no hypothesis`); continue; }
      const r = wordErrors(readFileSync(join(a, f), 'utf8'), readFileSync(hyp, 'utf8'));
      errs += r.errors; words += r.words;
      console.log(`${f.replace('.ref.txt', '')}: ${((r.errors / Math.max(1, r.words)) * 100).toFixed(2)}%`);
    }
    console.log(`pooled WER ${((errs / Math.max(1, words)) * 100).toFixed(2)}% over ${words} words`);
  }
}
