/** Helvetica advance widths (1/1000 em) for ASCII 32..126, so layout is machine independent. */
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778,
  722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778,
  722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

export function charWidth(ch: string, bold = false): number {
  const base = ch.normalize('NFD').charCodeAt(0);
  return (bold ? BOLD : REGULAR)[base - 32] ?? 600;
}

export function textWidth(value: string, size: number, bold = false): number {
  let w = 0;
  for (const ch of value) w += charWidth(ch, bold);
  return (w * size) / 1000;
}

/** Greedy word wrap. Explicit newlines are kept; an overlong word is split. */
export function wrap(value: string, maxWidth: number, size: number, bold = false): string[] {
  const out: string[] = [];
  for (const paragraph of String(value).split('\n')) {
    let current = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (textWidth(candidate, size, bold) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) out.push(current);
      while (textWidth(word, size, bold) > maxWidth && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && textWidth(word.slice(0, n), size, bold) > maxWidth) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      current = word;
    }
    out.push(current);
  }
  return out;
}
