import { useEffect, useRef, useState } from "react";
import { painted, type Move } from "./Dragon";
import { EMBER, MARIN, NYX, SOL, SYLVAN, ZEPHYR, heroes } from "./heroes";
import { stageOf } from "./rules";
import { play } from "./sound";
import type { Game, GameEvent } from "./types";

export type Act = { move: Move; cue: number; stage?: number };
export type Shown = {
  grow: number[];
  hand: number[][];
  act: Record<number, Act>;
  fx: Record<number, { hero: number; cue: number }>;
  pop: Record<number, { text: string; bad?: boolean; cue: number }>;
  note: string;
  boom: number; // tile that just blew up
  busy: boolean;
};
const rest = (g: Game): Shown => ({
  grow: g.Players.map((p) => p.Grow),
  hand: g.Players.map((p) => p.Hand),
  act: {},
  fx: {},
  pop: {},
  note: "",
  boom: -1,
  busy: false,
});

export function describe(e: GameEvent, g: Game, name: (i: number) => string) {
  const who = e.Seat >= 0 ? name(e.Seat) : "", // a new board has no seat
    up = e.To - e.From;
  switch (e.Kind) {
    case "open":
      return `${who} ได้รูน${heroes[e.Rune].element}`;
    case "bomb":
      if (e.Saved) return `${who} เจอระเบิด แต่เกราะรากกันไว้!`;
      return e.Runes.length ? `${who} เจอระเบิด! รูนหาย ${e.Runes.length} อัน` : `${who} เจอระเบิด! แต่ในมือว่างอยู่`;
    case "feed":
      return `${who} ป้อน ${e.Runes.length} อัน มังกรโต +${up}`;
    case "hold":
      return `${who} ถือรูนไว้ ลุ้นต่อตาหน้า`;
    case "renew":
      return "แผ่นใกล้หมด เปลี่ยนกระดานใหม่!";
  }
  const h = g.Players[e.Seat].Hero,
    you = e.Target >= 0 ? name(e.Target) : "";
  const what = {
    [EMBER]: `อุ่นไข่`,
    [MARIN]: `แช่แข็งมังกรของ ${you}`,
    [SYLVAN]: `สร้างเกราะราก`,
    [ZEPHYR]: `สลับรูนทั้งมือกับ ${you}`,
    [SOL]: `แอบดูใต้หิน 1 แผ่น`,
    [NYX]: `แอบกินรูนของ ${you}`,
  }[h];
  return `${who} ${what}` + (up ? ` มังกรโต +${up}` : "");
}

/** Acts out what happened since the last update, one event at a time. */
export function useShow(g: Game, name: (i: number) => string) {
  const [shown, set] = useState(() => rest(g));
  const now = useRef({ last: -1, queue: [] as GameEvent[], timers: [] as number[], busy: false, cue: 0, g, name });
  useEffect(() => {
    const s = now.current;
    s.g = g;
    s.name = name;
    const newest = g.Log.at(-1)?.Seq ?? 0;
    const later = (ms: number, f: () => void) => s.timers.push(window.setTimeout(f, ms));
    const sync = () => {
      s.busy = false;
      set((x) => ({ ...rest(s.g), note: x.note }));
    };
    const step = () => {
      s.timers = [];
      const e = s.queue.shift();
      if (!e) return sync();
      s.busy = true;
      const cue = ++s.cue,
        i = e.Seat,
        goal = s.g.Goal;
      const act = (seat: number, move: Move, stage?: number) => set((x) => ({ ...x, act: { ...x.act, [seat]: { move, cue: ++s.cue, stage } } }));
      const pop = (seat: number, text: string, bad = false) => set((x) => ({ ...x, pop: { ...x.pop, [seat]: { text, bad, cue } } }));
      const hands = (f: (h: number[][]) => void) =>
        set((x) => {
          const h = x.hand.map((a) => [...a]);
          f(h);
          return { ...x, hand: h };
        });
      set((x) => ({ ...x, busy: true, act: {}, fx: {}, pop: {}, boom: -1, note: describe(e, s.g, s.name) }));
      // Growing may cross one birthday or even two; each gets its own flash.
      const rise = (at: number) => {
        const a = stageOf(e.From, goal),
          b = stageOf(e.To, goal);
        later(at, () => {
          set((x) => ({ ...x, grow: x.grow.map((v, k) => (k === i ? e.To : v)) }));
          if (e.To > e.From) pop(i, `+${e.To - e.From}`);
        });
        for (let k = a; k < b; k++)
          later(at + (k - a) * 1750, () => {
            act(i, "evolve", k);
            play("grow");
          });
        return at + (b - a) * 1750;
      };
      let end = 300;
      switch (e.Kind) {
        case "open":
          play("open");
          hands((h) => h[i].push(e.Rune));
          end = 550;
          break;
        case "bomb":
          play("bomb");
          set((x) => ({ ...x, boom: e.Tile }));
          act(i, "bomb");
          if (e.Saved) pop(i, "เกราะกันไว้!");
          else {
            pop(i, e.Runes.length ? `รูนหาย ${e.Runes.length}` : "ตูม!", true);
            later(350, () => hands((h) => (h[i] = [])));
          }
          end = 1550;
          break;
        case "feed": {
          act(i, "eat");
          later(420, () => {
            play("eat");
            hands((h) => (h[i] = []));
          });
          end = rise(1000);
          end = end > 1000 ? end : 1500;
          break;
        }
        case "skill": {
          play("skill");
          const hero = s.g.Players[i].Hero,
            on = e.Target >= 0 ? e.Target : i;
          set((x) => ({ ...x, fx: { [on]: { hero, cue }, ...(hero === ZEPHYR ? { [i]: { hero, cue } } : {}) } }));
          if (hero !== NYX && painted(s.g.Players[i].Colour)) act(i, "breath");
          if (hero === MARIN) later(700, () => act(on, "frozen"));
          if (hero === ZEPHYR) later(800, () => hands((h) => ([h[i], h[on]] = [h[on], h[i]])));
          if (hero === NYX)
            later(800, () => {
              hands((h) => h[on].splice(h[on].indexOf(e.Rune), 1));
              act(i, "eat");
              pop(on, "โดนกิน!", true);
            });
          end = Math.max(1700, rise(1300));
          break;
        }
        case "renew":
          end = 800;
      }
      later(end, step);
    };
    const fresh = g.Log.filter((e) => e.Seq > s.last);
    // First look, a new match, or too far behind: just show how things stand.
    if (s.last < 0 || newest < s.last || fresh.length + s.queue.length > 8) {
      s.timers.forEach(clearTimeout);
      s.queue = [];
      s.last = newest;
      sync();
      return;
    }
    s.last = newest;
    s.queue.push(...fresh);
    if (!s.busy) {
      if (s.queue.length) step();
      else sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);
  useEffect(() => {
    const s = now.current;
    return () => {
      s.timers.forEach(clearTimeout);
      s.queue = [];
      s.busy = false;
      s.last = -1;
    };
  }, []);
  return shown;
}
