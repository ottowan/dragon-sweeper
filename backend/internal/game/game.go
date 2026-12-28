// Package game holds the rules of Dragon Sweeper: open tiles, feed the dragon, grow it first.
package game

import (
	"errors"
	"math/rand/v2"
)

// Elements are the six runes. Heroes[k] belongs to Elements[k].
var Elements = []string{"fire", "water", "earth", "wind", "light", "dark"}
var Heroes = []string{"Ember", "Marin", "Sylvan", "Zephyr", "Sol", "Nyx"}

const (
	Ember = iota
	Marin
	Sylvan
	Zephyr
	Sol
	Nyx
)

const (
	Curse  = -1
	Portal = -2
)

// boards: width, curses, portals by number of players (same as Magic Sweeper).
var boards = map[int][3]int{2: {6, 7, 3}, 3: {7, 10, 4}, 4: {8, 13, 5}, 5: {8, 13, 5}, 6: {9, 17, 6}}

// Rules are the numbers that can be tuned.
type Rules struct {
	Meal         [5]int // growth for feeding 0..4 runes at once
	Pair, Triple int    // bonus for the best set of one colour in the meal
	Goal         int    // a grown dragon
	Uses         [6]int // skill uses per game, by hero
	Gain         [6]int // growth that comes with the first use of the skill, by hero
	Again        [6]int // and with the second use
	CatchUp      bool   // pranks only reach dragons at least as big as ours
	Start        [6]int // growth to begin with, by turn order in round 1
	Density      int    // curses per 100 tiles; 0 keeps the Magic Sweeper boards
	Portals      int    // open tiles at the start; 0 keeps the Magic Sweeper boards
}

type Tile struct {
	Kind int // rune index, Curse or Portal
	Open bool
	Clue int
}

type Player struct {
	Hero   int
	Grow   int
	Hand   []int
	Eaten  [6]int
	Last   int // last rune eaten, breaks ties for the dragon's colour
	Colour int // -1 while still an egg
	Uses   int
	Shield bool
	Frozen bool // cannot feed on the next (or current) turn
	Thawed bool // was frozen last turn, so cannot be frozen again yet
	Seen   map[int]int
}

type Action struct {
	Kind   string // skill, open, feed, hold
	Tile   int
	Target int
	Take   int // position in the target's hand
}

type Game struct {
	Rules   Rules
	Players []Player
	Board   []Tile
	Width   int
	Curses  int
	Turn    int
	First   int // seat that started round 1
	Round   int
	Phase   string // open, choose, over
	Skilled bool   // skill already used this turn
	Boards  int
	Log     []Event // what just happened, newest last, for the screen to act out
	seq     int
	rng     *rand.Rand
}

// Event is one thing worth showing.
type Event struct {
	Seq      int
	Kind     string // open, bomb, feed, hold, skill, renew
	Seat     int
	Target   int   // the pranked seat, or -1
	Tile     int   // or -1
	Rune     int   // the rune opened or taken, or -1
	Runes    []int // the meal, or what the curse destroyed
	From, To int   // growth before and after
	Saved    bool  // a shield kept the hand
}

func (g *Game) say(e Event) {
	g.seq++
	e.Seq = g.seq
	g.Log = append(g.Log, e)
	if len(g.Log) > 24 {
		g.Log = append([]Event{}, g.Log[len(g.Log)-16:]...)
	}
}

var ErrMove = errors.New("move not allowed")

// New starts a game with a random seat going first.
func New(heroes []int, rules Rules, rng *rand.Rand) *Game {
	return newGame(heroes, rules, rng.IntN(len(heroes)), rng)
}

func newGame(heroes []int, rules Rules, first int, rng *rand.Rand) *Game {
	g := &Game{Rules: rules, First: first, Turn: first, Round: 1, Phase: "open", rng: rng}
	for i, h := range heroes {
		g.Players = append(g.Players, Player{Hero: h, Grow: rules.Start[(i-first+len(heroes))%len(heroes)], Colour: -1, Uses: rules.Uses[h]})
	}
	g.renew()
	g.begin()
	return g
}

