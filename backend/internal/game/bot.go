package game

import (
	"math/rand/v2"
	"sort"
	"sync"
)

// Bot plays from what its seat can see. Slip is how often it picks a tile or a choice carelessly.
type Bot struct {
	Slip  float64
	Mode  string  // "" weighs the risk, "always" feeds every turn, "full" holds until four
	Trust float64 // how much each other seat is expected to lower the risk before our next turn
}

// Risk estimates the chance of a curse for each closed tile from the open clues.
func Risk(g *Game, seat int) []float64 {
	b, w := g.Board, g.Width
	p := make([]float64, len(b))
	left, n := g.Curses, 0
	for _, t := range b {
		if !t.Open {
			n++
		} else if t.Kind == Curse {
			left--
		}
	}
	type rule struct {
		at   []int
		want float64
	}
	var rules []rule
	var all []int
	seen := g.Players[seat].Seen
	fixed := make([]bool, len(b))
	for i, t := range b {
		if t.Open {
			r := rule{want: float64(t.Clue)}
			for _, j := range Neighbors(i, w) {
				if !b[j].Open {
					r.at = append(r.at, j)
				} else if b[j].Kind == Curse {
					r.want--
				}
			}
			if len(r.at) > 0 {
				rules = append(rules, r)
			}
			continue
		}
		p[i] = float64(left) / float64(n)
		all = append(all, i)
		if k, ok := seen[i]; ok {
			fixed[i] = true
			p[i] = 0
			if k == Curse {
				p[i] = 1
			}
		}
	}
	rules = append(rules, rule{all, float64(left)})
	for range 14 {
		for _, r := range rules {
			s := 0.0
			for _, i := range r.at {
				s += p[i]
			}
			m := float64(len(r.at))
			for _, i := range r.at {
				if fixed[i] {
					continue
				}
				if r.want >= m {
					p[i] = 1
				} else if s > r.want {
					p[i] *= r.want / s
				} else if m > s {
					p[i] = 1 - (1-p[i])*(m-r.want)/(m-s)
				}
			}
		}
	}
	return p
}

type plan struct{ hold map[[4]int]bool }

func shape(hand []int) [4]int {
	var n [6]int
	for _, e := range hand {
		n[e]++
	}
	a := n[:]
	sort.Sort(sort.Reverse(sort.IntSlice(a)))
	return [4]int{a[0], a[1], a[2], a[3]}
}

// solve finds which hands are worth holding when a tile is safe with chance q.
func solve(r *Rules, q float64) *plan {
	pl := &plan{map[[4]int]bool{}}
	var worth func(hand []int, rho float64) float64
	worth = func(hand []int, rho float64) float64 {
		v := float64(r.Value(hand))
		if len(hand) == 4 {
			return v
		}
		s := 0.0
		for e := range 6 {
			s += worth(append(append([]int{}, hand...), e), rho) / 6
		}
		h := q*s - rho
		pl.hold[shape(hand)] = h > v
		return max(h, v)
	}
	lo, hi := 0.0, 8.0
	for range 14 {
		rho := (lo + hi) / 2
		if q*worth([]int{0}, rho) > rho {
			lo = rho
		} else {
			hi = rho
		}
	}
	return pl
}

type planKey struct {
	rules Rules
	q     int
}

var plans sync.Map // planKey -> *plan, shared by every bot

func (b *Bot) holds(g *Game, hand []int, q float64) bool {
	k := planKey{g.Rules, int(q*50 + .5)}
	p, ok := plans.Load(k)
	if !ok {
		p, _ = plans.LoadOrStore(k, solve(&g.Rules, float64(k.q)/50))
	}
	return p.(*plan).hold[shape(hand)]
}

func without(h []int, k int) []int { return append(append([]int{}, h[:k]...), h[k+1:]...) }

