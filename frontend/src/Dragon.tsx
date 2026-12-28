import { memo, type CSSProperties } from "react";
import { heroes } from "./heroes";

export type Move = "idle" | "eat" | "happy" | "bomb" | "frozen" | "win" | "evolve" | "peek" | "breath";
const EGG = ["idle", "eat", "bomb", "frozen", "peek"];
const DRAGON = ["idle", "eat", "happy", "bomb", "frozen", "win"];
// Every hatched dragon is hand-painted; an egg has no colour yet.
export const painted = (colour: number) => colour >= 0;
const SIZE = ["", "baby", "teen", "adult"];
const LOOPS = new Set<Move>(["idle", "happy", "win", "peek"]);
const TIME: Partial<Record<Move, number>> = { idle: 1.7, happy: 0.95, win: 1.3, peek: 2.2, eat: 1.4, bomb: 1.4, frozen: 1.1, evolve: 1.7, breath: 1.3 };

// Browsers keep the sheets for a week; raise this when any of them is redrawn.
const VERSION = "?8";
function strip(sheet: string, row: number, rows: number, frames: number, seconds: number, loop: boolean, delay = 0): CSSProperties {
  return {
    backgroundImage: `url(/sprites/${sheet}.webp${VERSION})`,
    backgroundSize: `${frames * 100}% ${rows * 100}%`,
    backgroundPositionY: `${(row / (rows - 1)) * 100}%`,
    animation: `strip ${seconds}s steps(${frames}, jump-none) ${delay}s ${loop ? "infinite" : "1 both"}`,
  };
}

// Small ones are drawn small, so they come closer to fill the nest.
const ZOOM = [1.4, 1.3, 1.1, 1],
  PAINTED = [1.4, 1.12, 1.06, 1.06];
/** One dragon. For "evolve", stage is the one it is growing out of. */
export const Dragon = memo(function Dragon({ colour, stage, move, cue = 0, late = 0 }: { colour: number; stage: number; move: Move; cue?: number; late?: number }) {
  const key = heroes[Math.max(0, colour)].key,
    art = painted(colour) && (stage > 0 || move === "evolve");
  let style: CSSProperties;
  if (move === "evolve") style = strip(`${key}-evolve`, stage, 3, 16, TIME.evolve!, false);
  else if (stage === 0) {
    const row = EGG.indexOf(move === "happy" || move === "win" || move === "breath" ? "peek" : move);
    style = strip("egg", row, 5, 12, TIME[move]!, LOOPS.has(move), move === "idle" ? -late : 0);
  } else {
    const m = move === "peek" || (move === "breath" && !art) ? "happy" : move;
    style = strip(`${key}-${SIZE[stage]}`, m === "breath" ? 6 : DRAGON.indexOf(m), art ? 7 : 6, 12, TIME[m]!, LOOPS.has(m), m === "idle" ? -late : 0);
  }
  const near = painted(colour) ? PAINTED : ZOOM;
  const zoom = { "--from": near[stage], "--to": near[move === "evolve" ? stage + 1 : stage] } as CSSProperties;
  const lap = art && stage >= 2 && move === "idle" ? `, lap 11s ${3 - late}s infinite` : "";
  return (
    <span className={"sprite pet" + (art ? " painted" : "")} key={move + cue} style={{ ...style, ...zoom, animation: style.animation + ", swell 1.7s both" + lap }} data-move={move} data-stage={stage}>
      {art && move === "breath" && <span className={"flame " + key} style={strip(`${key}-breath`, 0, 2, 12, TIME.breath!, false)} />}
    </span>
  );
});

export function SkillFx({ hero, cue }: { hero: number; cue: number }) {
  return <span className="sprite fx" key={cue} style={strip("skills", hero, 6, 16, 1.6, false)} />;
}

let loaded = false;
/** Fetch the sheets early, one after another, so no dragon blinks when it first moves. */
export function preload() {
  if (loaded) return;
  loaded = true;
  const names = ["egg", "skills", "fire-breath", "water-breath", "earth-breath", "wind-breath", "light-breath", "dark-breath", ...heroes.map((h) => h.key + "-evolve"), ...["baby", "teen", "adult"].flatMap((s) => heroes.map((h) => `${h.key}-${s}`))];
  const next = () => {
    const n = names.shift();
    if (!n) return;
    const i = new Image();
    i.onload = i.onerror = next;
    i.src = `/sprites/${n}.webp${VERSION}`;
  };
  next();
  next();
}
