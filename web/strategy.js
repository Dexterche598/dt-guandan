import { hints } from "./hints.js";
import { power, rank, shapes, wild } from "./rules.js";

// Reuse the same legal templates for arranging and playing. A physical set
// can have several meanings, so retain the label used to evaluate the move.
function candidates(hand, level, last) {
  const counts = Array(15).fill(0);
  for (const c of hand) if (!wild(c, level)) counts[rank(c)]++;
  const moves = [];
  for (const cards of hints({ hand, level, last })) {
    const used = Array(15).fill(0);
    let flexible = 0;
    for (const c of cards) {
      if (wild(c, level)) flexible++;
      else used[rank(c)]++;
    }
    let split = 0;
    for (let r = 0; r < 15; r++) {
      if (used[r] && used[r] < counts[r]) {
        split += counts[r] >= 4 ? 90 : counts[r] === 3 ? 14 : 10;
      }
    }
    for (const shape of shapes(cards, level, last?.shape))
      moves.push({ cards, shape, split, flexible });
  }
  return moves;
}

function priority({ cards, shape, split, flexible }) {
  const special =
    shape.kind === "天王"
      ? 200
      : shape.kind === "同花顺"
        ? 100
        : shape.tier
          ? 75
          : 0;
  return (
    special + 9 * (cards.length - 1) - split - 13 * flexible - shape.value / 10
  );
}

// Disjoint groups, always rebuilt from the remaining physical cards. Keep
// natural bombs intact and avoid spending a heart just to form a pair.
export function arrange(hand, level) {
  let rest = hand.slice();
  const groups = [];
  while (rest.length > 1) {
    const best = candidates(rest, level)
      .filter((m) => m.cards.length > 1 && priority(m) > 0)
      .sort((a, b) => priority(b) - priority(a))[0];
    if (!best) break;
    groups.push({ cards: best.cards, label: best.shape.label });
    const used = new Set(best.cards);
    rest = rest.filter((c) => !used.has(c));
  }
  if (rest.length)
    groups.push({
      cards: rest.sort((a, b) => power(rank(b), level) - power(rank(a), level)),
      label: "散牌",
    });
  return groups;
}

// Estimate turns left after a play. Use exact legality for a one-play
// finish, then count intact groups and runs without searching other hands.
function futureCost(rest, level) {
  if (rest.length <= 10 && shapes(rest, level).length) return -60;
  const counts = Array(15).fill(0);
  for (const c of rest) counts[rank(c)]++;
  let turns = 0,
    singles = 0;
  for (const n of counts) {
    if (n) turns++;
    if (n === 1) singles++;
  }
  let run = 0;
  for (const n of counts.slice(0, 13)) {
    run = n === 1 ? run + 1 : 0;
    if (run === 5) {
      turns -= 4;
      singles -= 5;
      run = 0;
    }
  }
  return 6 * turns + 3 * singles;
}

// Inputs are restricted to what the seat can see, including censored counts.
export function chooseMove(
  hand,
  level,
  last,
  me,
  remaining,
  difficulty = "normal",
) {
  const moves = candidates(hand, level, last);
  const finish = moves.find((m) => m.cards.length === hand.length);
  if (finish) return finish;
  if (difficulty === "easy") {
    // Play low ranks first, without reserving pairs or planning a finish.
    const simple = ({ shape, cards }) =>
      shape.tier * 100 + shape.value + cards.length * 0.25;
    return moves.sort((a, b) => simple(a) - simple(b))[0];
  }
  const partner = (me + 2) % 4;
  const hard = difficulty === "hard";
  const danger = remaining.some((n, i) => i % 2 !== me % 2 && n > 0 && n <= 2);
  if (
    last?.seat === partner &&
    (!danger || last.shape.tier || last.shape.value >= 10)
  )
    return;
  const cost = ({ cards, shape, split, flexible }) => {
    const bomb = shape.tier > 0;
    const hold = bomb ? (last ? 65 : 36) + shape.tier * 3 : 0;
    const strength = danger && last && !bomb ? -shape.value : shape.value;
    const lead = last ? 0 : 7 * (cards.length - 1);
    const risky = !last && danger && cards.length <= 2 ? 20 : 0;
    const base = hold + strength + split + flexible * 13 + risky - lead;
    if (!hard) return base;
    const left = hand.filter((c) => !cards.includes(c));
    const future = futureCost(left, level);
    const feed =
      !last &&
      !danger &&
      !bomb &&
      remaining[partner] === cards.length &&
      cards.length <= 2;
    const block =
      !last &&
      !bomb &&
      remaining.some(
        (n, i) => i % 2 !== me % 2 && n === cards.length && n <= 3,
      );
    // Lead a control card if the rest can go out in one play.
    const control = future < 0 && !last ? (bomb ? 65 : 2 * shape.value) : 0;
    return base + future - control + (block ? 35 : 0) - (feed ? 38 : 0);
  };
  const best = moves
    .map((move) => ({ move, cost: cost(move) }))
    .sort((a, b) => a.cost - b.cost)[0]?.move;
  if (!best) return;
  if (
    last &&
    !danger &&
    !(
      hard &&
      ((remaining[last.seat] <= 3 && remaining[last.seat] > 0) ||
        (hand.length - best.cards.length <= 10 &&
          shapes(
            hand.filter((c) => !best.cards.includes(c)),
            level,
          ).length))
    ) &&
    hand.length > 6 &&
    (best.split >= 90 ||
      (best.shape.tier &&
        last.shape.tier === 0 &&
        hand.length - best.cards.length > 5))
  )
    return;
  return best;
}

export function chooseReturn(hand, level, allowed, difficulty = "normal") {
  if (difficulty === "easy")
    return allowed.slice().sort((a, b) => rank(a) - rank(b))[0];
  const cost = (c) =>
    power(rank(c), level) +
    (wild(c, level) ? 100 : 0) +
    6 * hand.filter((d) => rank(d) === rank(c)).length +
    (difficulty === "hard"
      ? futureCost(
          hand.filter((d) => d !== c),
          level,
        )
      : 0);
  return allowed.slice().sort((a, b) => cost(a) - cost(b))[0];
}
