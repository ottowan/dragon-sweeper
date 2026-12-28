import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Dragon, SkillFx, preload, type Move } from "./Dragon";
import { Bubble } from "./Emotes";
import { CURSE, EMBER, MARIN, NYX, SOL, SYLVAN, face, heroes, runeArt, stages } from "./heroes";
import { Modal } from "./Modal";
import { meal, ranking, stageOf, targets } from "./rules";
import { useShow, type Shown } from "./show";
import { play } from "./sound";
import type { Emote, Game, Room, Send } from "./types";

type Name = (i: number) => string;

function useClock(offset: number) {
  const [now, tick] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now() + offset), 200);
    return () => clearInterval(id);
  }, [offset]);
  return now;
}

function Hand({ runes, slots = true }: { runes: number[]; slots?: boolean }) {
  return (
    <span className="hand" role="img" aria-label={runes.length ? "ในมือ: " + runes.map((r) => heroes[r].element).join(" ") : "มือว่าง"}>
      {runes.map((r, i) => (
        <img key={i} src={runeArt(r)} alt="" />
      ))}
      {slots && Array.from({ length: Math.max(0, 4 - runes.length) }, (_, i) => <i key={i} />)}
    </span>
  );
}

function Bar({ grow, goal }: { grow: number; goal: number }) {
  return (
    <span className="bar" role="img" aria-label={`โต ${grow} จาก ${goal}`}>
      <i style={{ width: Math.min(100, (grow / goal) * 100) + "%" }} />
      <b>
        {grow}/{goal}
      </b>
    </span>
  );
}

function Nest({ i, room, g, shown, name, emote, big }: { i: number; room: Room; g: Game; shown: Shown; name: Name; emote?: Emote; big?: boolean }) {
  const p = g.Players[i],
    seat = room.Seats[i],
    act = shown.act[i],
    fx = shown.fx[i],
    pop = shown.pop[i];
  const over = g.Phase === "over" && !shown.busy;
  const move: Move = act?.move ?? (over ? (g.Winners.includes(i) ? "win" : "idle") : p.Frozen && !shown.busy ? "frozen" : "idle");
  const stage = act?.stage ?? stageOf(shown.grow[i], g.Goal);
  return (
    <section
      className={"nest " + heroes[p.Hero].key + (big ? " big" : "") + (g.Turn === i && !over ? " turn" : "") + (seat.Connected ? "" : " gone")}
      aria-label={name(i)}
      aria-current={g.Turn === i && !over ? "true" : undefined}
    >
      <header>
        <img src={face(p.Hero)} alt="" />
        <b>{i === room.Me ? "คุณ" : seat.Name}</b>
        {p.Shield && (
          <span title="เกราะราก กันระเบิดครั้งต่อไป" role="img" aria-label="มีเกราะราก">
            🛡️
          </span>
        )}
        {p.Frozen && (
          <span title="โดนแช่แข็ง ตาหน้าป้อนไม่ได้" role="img" aria-label="โดนแช่แข็ง">
            ❄️
          </span>
        )}
      </header>
      <div className="dragon">
        <Dragon colour={p.Colour} stage={stage} move={move} cue={act?.cue} late={i * 0.29} />
        {fx && <SkillFx hero={fx.hero} cue={fx.cue} />}
        {pop && (
          <strong className={"pop" + (pop.bad ? " bad" : "")} key={pop.cue + pop.text}>
            {pop.text}
          </strong>
        )}
        <Bubble emote={emote} />
      </div>
      <Bar grow={shown.grow[i]} goal={g.Goal} />
      <Hand runes={shown.hand[i]} />
    </section>
  );
}