func Neighbors(i, w int) []int {
	a := make([]int, 0, 8)
	x, y := i%w, i/w
	for dy := -1; dy <= 1; dy++ {
		for dx := -1; dx <= 1; dx++ {
			if (dx != 0 || dy != 0) && x+dx >= 0 && x+dx < w && y+dy >= 0 && y+dy < w {
				a = append(a, (y+dy)*w+x+dx)
			}
		}
	}
	return a
}

func (g *Game) renew() {
	cfg := boards[len(g.Players)]
	w, c, p := cfg[0], cfg[1], cfg[2]
	if g.Rules.Density > 0 {
		c = (w*w*g.Rules.Density + 50) / 100
	}
	if g.Rules.Portals > 0 {
		p = g.Rules.Portals
	}
	g.Width, g.Curses = w, c
	g.Boards++
	b := make([]Tile, w*w)
	for _, i := range g.rng.Perm(len(b)) {
		if p == 0 {
			break
		}
		ok := true
		for _, j := range Neighbors(i, w) {
			ok = ok && !b[j].Open
		}
		if ok {
			b[i] = Tile{Kind: Portal, Open: true}
			p--
		}
	}
	var pool []int
	for i := range b {
		if !b[i].Open {
			pool = append(pool, i)
		}
	}
	g.rng.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
	off := g.rng.IntN(6)
	for k, i := range pool {
		if k < c {
			b[i].Kind = Curse
		} else {
			b[i].Kind = (k + off) % 6
		}
	}
	for i := range b {
		for _, j := range Neighbors(i, w) {
			if b[j].Kind == Curse {
				b[i].Clue++
			}
		}
	}
	g.Board = b
	for i := range g.Players {
		g.Players[i].Seen = map[int]int{}
	}
}

// Value is how much a meal grows the dragon.
func (r *Rules) Value(hand []int) int {
	var n [6]int
	top := 0
	for _, e := range hand {
		n[e]++
		top = max(top, n[e])
	}
	v := r.Meal[len(hand)]
	if top >= 3 {
		v += r.Triple
	} else if top == 2 {
		v += r.Pair
	}
	return v
}

func (g *Game) eat(p *Player, e int) {
	p.Eaten[e]++
	p.Last = e
}

func (g *Game) grow(p *Player, n int) {
	p.Grow += n
	if p.Colour < 0 && p.Grow >= g.Rules.Goal/3 {
		p.Colour = p.Last
		if p.Eaten == [6]int{} {
			p.Colour = p.Hero // hatched on skill growth alone
		}
		for e, n := range p.Eaten {
			if n > p.Eaten[p.Colour] {
				p.Colour = e
			}
		}
	}
}

func (g *Game) feed(p *Player) {
	v, meal, from := g.Rules.Value(p.Hand), p.Hand, p.Grow
	for _, e := range meal {
		g.eat(p, e)
	}
	p.Hand = nil
	g.grow(p, v)
	g.say(Event{Kind: "feed", Seat: g.Turn, Target: -1, Tile: -1, Rune: -1, Runes: meal, From: from, To: p.Grow})
}

// begin opens the turn of g.Turn. A full hand that was frozen is fed at once instead of a tile.
func (g *Game) begin() {
	g.Phase, g.Skilled = "open", false
	p := &g.Players[g.Turn]
	if len(p.Hand) == 4 && !p.Frozen {
		g.feed(p)
		g.end()
	}
}

func (g *Game) end() {
	p := &g.Players[g.Turn]
	p.Thawed, p.Frozen = p.Frozen, false
	n := len(g.Players)
	g.Turn = (g.Turn + 1) % n
	if first := (g.First + g.Round - 1) % n; g.Turn == first {
		// The next round starts one seat later, so nobody always opens blind.
		g.Turn = (first + 1) % n
		for i := range g.Players {
			if g.Players[i].Grow >= g.Rules.Goal {
				g.Phase = "over"
				return
			}
		}
		g.Round++
		hidden, safe := 0, 0
		for _, t := range g.Board {
			if !t.Open {
				hidden++
				if t.Kind >= 0 {
					safe++
				}
			}
		}
		if hidden < 5*len(g.Players) || safe < len(g.Players) {
			g.renew()
			g.say(Event{Kind: "renew", Seat: -1, Target: -1, Tile: -1, Rune: -1})
		}
	}
	g.begin()
}

