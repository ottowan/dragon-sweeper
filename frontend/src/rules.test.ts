// @vitest-environment jsdom
import { expect, test } from "vitest";
import { meal, ranking, stageOf, targets } from "./rules";
import { describe as tell } from "./show";
import type { Game } from "./types";

const p = (o = {}) => ({ Hero: 0, Grow: 0, Hand: [], Frozen: false, Thawed: false, Reach: true, ...o });
const game = (Players: object[]) => ({ Players, Goal: 24 }) as unknown as Game;

test("a meal is worth the same as on the server", () => {
  const all = (h: number[]) => meal(h).base + meal(h).bonus;
  expect([[], [0], [0, 1], [0, 0], [0, 0, 1], [0, 0, 0], [0, 0, 1, 1], [2, 2, 2, 2]].map(all)).toEqual([0, 2, 4, 7, 9, 12, 11, 14]);
});
test("birthdays at 8, 16 and 24", () => {
  expect([0, 7, 8, 15, 16, 23, 24, 40].map((n) => stageOf(n, 24))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
});
test("ties share a place", () => {
  expect(ranking(game([p({ Grow: 9 }), p({ Grow: 25 }), p({ Grow: 25 }), p({ Grow: 3 })])).map((r) => [r.seat, r.place])).toEqual([[1, 1], [2, 1], [0, 3], [3, 4]]);
});
test("who can be pranked", () => {
  const others = [p({ Hand: [1] }), p(), p({ Hand: [1], Reach: false }), p({ Frozen: true }), p({ Thawed: true })];
  expect(targets(game([p({ Hero: 1, Reach: false }), ...others]), 0)).toEqual([1, 2]); // Marin
  expect(targets(game([p({ Hero: 5, Reach: false }), ...others]), 0)).toEqual([1]); // Nyx
});
test("a shield is told apart from a loss", () => {
  const e = { Seq: 1, Kind: "bomb" as const, Seat: 0, Target: -1, Tile: 0, Rune: -1, Runes: [1, 2], From: 0, To: 0, Saved: false };
  expect(tell(e, game([p()]), () => "A")).toContain("รูนหาย 2");
  expect(tell({ ...e, Saved: true }, game([p()]), () => "A")).toContain("กันไว้");
});
test("a new board belongs to nobody", () => {
  const names = [{ Name: "A" }];
  const e = { Seq: 1, Kind: "renew" as const, Seat: -1, Target: -1, Tile: -1, Rune: -1, Runes: [], From: 0, To: 0, Saved: false };
  expect(tell(e, game([p()]), (i) => names[i].Name)).toBeTruthy();
});
