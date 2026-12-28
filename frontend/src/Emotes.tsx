import { useEffect, useState } from "react";
import { emotes } from "./rules";
import type { Emote } from "./types";

export function EmoteBar({ send }: { send: (kind: string) => void }) {
  const [open, toggle] = useState(false),
    [resting, rest] = useState(false);
  useEffect(() => {
    if (!resting) return;
    const id = setTimeout(() => rest(false), 1700); // a little longer than the server's gap
    return () => clearTimeout(id);
  }, [resting]);
  return (
    <div className="emotes">
      <button className="round" aria-label="แซวเพื่อน" aria-expanded={open} disabled={resting} onClick={() => toggle(!open)}>
        😂
      </button>
      {open && (
        <div className="emoteList">
          {Object.entries(emotes).map(([kind, [face, label]]) => (
            <button
              key={kind}
              className="round"
              aria-label={label}
              onClick={() => {
                send(kind);
                rest(true);
                toggle(false);
              }}
            >
              {face}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Bubble({ emote }: { emote?: Emote }) {
  return emote ? (
    <span className="bubble" key={emote.id} role="img" aria-label={emotes[emote.Kind][1]}>
      {emotes[emote.Kind][0]}
    </span>
  ) : null;
}