// Bonus is the growth the next use of the skill brings.
func (r *Rules) Bonus(p *Player) int {
	if p.Uses < r.Uses[p.Hero] {
		return r.Again[p.Hero]
	}
	return r.Gain[p.Hero]
}

// Reach tells whether a prank of seat i may hit seat j.
func (g *Game) Reach(i, j int) bool {
	return i != j && j >= 0 && j < len(g.Players) && (!g.Rules.CatchUp || g.Players[j].Grow >= g.Players[i].Grow)
}

func (g *Game) skill(a Action) error {
	i := g.Turn
	p := &g.Players[i]
	if g.Phase != "open" || g.Skilled || p.Uses == 0 {
		return ErrMove
	}
	e := Event{Kind: "skill", Seat: i, Target: -1, Tile: -1, Rune: -1, From: p.Grow}
	switch p.Hero {
	case Ember:
		// Growing is the whole skill.
	case Sylvan:
		if p.Shield {
			return ErrMove
		}
		p.Shield = true
	case Sol:
		if a.Tile < 0 || a.Tile >= len(g.Board) || g.Board[a.Tile].Open {
			return ErrMove
		}
		p.Seen[a.Tile] = g.Board[a.Tile].Kind
		e.Tile = a.Tile
	default:
		if !g.Reach(i, a.Target) {
			return ErrMove
		}
		q := &g.Players[a.Target]
		e.Target = a.Target
		switch p.Hero {
		case Marin:
			if q.Frozen || q.Thawed {
				return ErrMove
			}
			q.Frozen = true
		case Zephyr:
			if len(q.Hand) == 0 {
				return ErrMove
			}
			p.Hand, q.Hand = q.Hand, p.Hand
		case Nyx:
			if a.Take < 0 || a.Take >= len(q.Hand) {
				return ErrMove
			}
			e.Rune = q.Hand[a.Take]
			g.eat(p, e.Rune)
			q.Hand = append(append([]int{}, q.Hand[:a.Take]...), q.Hand[a.Take+1:]...)
		}
	}
	g.grow(p, g.Rules.Bonus(p))
	p.Uses--
	g.Skilled = true
	e.To = p.Grow
	g.say(e)
	return nil
}

// Act plays one action for the seat whose turn it is.
func (g *Game) Act(a Action) error {
	p := &g.Players[g.Turn]
	switch a.Kind {
	case "skill":
		return g.skill(a)
	case "open":
		// A full hand (frozen, or just swapped in) opens nothing.
		if g.Phase == "open" && len(p.Hand) == 4 {
			if !p.Frozen {
				g.feed(p)
			}
			g.end()
			return nil
		}
		if g.Phase != "open" || a.Tile < 0 || a.Tile >= len(g.Board) || g.Board[a.Tile].Open {
			return ErrMove
		}
		t := &g.Board[a.Tile]
		t.Open = true
		if t.Kind == Curse {
			e := Event{Kind: "bomb", Seat: g.Turn, Target: -1, Tile: a.Tile, Rune: -1, Saved: p.Shield}
			if p.Shield {
				p.Shield = false
			} else {
				e.Runes, p.Hand = p.Hand, nil
			}
			g.say(e)
			g.end()
			return nil
		}
		p.Hand = append(p.Hand, t.Kind)
		g.say(Event{Kind: "open", Seat: g.Turn, Target: -1, Tile: a.Tile, Rune: t.Kind})
		g.Phase = "choose"
		if p.Frozen {
			g.end() // nothing to choose
		} else if len(p.Hand) == 4 {
			g.feed(p)
			g.end()
		}
	case "feed":
		if g.Phase != "choose" || p.Frozen {
			return ErrMove
		}
		g.feed(p)
		g.end()
	case "hold":
		if g.Phase != "choose" {
			return ErrMove
		}
		g.say(Event{Kind: "hold", Seat: g.Turn, Target: -1, Tile: -1, Rune: -1})
		g.end()
	default:
		return ErrMove
	}
	return nil
}

// Winners are the seats with the biggest dragon.
func (g *Game) Winners() []int {
	best := 0
	var w []int
	for i, p := range g.Players {
		if p.Grow > best {
			best, w = p.Grow, nil
		}
		if p.Grow == best {
			w = append(w, i)
		}
	}
	return w
}