function Board({ g, shown, live, peek, flags, flag, open }: { g: Game; shown: Shown; live: boolean; peek: boolean; flags: Set<number>; flag: (i: number) => void; open: (i: number) => void }) {
  const press = useRef({ timer: 0, held: false });
  return (
    <div className={"board" + (live ? " live" : "") + (peek ? " peek" : "") + (shown.boom >= 0 ? " shake" : "")} style={{ "--n": g.Width } as CSSProperties}>
      {g.Board.map((t, i) => {
        const at = `แถว ${Math.floor(i / g.Width) + 1} ช่อง ${(i % g.Width) + 1}`;
        if (t.Open) {
          const bomb = t.Kind === CURSE;
          return (
            <span key={i} className={"tile open" + (bomb ? " bomb" : "") + (shown.boom === i ? " boom" : "") + (t.Kind >= 0 ? " " + heroes[t.Kind].key : "")} role="img" aria-label={at + (bomb ? " ระเบิด" : ` เลข ${t.Clue}`)}>
              {bomb ? <img src="/tiles/curse.webp" alt="" /> : t.Kind >= 0 && <img className="faint" src={runeArt(t.Kind)} alt="" />}
              {!bomb && t.Clue > 0 && <b className={"n" + t.Clue}>{t.Clue}</b>}
            </span>
          );
        }
        const seen = g.Seen[i],
          flagged = flags.has(i);
        return (
          <button
            key={i}
            className={"tile" + (seen === undefined ? "" : seen === CURSE ? " seen danger" : " seen")}
            aria-label={at + (flagged ? " ปักธง" : seen === undefined ? "" : seen === CURSE ? " แอบเห็นระเบิด" : " แอบเห็นรูน" + heroes[seen].element)}
            onClick={() => {
              if (press.current.held) {
                press.current.held = false;
                return;
              }
              if (!flagged || peek) open(i);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (!press.current.held) flag(i);
            }}
            onPointerDown={(e) => {
              press.current.held = false;
              if (e.pointerType !== "touch") return;
              press.current.timer = window.setTimeout(() => {
                press.current.held = true;
                flag(i);
              }, 420);
            }}
            onPointerUp={() => clearTimeout(press.current.timer)}
            onPointerLeave={() => clearTimeout(press.current.timer)}
            onPointerCancel={() => clearTimeout(press.current.timer)}
          >
            <img src={`/tiles/stone${i % 3}.webp`} alt="" draggable={false} />
            {seen !== undefined && <img className="ghost" src={seen === CURSE ? "/tiles/curse.webp" : runeArt(seen)} alt="" />}
            {flagged && <span className="flag">🚩</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function Play({ room, g, offset, send, emotes, leave }: { room: Room; g: Game; offset: number; send: Send; emotes: Emote[]; leave: () => void }) {
  const me = room.Me,
    my = g.Players[me],
    hero = heroes[my.Hero];
  const name: Name = (i) => (i === me ? "คุณ" : room.Seats[i].Name);
  const shown = useShow(g, name);
  const now = useClock(offset);
  const [mode, setMode] = useState<"" | "peek" | "target">(""),
    [prey, setPrey] = useState(-1),
    [flagging, setFlagging] = useState(false),
    [board, setFlags] = useState({ id: g.Boards, at: new Set<number>() }),
    [seenEnd, hideEnd] = useState(0);
  const flags = board.id === g.Boards ? board.at : new Set<number>();
  const flag = (i: number) => {
    const at = new Set(flags);
    if (!at.delete(i)) at.add(i);
    setFlags({ id: g.Boards, at });
  };
  const over = g.Phase === "over";
  const mine = !over && g.Turn === me;
  const live = mine && !shown.busy;
  const act = (type: string, extra = {}) => {
    send(type, { PhaseID: g.PhaseID, ...extra });
    setMode("");
    setPrey(-1);
  };
  const full = my.Hand.length === 4;
  const canSkill = live && g.Phase === "open" && !g.Skilled && my.Uses > 0;
  const prankable = hero.prank ? targets(g, me) : [];
  const blocked = !hero.prank
    ? my.Hero === SYLVAN && my.Shield
      ? "มีเกราะอยู่แล้ว"
      : ""
    : prankable.length
      ? ""
      : my.Hero === MARIN
        ? "ไม่มีมังกรที่โตเท่าเราให้แช่แข็ง"
        : "คนที่โตเท่าเราหรือกว่ายังไม่มีรูน";
  // A choice left open when the turn passes must not carry over.
  const [phase, setPhase] = useState(g.PhaseID);
  if (phase !== g.PhaseID) {
    setPhase(g.PhaseID);
    setMode("");
    setPrey(-1);
  }
  useEffect(preload, []);
  useEffect(() => {
    if (live && g.Phase === "open") play("turn");
  }, [live, g.Phase]);
  const ended = over && !shown.busy;
  useEffect(() => {
    if (ended) play("win");
  }, [ended]);
  function useMySkill() {
    if (my.Hero === SOL) setMode("peek");
    else if (hero.prank) {
      setMode("target");
      if (prankable.length === 1 && my.Hero === NYX) setPrey(prankable[0]);
    } else act("skill");
  }
  function hit(i: number) {
    const hand = g.Players[i].Hand;
    if (my.Hero === NYX && new Set(hand).size > 1) setPrey(i);
    else act("skill", { Target: i, Take: 0 });
  }
  const left = Math.max(0, Math.ceil((g.Deadline - Math.max(now, g.Ready)) / 1000));
  const intro = g.Round === 1 && !g.Log.length && now < g.Ready;
  const worth = meal(my.Hand);
  const risk = my.Hand.length;
  const head = over
    ? "จบเกมแล้ว!"
    : intro
      ? `สุ่มได้แล้ว! ${name(g.Turn)}เริ่มก่อน`
      : mode === "peek"
        ? "แตะหินที่อยากแอบดู"
        : !live
          ? shown.busy
            ? shown.note
            : `ตาของ ${name(g.Turn)}`
          : g.Phase === "choose"
            ? "ป้อนเลย หรือถือไว้ลุ้นต่อ?"
            : full
              ? my.Frozen
                ? "มังกรโดนแช่แข็ง ตานี้ต้องถือไว้ก่อน"
                : "รูนครบ 4 แล้ว ป้อนได้เลย!"
              : my.Frozen
                ? "ตาคุณ! เปิด 1 แผ่น (ตานี้ป้อนไม่ได้)"
                : "ตาคุณ! เปิดหิน 1 แผ่น";
  const others = g.Players.map((_, i) => (me + i) % g.Players.length).slice(1);
  const bubble = (i: number) => emotes.find((e) => e.Seat === i);
  const nest = (i: number, big = false) => <Nest key={i} {...{ i, room, g, shown, name, big }} emote={bubble(i)} />;
  return (
    <div className={"play seats" + g.Players.length}>
      <div className="others">{others.map((i) => nest(i))}</div>
      <div className="middle">
        <div className={"banner" + (live ? " mine" : "") + (shown.busy && shown.boom >= 0 ? " bad" : "")} role="status">
          <b>{head}</b>
          {!over && <time className={live && left <= 5 ? "hurry" : ""}>{shown.busy || intro ? "…" : left}</time>}
        </div>
        <Board g={g} shown={shown} live={live && g.Phase === "open" && !full} peek={mode === "peek"} flags={flags} flag={flag} open={(i) => {
            if (mode === "peek") {
              if (g.Seen[i] === undefined) act("skill", { Index: i });
            } else if (flagging) flag(i);
            else if (live && g.Phase === "open" && !full) act("open", { Index: i });
          }}
        />
        <div className="under">
          <span>รอบ {g.Round}</span>
          <span title="ระเบิดที่ยังซ่อนอยู่">💣 เหลือ {g.Curses - g.Found}</span>
          <button className="small" aria-pressed={flagging} onClick={() => setFlagging(!flagging)}>
            🚩 ปักธง
          </button>
        </div>
      </div>
      <div className="yours">
        {nest(me, true)}
        <div className="actions">
          {g.Phase === "choose" && mine ? (
            <>
              <button className="feed" disabled={!live} onClick={() => act("feed")}>
                <span>🍖 ป้อนเลย โต +{my.Meal}</span>
                <small>{worth.bonus ? `สีซ้ำ ${worth.same} อัน แถม ${worth.bonus}` : `รูน ${my.Hand.length} อัน อันละ 2`}</small>
              </button>
              <button className="keep" disabled={!live} onClick={() => act("hold")}>
                <span>✋ ถือไว้</span>
                <small>เจอระเบิดหาย {risk} อัน</small>
              </button>
            </>
          ) : live && full ? (
            <button className={my.Frozen ? "keep" : "feed"} onClick={() => act("open")}>
              <span>{my.Frozen ? "❄️ จบตา" : `🍖 ป้อนเลย โต +${my.Meal}`}</span>
            </button>
          ) : null}
          {!(g.Phase === "choose" && mine) &&
            (mode === "peek" ? (
              <button className="skill" onClick={() => setMode("")}>
                <span>ยกเลิก</span>
              </button>
            ) : (
              <button className="skill" disabled={!canSkill || !!blocked} onClick={useMySkill}>
                <span>
                  ✨ {hero.skill} {my.Uses > 0 && my.Bonus > 0 && <em>โต +{my.Bonus}</em>}
                </span>
                <small>{!my.Uses ? "ใช้ครบแล้ว" : canSkill && blocked ? blocked : my.Hero === EMBER ? `เหลือ ${my.Uses} ครั้ง` : `${hero.text} · เหลือ ${my.Uses} ครั้ง`}</small>
              </button>
            ))}
        </div>
      </div>
      {mode === "target" && (
        <Modal title={prey < 0 ? hero.skill + ": เลือกเพื่อน" : "กินรูนอันไหนดี?"} close={() => setMode("")}>
          {prey < 0 ? (
            <div className="prey">
              {prankable.map((i) => (
                <button key={i} onClick={() => hit(i)}>
                  <span className="dragon">
                    <Dragon colour={g.Players[i].Colour} stage={g.Players[i].Stage} move="idle" />
                  </span>
                  <b>{name(i)}</b>
                  <small>โต {g.Players[i].Grow}</small>
                  <Hand runes={g.Players[i].Hand} slots={false} />
                </button>
              ))}
            </div>
          ) : (
            <div className="prey">
              {g.Players[prey].Hand.map((r, k) => (
                <button key={k} onClick={() => act("skill", { Target: prey, Take: k })}>
                  <img src={runeArt(r)} alt="" />
                  <b>รูน{heroes[r].element}</b>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
      {ended && seenEnd !== g.PhaseID && (
        <Modal title={g.Winners.includes(me) ? "มังกรคุณโตก่อนใคร!" : `${g.Winners.map(name).join(" และ ")} ชนะ!`} close={() => hideEnd(g.PhaseID)}>
          <ol className="ranks">
            {ranking(g).map(({ seat: i, grow, place }) => (
              <li key={i} className={i === me ? "me" : ""}>
                <b>{place}</b>
                <span className="dragon">
                  <Dragon colour={g.Players[i].Colour} stage={stageOf(grow, g.Goal)} move={place === 1 ? "win" : "idle"} />
                </span>
                <span>
                  <b>{name(i)}</b>
                  <small>
                    {stages[stageOf(grow, g.Goal)]} · โต {grow}
                  </small>
                </span>
              </li>
            ))}
          </ol>
          <div className="row">
            <button onClick={leave}>ออกจากห้อง</button>
            {room.Host === me ? (
              <button className="go" onClick={() => send("rematch")}>
                เล่นอีกตา
              </button>
            ) : (
              <span>รอหัวหน้าห้องเริ่มตาใหม่</span>
            )}
          </div>
        </Modal>
      )}
      {ended && seenEnd === g.PhaseID && (
        <button className="go again" onClick={() => hideEnd(0)}>
          ดูผลและเล่นอีกตา
        </button>
      )}
    </div>
  );
}
