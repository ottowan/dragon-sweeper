// sim plays many bot games and prints how fair and how long they are.
package main

import (
	"flag"
	"fmt"
	"math/rand/v2"
	"runtime"
	"sort"
	"sync"

	. "dragon-sweeper/backend/internal/game"
)

type tally struct {
	games, shared, bombs, opens, lost, meals, holds, chooses int
	win, seen                                                [6]float64
	seat                                                     [6]float64
	uses                                                     [6]float64
	size                                                     [5]int
	rounds                                                   []int
	turns, halfLead, halfN, leads, close, boards             int
	mode                                                     [2]float64
}

func play(t *tally, n int, r Rules, slip float64, modes []string, force int, rng *rand.Rand) {
	h := rng.Perm(6)[:n]
	if force >= 0 { // all other seats without skills
		for k := range h {
			if h[k] == force {
				h[k] = h[0]
			}
		}
		h[0] = force
		rng.Shuffle(n, func(i, j int) { h[i], h[j] = h[j], h[i] })
	}
	g := New(h, r, rng)
	if force >= 0 {
		for i := range g.Players {
			if h[i] != force {
				g.Players[i].Uses = 0
			}
		}
	}
	bots := make([]*Bot, n)
	odd := -1
	if modes != nil {
		odd = rng.IntN(n)
	}
	for i := range bots {
		bots[i] = &Bot{Slip: slip, Trust: *trust}
		if i == odd {
			bots[i].Mode = modes[0]
		}
	}
	half, last := -1, -1
	for g.Phase != "over" {
		i := g.Turn
		hand, gr := len(g.Players[i].Hand), g.Players[i].Grow
		a := bots[i].Move(g, rng)
		ph, bd := g.Phase, g.Boards
		if err := g.Act(a); err != nil {
			panic(err)
		}
		switch a.Kind {
		case "open":
			t.opens++
			if bd == g.Boards && g.Board[a.Tile].Kind == Curse {
				t.bombs++
				t.lost += hand - len(g.Players[i].Hand)
			}
			if g.Players[i].Grow > gr {
				t.size[4]++
			}
		case "feed":
			t.size[hand]++
			t.chooses++
		case "hold":
			t.chooses++
			t.holds++
		}
		_ = ph
		top, who, tie := -1, -1, false
		for j, p := range g.Players {
			if p.Grow > top {
				top, who, tie = p.Grow, j, false
			} else if p.Grow == top {
				tie = true
			}
		}
		if !tie && who != last {
			if last >= 0 {
				t.leads++
			}
			last = who
		}
		if half < 0 && top >= r.Goal/2 {
			half = who
		}
	}
	w := g.Winners()
	t.games++
	t.boards += g.Boards
	t.rounds = append(t.rounds, g.Round)
	if len(w) > 1 {
		t.shared++
	}
	for _, p := range g.Players {
		t.seen[p.Hero]++
		t.uses[p.Hero] += float64(r.Uses[p.Hero] - p.Uses)
	}
	for _, i := range w {
		s := 1 / float64(len(w))
		t.win[g.Players[i].Hero] += s
		t.seat[(i-g.First+n)%n] += s
		if i == half {
			t.mode[1] += s
		}
		if i == odd {
			t.mode[0] += s
		}
	}
	var gs []int
	for _, p := range g.Players {
		gs = append(gs, p.Grow)
	}
	sort.Ints(gs)
	if gs[n-1]-gs[n-2] <= 2 {
		t.close++
	}
}

func run(games, n int, r Rules, slip float64, modes []string, force int, seed uint64) tally {
	c := runtime.NumCPU()
	out := make([]tally, c)
	var wg sync.WaitGroup
	for k := range c {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rng := rand.New(rand.NewPCG(seed, uint64(k*100+n)))
			for range games / c {
				play(&out[k], n, r, slip, modes, force, rng)
			}
		}()
	}
	wg.Wait()
	t := out[0]
	for _, o := range out[1:] {
		t.games += o.games
		t.shared += o.shared
		t.bombs += o.bombs
		t.opens += o.opens
		t.lost += o.lost
		t.holds += o.holds
		t.chooses += o.chooses
		t.leads += o.leads
		t.close += o.close
		t.boards += o.boards
		t.rounds = append(t.rounds, o.rounds...)
		for i := range 6 {
			t.win[i] += o.win[i]
			t.seen[i] += o.seen[i]
			t.seat[i] += o.seat[i]
			t.uses[i] += o.uses[i]
		}
		for i := range 5 {
			t.size[i] += o.size[i]
		}
		for i := range 2 {
			t.mode[i] += o.mode[i]
		}
	}
	sort.Ints(t.rounds)
	return t
}

var trust = flag.Float64("trust", 0.5, "how much each other seat lowers the risk")

