package game

import (
	secure "crypto/rand"
	"encoding/binary"
	"math/rand/v2"
)

// Paces are the seconds a turn may take. The middle one is the default.
var Paces = []int{15, 30, 60}

// Hidden is the kind shown for a closed tile.
const Hidden = -9

// Match is a game on the clock.
type Match struct {
	*Game
	Pace     int
	PhaseID  int64 // goes up with every move, so late clicks can be told apart
	Deadline int64
	Ready    int64 // when the last move has been acted out on screen
	rng      *rand.Rand
	bot      Bot
}

func Random() *rand.Rand {
	var b [16]byte
	if _, err := secure.Read(b[:]); err != nil {
		panic(err)
	}
	return rand.New(rand.NewPCG(binary.LittleEndian.Uint64(b[:8]), binary.LittleEndian.Uint64(b[8:])))
}

func NewMatch(heroes []int, pace int, now, id int64) *Match {
	r := Random()
	m := &Match{Game: New(heroes, Default(len(heroes)), r), Pace: pace, PhaseID: id + 1, rng: r, bot: Bot{Slip: 0.12, Trust: 0.5}}
	m.Ready = now + 2500 // who goes first is being announced
	m.Deadline = m.Ready + int64(pace)*1000
	return m
}

// Stage is 0 for the egg, then 1, 2 and 3 for a grown dragon.
func (r *Rules) Stage(grow int) int { return min(3, grow*3/r.Goal) }

// length is how long the screen needs to act out an event.
func (m *Match) length(e Event) int64 {
	var n int64
	switch e.Kind {
	case "open":
		return 700
	case "bomb":
		return 1700
	case "feed":
		n = 1700
	case "skill":
		n = 1900
	case "renew":
		return 900
	default:
		return 350
	}
	if up := m.Rules.Stage(e.To) - m.Rules.Stage(e.From); up > 0 {
		n += 1800 * int64(up)
	}
	return n
}

// Play makes one move for the seat whose turn it is.
func (m *Match) Play(a Action, now int64) error {
	last := m.seq
	if err := m.Act(a); err != nil {
		return err
	}
	m.PhaseID++
	m.Ready = max(m.Ready, now)
	for _, e := range m.Log {
		if e.Seq > last {
			m.Ready += m.length(e)
		}
	}
	m.Deadline = m.Ready + int64(m.Pace)*1000
	return nil
}

// Think lets the bot move for the seat whose turn it is.
func (m *Match) Think(now int64) { m.must(m.bot.Move(m.Game, m.rng), now) }

func (m *Match) must(a Action, now int64) {
	if err := m.Play(a, now); err != nil {
		panic(err)
	}
}

// Expire moves for a seat that ran out of time: a random tile, or the safe choice to feed.
func (m *Match) Expire(now int64) bool {
	if m.Phase == "over" || now < m.Deadline {
		return false
	}
	if m.Phase == "choose" {
		m.must(Action{Kind: "feed"}, now)
		return true
	}
	var closed []int
	for i, t := range m.Board {
		if !t.Open {
			closed = append(closed, i)
		}
	}
	m.must(Action{Kind: "open", Tile: closed[m.rng.IntN(len(closed))]}, now)
	return true
}

type PlayerView struct {
	Hero, Grow, Stage, Colour, Uses, Bonus int
	Hand                                   []int
	Meal                                   int // growth if this hand is fed now
	Shield, Frozen, Thawed                 bool
	Reach                                  bool // a prank of the viewer may hit this seat
}

type View struct {
	Players                          []PlayerView
	Board                            []Tile
	Width, Curses, Found             int
	Turn, First, Round, Boards, Goal int
	Phase                            string
	Skilled                          bool
	Log                              []Event
	Seen                             map[int]int // tiles only the viewer has peeked at
	Winners                          []int
	PhaseID, Deadline, Ready         int64
	Pace                             int
}

// View is everything seat i may know.
func (m *Match) View(i int) View {
	v := View{Width: m.Width, Curses: m.Curses, Turn: m.Turn, First: m.First, Round: m.Round, Boards: m.Boards,
		Goal: m.Rules.Goal, Phase: m.Phase, Skilled: m.Skilled, Seen: m.Players[i].Seen,
		PhaseID: m.PhaseID, Deadline: m.Deadline, Ready: m.Ready, Pace: m.Pace, Winners: []int{}, Log: []Event{}}
	for _, t := range m.Board {
		if !t.Open {
			t = Tile{Kind: Hidden}
		} else if t.Kind == Curse {
			v.Found++
		}
		v.Board = append(v.Board, t)
	}
	for j := range m.Players {
		p := &m.Players[j]
		x := PlayerView{Hero: p.Hero, Grow: p.Grow, Stage: m.Rules.Stage(p.Grow), Colour: p.Colour, Uses: p.Uses,
			Hand: append([]int{}, p.Hand...), Meal: m.Rules.Value(p.Hand), Shield: p.Shield, Frozen: p.Frozen, Thawed: p.Thawed, Reach: m.Reach(i, j)}
		if p.Uses > 0 {
			x.Bonus = m.Rules.Bonus(p)
		}
		v.Players = append(v.Players, x)
	}
	for _, e := range m.Log {
		if e.Kind == "skill" && e.Seat != i {
			e.Tile = -1 // where Sol peeked is Sol's secret
		}
		e.Runes = append([]int{}, e.Runes...)
		v.Log = append(v.Log, e)
	}
	if m.Phase == "over" {
		v.Winners = m.Winners()
	}
	return v
}
