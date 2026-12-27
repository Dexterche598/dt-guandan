// Physical IDs 0..107. Each deck has 13 groups of four suits, then two jokers.
export const ranks = [
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "小王",
  "大王",
];
export const rank = (c: number) =>
  c % 54 >= 52 ? (c % 54) - 39 : Math.floor((c % 54) / 4);
export const suit = (c: number) => (c % 54) % 4;
export const wild = (c: number, l: number) => rank(c) === l && suit(c) === 1;
export const power = (r: number, l: number) =>
  r >= 13 ? r + 1 : r === l ? 13 : r;
export function random(n: number) {
  const bound = Math.floor(2 ** 32 / n) * n;
  let v;
  do {
    v = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (v >= bound);
  return v % n;
}
export function deal(l: number) {
  const deck = Array.from({ length: 108 }, (_, i) => i);
  for (let i = 107; i > 0; i--) {
    let j = random(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, 1, 2, 3].map((i) =>
    deck
      .slice(27 * i, 27 * i + 27)
      .sort((a, b) => power(rank(b), l) - power(rank(a), l)),
  );
}
export type Shape = {
  label: string;
  kind: string;
  tier: number;
  value: number;
};
export function beats(a: Shape, b?: Shape) {
  return (
    !b ||
    a.tier > b.tier ||
    (a.kind === b.kind && a.tier === b.tier && a.value > b.value)
  );
}
// Match rank multisets. Every unfilled slot must be filled by a red heart level card.
export function shapes(cards: number[], level: number, prev?: Shape) {
  const n = cards.length,
    out: Shape[] = [];
  if (!n || n > 10) return out;
  const add = (kind: string, label: string, value: number, tier = 0) => {
    const s = { kind, label, value, tier };
    if (beats(s, prev)) out.push(s);
  };
  if (n === 1) {
    let r = rank(cards[0]);
    add("单张", "单张 " + ranks[r], power(r, level));
    return out;
  }
  const fixed = cards.filter((c) => !wild(c, level));
  const rs = fixed.map(rank);
  if (rs.some((r) => r >= 13)) {
    if (
      n === 4 &&
      rs.filter((r) => r === 13).length === 2 &&
      rs.filter((r) => r === 14).length === 2
    )
      add("天王", "四大天王", 0, 12);
    if (n === 2 && rs.length === 2 && rs[0] === rs[1])
      add("对子", "对子 " + ranks[rs[0]], power(rs[0], level));
    if (n !== 5) return out;
  }
  for (let r = 0; r < 13; r++) {
    const p = power(r, level);
    if (rs.every((v) => v === r)) {
      if (n <= 3) {
        const k = n === 2 ? "对子" : "三张";
        add(k, k + " " + ranks[r], p);
      } else add("炸弹", n + "炸 " + ranks[r], p, n);
    }
    if (n === 5 && rs.filter((v) => v === r).length <= 3) {
      const other = rs.filter((v) => v !== r);
      if (
        other.length <= 2 &&
        new Set(other).size <= 1 &&
        (other.length === 0 || other[0] < 13 || other.length === 2)
      )
        add(
          "三带二",
          "三带二 " +
            ranks[r] +
            " 带 " +
            (other.length ? ranks[other[0]] : "配对"),
          p,
        );
    }
  }
  // A can be low or high. A sequence never wraps through the middle.
  const order = [12, ...Array.from({ length: 13 }, (_, i) => i)];
  for (const [width, mult] of [
    [5, 1],
    [3, 2],
    [2, 3],
  ]) {
    if (n !== width * mult) continue;
    for (let i = 0; i <= order.length - width; i++) {
      const seq = order.slice(i, i + width);
      if (
        !rs.every(
          (v) => seq.includes(v) && rs.filter((x) => x === v).length <= mult,
        )
      )
        continue;
      const flush = width === 5 && new Set(fixed.map(suit)).size === 1;
      const k = flush
        ? "同花顺"
        : width === 5
          ? "顺子"
          : width === 3
            ? "三连对"
            : "钢板";
      add(k, k + " " + seq.map((v) => ranks[v]).join("-"), i, flush ? 5.5 : 0);
      if (flush && fixed.length < n)
        add("顺子", "顺子 " + seq.map((v) => ranks[v]).join("-"), i);
    }
  }
  return out;
}
