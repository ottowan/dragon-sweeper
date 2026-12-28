import { useEffect, useRef, useState } from "react";
import { Dragon } from "./Dragon";
import { EmoteBar } from "./Emotes";
import { Guide } from "./Guide";
import { face, heroes } from "./heroes";
import { Modal } from "./Modal";
import Play from "./Play";
import { uid } from "./rules";
import { play, sound, wake } from "./sound";
import type { Emote, Room, Send } from "./types";

type Session = { Code: string; Token: string; Name?: string; Avatar?: number; Pace?: number };
const KEY = "dragon-seat";
const restored = JSON.parse(sessionStorage.getItem(KEY) || "null") as Session | null;
const errors: Record<string, string> = {
  expired: "ห้องหมดอายุ หรือเปิดเกมนี้จากอีกหน้าต่าง",
  missing: "ไม่พบรหัสห้องนี้",
  full: "ห้องเต็มแล้ว",
  started: "ห้องนี้เริ่มเกมไปแล้ว",
  invalid: "กดไม่ทัน หรือทำตอนนี้ไม่ได้",
  network: "เชื่อมต่อไม่ได้ ลองอีกครั้ง",
};
let emoteId = 0;

export default function App() {
  const [session, setSession] = useState(restored),
    [room, update] = useState<Room>(),
    [offset, clock] = useState(0),
    [online, status] = useState(false),
    [error, warn] = useState(""),
    [waiting, queue] = useState(0),
    [busy, loading] = useState(false),
    [emotes, react] = useState<Emote[]>([]);
  const [modal, show] = useState(localStorage.dragonGuide ? "" : "guide"),
    [noisy, hear] = useState(sound.on);
  const [name, setName] = useState<string>(localStorage.dragonName ?? ""),
    [hero, pick] = useState(0),
    [bots, setBots] = useState(3),
    [pace, setPace] = useState(30),
    [code, setCode] = useState("");
  const socket = useRef<WebSocket | null>(null);
  const g = room?.Game;

  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => warn(""), 4000);
    return () => clearTimeout(id);
  }, [error]);
  useEffect(() => {
    if (!session) return;
    let active = true,
      retry = 0;
    const auth = { ...session };
    const lost = () => {
      active = false;
      sessionStorage.removeItem(KEY);
      setSession(null);
      update(undefined);
      status(false);
      queue(0);
      warn("expired");
    };
    function connect() {
      const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws/" + auth.Code);
      socket.current = ws;
      ws.onopen = () => active && ws.send(JSON.stringify(auth));
      ws.onmessage = (e) => {
        if (!active) return;
        const d = JSON.parse(e.data);
        if (d.Error === "expired") return lost();
        status(true);
        if (d.Emote) {
          const emote: Emote = { ...d.Emote, id: ++emoteId };
          react((a) => [...a.filter((x) => x.Seat !== emote.Seat), emote]);
          setTimeout(() => react((a) => a.filter((x) => x.id !== emote.id)), 2600);
        } else if (d.Queue) queue(d.Queue);
        else if (d.Matched) {
          auth.Code = d.Matched;
          sessionStorage.setItem(KEY, JSON.stringify(auth));
        } else {
          clock(d.Now - Date.now());
          update(d);
          if (d.Error) warn(d.Error);
        }
      };
      ws.onclose = (e) => {
        if (!active) return;
        if (e.code === 4001) return lost();
        status(false);
        retry = window.setTimeout(connect, 1300);
      };
    }
    connect();
    return () => {
      active = false;
      clearTimeout(retry);
      socket.current?.close();
    };
  }, [session]);

  const send: Send = (Type, extra = {}) => {
    if (socket.current?.readyState === 1) socket.current.send(JSON.stringify({ Type, RequestID: uid(), ...extra }));
  };
  function leave() {
    send("leave");
    sessionStorage.removeItem(KEY);
    setSession(null);
    update(undefined);
    status(false);
    queue(0);
    show("");
  }
  async function enter(kind: "solo" | "room" | "join" | "queue") {
    localStorage.dragonName = name.trim();
    const p = { Name: name.trim() || "นักเลี้ยงมังกร", Avatar: hero, Pace: pace, Bots: kind === "solo" ? bots : 0 };
    warn("");
    if (kind === "queue") return setSession({ ...p, Code: "queue", Token: uid() });
    loading(true);
    try {
      const r = await fetch("/api/rooms" + (kind === "join" ? `/${code.trim().toUpperCase()}/join` : ""), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      });
      const d = await r.json();
      if (!r.ok) return warn(d.Error || "network");
      sessionStorage.setItem(KEY, JSON.stringify(d));
      setSession(d);
    } catch {
      warn("network");
    } finally {
      loading(false);
    }
  }
  const h = heroes[hero];
  const paces = (value: number, set: (v: number) => void, disabled = false) => (
    <div className="chips" role="group" aria-label="เวลาต่อตา">
      <span>เวลาต่อตา</span>
      {[15, 30, 60].map((s) => (
        <button key={s} disabled={disabled} aria-pressed={value === s} onClick={() => set(s)}>
          {s} วิ
        </button>
      ))}
    </div>
  );
  return (
    <main
      className={g ? "playing" : ""}
      onClickCapture={(e) => {
        wake();
        if ((e.target as HTMLElement).closest("button:not(.tile):not(:disabled)")) play("tap");
      }}
    >
      <div className="hills" aria-hidden="true" />
      <nav>
        <strong>
          Dragon <span>Sweeper</span>
        </strong>
        <div>
          {g && <EmoteBar send={(Emote) => send("emote", { Emote })} />}
          <button className="round" aria-label="วิธีเล่น" onClick={() => show("guide")}>
            ?
          </button>
          <button
            className="round"
            aria-label={noisy ? "ปิดเสียง" : "เปิดเสียง"}
            onClick={() => {
              sound.on = !noisy;
              localStorage.sound = noisy ? "off" : "on";
              hear(!noisy);
            }}
          >
            {noisy ? "🔊" : "🔇"}
          </button>
          {session && (
            <button className="small" onClick={() => (g && g.Phase !== "over" ? show("leave") : leave())}>
              ออก
            </button>
          )}
        </div>
      </nav>
      {error && (
        <div className="toast" role="alert">
          {errors[error] ?? errors.network}
        </div>
      )}
      {session && !online && !!room && <div className="toast wait">กำลังเชื่อมต่อใหม่…</div>}

      {!session ? (
        <div className="home">
          <section className="show">
            <h1>
              Dragon <span>Sweeper</span>
            </h1>
            <p>เปิดหินหาอาหาร หลบระเบิด เลี้ยงมังกรให้โตก่อนเพื่อน</p>
            <div className="pair" key={hero}>
              <img src={`/heroes/${h.key}.webp`} alt={h.name} />
              <span className="dragon">
                <Dragon colour={hero} stage={1} move="happy" />
              </span>
            </div>
          </section>
          <section className="card">
            <div className="heroes" role="group" aria-label="เลือกตัวละคร">
              {heroes.map((x, i) => (
                <button key={x.key} className={"hero " + x.key} aria-label={x.name} aria-pressed={i === hero} onClick={() => pick(i)}>
                  <img src={face(i)} alt="" />
                </button>
              ))}
            </div>
            <p className="about">
              <b>
                {h.name} · {h.skill}
              </b>
              {h.text}
            </p>
            <input aria-label="ชื่อของคุณ" placeholder="ชื่อของคุณ" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
            {paces(pace, setPace)}
            <div className="chips" role="group" aria-label="จำนวนบอท">
              <span>บอท</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-pressed={bots === n} aria-label={`บอท ${n} ตัว`} onClick={() => setBots(n)}>
                  {n}
                </button>
              ))}
            </div>
            <button className="go" disabled={busy} onClick={() => enter("solo")}>
              เล่นกับบอทเลย
            </button>
            <div className="row">
              <button disabled={busy} onClick={() => enter("room")}>
                สร้างห้องชวนเพื่อน
              </button>
              <button disabled={busy} onClick={() => enter("queue")}>
                สุ่มหาคนเล่น
              </button>
            </div>
            <form
              className="row join"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) void enter("join");
              }}
            >
              <input aria-label="รหัสห้อง" placeholder="รหัสห้อง" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              <button disabled={busy || code.trim().length < 6}>เข้าห้อง</button>
            </form>
          </section>
        </div>
      ) : g ? (
        <Play key={room.Code} room={room} g={g} offset={offset} send={send} emotes={emotes} leave={leave} />
      ) : room ? (
        <Lobby room={room} send={send} paces={paces} />
      ) : (
        <section className="card alone">
          <span className="dragon">
            <Dragon colour={0} stage={0} move="peek" />
          </span>
          <h2>{session.Code === "queue" ? "กำลังหาเพื่อนเล่น" : "กำลังเข้าห้อง"}</h2>
          {session.Code === "queue" && <p>{waiting > 1 ? `เจอแล้ว ${waiting} คน เริ่มในไม่กี่วินาที` : "รอคนที่สองเข้ามา"}</p>}
        </section>
      )}
      {modal === "guide" && (
        <Guide
          close={() => {
            localStorage.dragonGuide = "1";
            show("");
          }}
        />
      )}
      {modal === "leave" && (
        <Modal title="ออกจากเกมนี้?" close={() => show("")}>
          <p>บอทจะเล่นแทนคุณ และกลับเข้ามาไม่ได้</p>
          <div className="row">
            <button onClick={() => show("")}>เล่นต่อ</button>
            <button className="danger" onClick={leave}>
              ออกจากเกม
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Lobby({ room, send, paces }: { room: Room; send: Send; paces: (v: number, set: (v: number) => void, disabled?: boolean) => React.ReactNode }) {
  const [copied, mark] = useState(false);
  const host = room.Host === room.Me,
    me = room.Seats[room.Me];
  const ready = room.Seats.length > 1 && room.Seats.every((s, i) => i === room.Host || (s.Ready && s.Connected));
  return (
    <section className="card lobby">
      <button
        className="code"
        aria-label={"คัดลอกรหัสห้อง " + room.Code}
        onClick={() => {
          const done = () => mark(true);
          if (navigator.clipboard) navigator.clipboard.writeText(room.Code).then(done, () => window.prompt("คัดลอกรหัสห้อง", room.Code));
          else window.prompt("คัดลอกรหัสห้อง", room.Code);
        }}
      >
        <small>{copied ? "คัดลอกแล้ว ส่งให้เพื่อนได้เลย" : "รหัสห้อง แตะเพื่อคัดลอก"}</small>
        {room.Code}
      </button>
      <ul className="seats">
        {room.Seats.map((s, i) => (
          <li key={i} className={heroes[s.Avatar].key}>
            <img src={face(s.Avatar)} alt="" />
            <b>
              {i === room.Me ? s.Name + " (คุณ)" : s.Name}
              <small>{s.Bot ? "บอท" : i === room.Host ? "หัวหน้าห้อง" : !s.Connected ? "หลุดอยู่" : s.Ready ? "พร้อมแล้ว" : "ยังไม่พร้อม"}</small>
            </b>
            {host && s.Bot && (
              <button className="round" aria-label={"เอาบอท " + s.Name + " ออก"} onClick={() => send("unbot", { Index: i })}>
                ✕
              </button>
            )}
          </li>
        ))}
        {host && room.Seats.length < 6 && (
          <li>
            <button onClick={() => send("bot")}>+ เพิ่มบอท</button>
          </li>
        )}
      </ul>
      <div className="heroes" role="group" aria-label="เปลี่ยนตัวละคร">
        {heroes.map((x, i) => (
          <button
            key={x.key}
            className={"hero " + x.key}
            aria-label={x.name}
            aria-pressed={i === me.Avatar}
            disabled={i !== me.Avatar && room.Seats.some((s) => s.Avatar === i)}
            onClick={() => send("hero", { Index: i })}
          >
            <img src={face(i)} alt="" />
          </button>
        ))}
      </div>
      <p className="about">
        <b>
          {heroes[me.Avatar].name} · {heroes[me.Avatar].skill}
        </b>
        {heroes[me.Avatar].text}
      </p>
      {paces(room.Pace, (Pace) => send("pace", { Pace }), !host)}
      {host ? (
        <button className="go" disabled={!ready} onClick={() => send("start")}>
          {ready ? "เริ่มเกม" : room.Seats.length < 2 ? "รอเพื่อน หรือเพิ่มบอท" : "รอเพื่อนกดพร้อม"}
        </button>
      ) : (
        <button className="go" aria-pressed={me.Ready} onClick={() => send("ready")}>
          {me.Ready ? "พร้อมแล้ว (แตะเพื่อยกเลิก)" : "พร้อมเล่น"}
        </button>
      )}
    </section>
  );
}
