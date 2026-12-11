// Do trung noi dung giua 2 trang (spec v5 3.6): shingle 5 tu (chu thuong, bo dau cau) + chi so Jaccard. Ham thuan -
// dung chung cho scripts/seo-audit.ts (HTML that sau build) va tests/programmatic.test.mjs (PageModel).
export const SHINGLE = 5;

export function words(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\p{N}%.,:/-]+/gu, " ").replace(/(?<!\d)[.,:]|[.,:](?!\d)/g, " ").split(/\s+/).filter(Boolean);
}

export function shingles(text: string, n: number = SHINGLE): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let inter = 0;
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Voi moi trang: do trung lon nhat voi trang khac + ten trang do. */
export function maxSimilarity(sets: Set<string>[]): { max: number; with: number }[] {
  const out = sets.map(() => ({ max: 0, with: -1 }));
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      const s = jaccard(sets[i], sets[j]);
      if (s > out[i].max) out[i] = { max: s, with: j };
      if (s > out[j].max) out[j] = { max: s, with: i };
    }
  }
  return out;
}
