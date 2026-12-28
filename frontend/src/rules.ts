import { MARIN } from "./heroes";
import type { Game, Player } from "./types";

export const emotes: Record<string, [string, string]> = {
  laugh: ["😂", "หัวเราะ"],
  shock: ["😱", "ตกใจ"],
  evil: ["😈", "ยิ้มร้าย"],
  clap: ["👏", "ปรบมือ"],
  cry: ["😭", "ร้องไห้"],
};

export const stageOf = (grow: number, goal: number) => Math.min(3, Math.floor((grow * 3) / goal));

/** What a meal is worth; the same sum as Rules.Value on the server. */
export function meal(hand: number[]) {
  const n = new Map<number, number>();
  for (const r of hand) n.set(r, (n.get(r) ?? 0) + 1);
  const top = Math.max(0, ...n.values());
  return { base: hand.length * 2, bonus: top >= 3 ? 6 : top === 2 ? 3 : 0, same: top };
}

/** Seats our prank may hit now. */
export function targets(g: Game, me: number) {
  const hero = g.Players[me].Hero;
  return g.Players.flatMap((p: Player, i) =>
    p.Reach && (hero === MARIN ? !p.Frozen && !p.Thawed : p.Hand.length > 0) ? [i] : [],
  );
}

/** Seats from the biggest dragon down, with shared places. */
export function ranking(g: Game) {
  return g.Players.map((p, seat) => ({ seat, grow: p.Grow, place: 1 + g.Players.filter((q) => q.Grow > p.Grow).length })).sort(
    (a, b) => a.place - b.place || a.seat - b.seat,
  );
}

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