// useSkill decides whether the skill helps now. best is the risk of the safest tile, at its place.
func (b *Bot) useSkill(g *Game, best float64, at int) (Action, bool) {
	i := g.Turn
	p := &g.Players[i]
	a := Action{Kind: "skill", Tile: at}
	if p.Uses == 0 || g.Skilled {
		return a, false
	}
	r := &g.Rules
	lead := 0
	for _, q := range g.Players {
		lead = max(lead, q.Grow+r.Value(q.Hand))
	}
	late := lead >= r.Goal*3/4
	switch p.Hero {
	case Ember:
		return a, late || p.Grow+r.Value(p.Hand)+p.Uses*r.Bonus(p) >= r.Goal-2
	case Sylvan:
		return a, !p.Shield && best > 0.02 && (len(p.Hand) >= 2 || late)
	case Sol:
		_, known := p.Seen[at]
		return a, !known && best > 0.08 && (len(p.Hand) >= 2 || late)
	}
	top := 0.0
	if late && r.Bonus(p) > 0 {
		top = -9 // the growth alone is worth it before the game ends
	}
	none := top
	for j := range g.Players {
		q := &g.Players[j]
		if !g.Reach(i, j) {
			continue
		}
		danger := float64(q.Grow) / float64(r.Goal)
		switch p.Hero {
		case Marin:
			if q.Frozen || q.Thawed || len(q.Hand) == 0 {
				continue
			}
			s := float64(r.Value(q.Hand)) * (0.5 + danger)
			if q.Grow+r.Value(q.Hand) >= r.Goal-1 {
				s += 5
			}
			if s > top && (s >= 3 || late) {
				top, a.Target = s, j
			}
		case Zephyr:
			if len(q.Hand) == 0 {
				continue
			}
			s := float64(r.Value(q.Hand) - r.Value(p.Hand))
			if s > top && (s >= 3 || late && s >= 1) {
				top, a.Target = s, j
			}
		case Nyx:
			for t := range q.Hand {
				s := float64(r.Bonus(p)) + float64(r.Value(q.Hand)-r.Value(without(q.Hand, t)))*(0.4+danger)
				if s > top && (s >= float64(r.Bonus(p))+1.2 || late) {
					top, a.Target, a.Take = s, j, t
				}
			}
		}
	}
	return a, top > none
}

// Move picks the next action for the seat whose turn it is.
func (b *Bot) Move(g *Game, rng *rand.Rand) Action {
	i := g.Turn
	p := &g.Players[i]
	risk := Risk(g, i)
	var open []int
	for j, t := range g.Board {
		if !t.Open {
			open = append(open, j)
		}
	}
	rng.Shuffle(len(open), func(x, y int) { open[x], open[y] = open[y], open[x] })
	sort.SliceStable(open, func(x, y int) bool { return risk[open[x]] < risk[open[y]] })
	if g.Phase == "open" {
		at := open[0]
		if a, ok := b.useSkill(g, risk[at], at); ok && rng.Float64() >= b.Slip {
			return a
		}
		if rng.Float64() < b.Slip {
			at = open[rng.IntN((len(open)+1)/2)]
		}
		return Action{Kind: "open", Tile: at}
	}
	r := &g.Rules
	lead := 0
	for _, q := range g.Players {
		lead = max(lead, q.Grow)
	}
	if lead >= r.Goal || p.Grow+r.Value(p.Hand) >= r.Goal {
		return Action{Kind: "feed"}
	}
	if rng.Float64() < b.Slip {
		return Action{Kind: []string{"hold", "feed"}[rng.IntN(2)]}
	}
	switch b.Mode {
	case "always":
		return Action{Kind: "feed"}
	case "full":
		return Action{Kind: "hold"}
	}
	// Every tile opened shows more, so next turn's safest tile is better than the one now.
	q := 1 - risk[open[0]]/(1+b.Trust*float64(len(g.Players)-1))
	if p.Shield {
		q = 1
	}
	hold := b.holds(g, p.Hand, q)
	if hold {
		return Action{Kind: "hold"}
	}
	return Action{Kind: "feed"}
}