func main() {
	games := flag.Int("games", 6000, "games per table")
	slip := flag.Float64("slip", 0.15, "how careless the bots are")
	seed := flag.Uint64("seed", 1, "random seed")
	r := Default(4)
	meal := flag.String("meal", "", "growth for 1..4 runes, e.g. 1,3,5,7")
	uses := flag.String("uses", "", "uses by hero, e.g. 2,2,2,2,2,2")
	flag.IntVar(&r.Pair, "pair", r.Pair, "")
	flag.IntVar(&r.Triple, "triple", r.Triple, "")
	flag.IntVar(&r.Goal, "goal", r.Goal, "")
	start := flag.String("start", "", "growth each seat begins with")
	again := flag.String("again", "", "growth with the second use, if different")
	gain := flag.String("gain", "", "growth with the skill, by hero")
	flag.IntVar(&r.Density, "density", r.Density, "curses per 100 tiles")
	flag.IntVar(&r.Portals, "portals", r.Portals, "open tiles at the start")
	only := flag.Int("n", 0, "only this many seats")
	flag.BoolVar(&r.CatchUp, "catchup", r.CatchUp, "")
	brief := flag.Bool("brief", false, "heroes only")
	flag.Parse()
	if *meal != "" {
		fmt.Sscanf(*meal, "%d,%d,%d,%d", &r.Meal[1], &r.Meal[2], &r.Meal[3], &r.Meal[4])
	}
	if *gain != "" {
		u := &r.Gain
		fmt.Sscanf(*gain, "%d,%d,%d,%d,%d,%d", &u[0], &u[1], &u[2], &u[3], &u[4], &u[5])
	}
	if *again != "" {
		u := &r.Again
		fmt.Sscanf(*again, "%d,%d,%d,%d,%d,%d", &u[0], &u[1], &u[2], &u[3], &u[4], &u[5])
	}
	if *uses != "" {
		u := &r.Uses
		fmt.Sscanf(*uses, "%d,%d,%d,%d,%d,%d", &u[0], &u[1], &u[2], &u[3], &u[4], &u[5])
	}
	fmt.Printf("%+v slip %.2f\n", r, *slip)
	fmt.Println("index 100 = fair share. n |  Ember Marin Sylvan Zephyr Sol Nyx | uses per game | seats")
	for n := 2; n <= 6; n++ {
		if *only > 0 && n != *only {
			continue
		}
		if *gain == "" && *again == "" {
			d := Default(n)
			r.Gain, r.Again = d.Gain, d.Again
		}
		r.Start = Default(n).Start
		if *start != "" {
			u := &r.Start
			fmt.Sscanf(*start, "%d,%d,%d,%d,%d,%d", &u[0], &u[1], &u[2], &u[3], &u[4], &u[5])
		}
		t := run(*games, n, r, *slip, nil, -1, *seed)
		fmt.Printf("%d |", n)
		for i := range 6 {
			fmt.Printf(" %4.0f", 100*float64(n)*t.win[i]/t.seen[i])
		}
		fmt.Print(" |")
		for i := range 6 {
			fmt.Printf(" %.1f", t.uses[i]/t.seen[i])
		}
		fmt.Print(" |")
		for i := range n {
			fmt.Printf(" %3.0f", 100*float64(n)*t.seat[i]/float64(t.games))
		}
		fmt.Println()
		if *brief {
			continue
		}
		q := func(p float64) int { return t.rounds[int(p*float64(len(t.rounds)-1))] }
		G := float64(t.games)
		tot := float64(t.size[1] + t.size[2] + t.size[3] + t.size[4])
		fmt.Printf("   rounds %d/%d/%d  bomb %.0f%%  hold %.0f%%  meals 1-4: %.0f/%.0f/%.0f/%.0f%%  lead changes %.1f  leader at half wins %.0f%%  close %.0f%%  shared %.0f%%  boards %.1f\n",
			q(.5), q(.9), q(1), 100*float64(t.bombs)/float64(t.opens), 100*float64(t.holds)/float64(t.chooses),
			100*float64(t.size[1])/tot, 100*float64(t.size[2])/tot, 100*float64(t.size[3])/tot, 100*float64(t.size[4])/tot,
			float64(t.leads)/G, 100*t.mode[1]/G, 100*float64(t.close)/G, 100*float64(t.shared)/G, float64(t.boards)/G)
		a := run(*games, n, r, *slip, []string{"always"}, -1, *seed)
		f := run(*games, n, r, *slip, []string{"full"}, -1, *seed)
		fmt.Printf("   one seat always feeds: %.0f   one seat always holds to 4: %.0f\n", 100*float64(n)*a.mode[0]/float64(a.games), 100*float64(n)*f.mode[0]/float64(f.games))
	}
}
