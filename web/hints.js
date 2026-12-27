import { rank, suit, wild, shapes } from "./rules.js";
// Build rank templates, then validate every suggestion with the exact server evaluator.
export function hints({ hand, level, last }) {
  const map = new Map(),
    w = hand.filter((c) => wild(c, level)),
    fixed = hand.filter((c) => !w.includes(c));
  const groups = Array.from({ length: 15 }, (_, r) =>
    fixed.filter((c) => rank(c) === r),
  );
  const add = (cs) => {
    const key = cs
      .slice()
      .sort((a, b) => a - b)
      .join(",");
    if (map.has(key)) return;
    const [s] = shapes(cs, level, last?.shape).sort(
      (a, b) => a.tier - b.tier || a.value - b.value,
    );
    if (s)
      map.set(key, {
        cs,
        score:
          s.tier * 10000 +
          (cs.some((c) => w.includes(c)) ? 1000 : 0) +
          s.value * 20 +
          cs.length,
      });
  };
  hand.forEach((c) => add([c]));
  const take = (rs, n = 1, color = -1) => {
    const cs = rs.flatMap((r) =>
      groups[r].filter((c) => color < 0 || suit(c) === color).slice(0, n),
    );
    const missing = n * rs.length - cs.length;
    if (missing <= w.length) add(cs.concat(w.slice(0, missing)));
  };
  groups.forEach((g, r) => {
    for (let n = 2; n <= Math.min(10, g.length + w.length); n++) take([r], n);
    if (r < 13 && g.length + w.length >= 3)
      groups.forEach((p, j) => {
        if (r === j) return;
        const a = g.slice(0, 3).concat(p.slice(0, 2));
        if (a.length + w.length >= 5) add(a.concat(w.slice(0, 5 - a.length)));
      });
  });
  const seq = [12, ...groups.slice(0, 13).map((_, i) => i)];
  for (const [len, n] of [
    [2, 3],
    [3, 2],
    [5, 1],
  ])
    for (let i = 0; i <= seq.length - len; i++) {
      const rs = seq.slice(i, i + len);
      take(rs, n);
      if (len === 5) for (let s = 0; s < 4; s++) take(rs, n, s);
    }
  const kings = hand.filter((c) => rank(c) > 12);
  if (kings.length === 4) add(kings);
  return [...map.values()].sort((a, b) => a.score - b.score).map((x) => x.cs);
}
