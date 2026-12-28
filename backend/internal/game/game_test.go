package game

import (
	"math/rand/v2"
	"testing"
)

func table(heroes ...int) *Game {
	return newGame(heroes, Default(len(heroes)), 0, rand.New(rand.NewPCG(1, 2)))
}
func (g *Game) find(curse bool) int {
	for i, t := range g.Board {
		if !t.Open && (t.Kind == Curse) == curse {
			return i
		}
	}
	return -1
}
func must(t *testing.T, g *Game, a Action) {
	t.Helper()
	if err := g.Act(a); err != nil {
		t.Fatal(a, err)
	}
}

func TestMeals(t *testing.T) {
	r := Default(4)
	for _, c := range []struct {
		hand []int
		want int
	}{{nil, 0}, {[]int{0}, 2}, {[]int{0, 1}, 4}, {[]int{0, 0}, 7}, {[]int{0, 0, 1}, 9}, {[]int{0, 0, 0}, 12}, {[]int{0, 0, 1, 1}, 11}, {[]int{2, 2, 2, 2}, 14}} {
		if v := r.Value(c.hand); v != c.want {
			t.Errorf("%v grows %d, want %d", c.hand, v, c.want)
		}
	}
}

func TestCurseLosesHandNotGrowth(t *testing.T) {
	g := table(Ember, Marin)
	g.Players[0].Hand, g.Players[0].Grow = []int{1, 2}, 5
	must(t, g, Action{Kind: "open", Tile: g.find(true)})
	if p := g.Players[0]; len(p.Hand) != 0 || p.Grow != 5 || g.Turn != 1 {
		t.Fatal(p, g.Turn)
	}
}

func TestFourthRuneFeeds(t *testing.T) {
	g := table(Ember, Marin)
	g.Players[0].Hand = []int{1, 2, 3}
	must(t, g, Action{Kind: "open", Tile: g.find(false)})
	if p := g.Players[0]; len(p.Hand) != 0 || p.Grow < 8 || p.Colour < 0 || g.Turn != 1 {
		t.Fatal(p)
	}
}

func TestShield(t *testing.T) {
	g := table(Sylvan, Marin)
	g.Players[0].Hand = []int{1, 2}
	must(t, g, Action{Kind: "skill"})
	must(t, g, Action{Kind: "open", Tile: g.find(true)})
	if p := g.Players[0]; len(p.Hand) != 2 || p.Shield || p.Uses != 1 {
		t.Fatal(p)
	}
}

func TestFreeze(t *testing.T) {
	g := table(Marin, Ember)
	g.Players[1].Hand = []int{1, 2, 3}
	must(t, g, Action{Kind: "skill", Target: 1})
	must(t, g, Action{Kind: "open", Tile: g.find(true)})
	must(t, g, Action{Kind: "open", Tile: g.find(false)})
	// Seat 1 starts round 2: the full hand is fed at once, without a tile.
	if p := g.Players[1]; p.Grow < 8 || len(p.Hand) != 0 || g.Turn != 0 {
		t.Fatal(p, g.Turn)
	}
	g.Players[1].Thawed = true
	if g.Act(Action{Kind: "skill", Target: 1}) == nil {
		t.Fatal("frozen twice in a row")
	}
}

func TestPranksOnlyReachBiggerDragons(t *testing.T) {
	g := table(Nyx, Zephyr)
	g.Players[0].Grow = 2
	g.Players[1].Hand = []int{4, 5}
	if g.Act(Action{Kind: "skill", Target: 1}) == nil {
		t.Fatal("reached a smaller dragon")
	}
	g.Players[1].Grow = 2
	must(t, g, Action{Kind: "skill", Target: 1, Take: 1})
	if len(g.Players[1].Hand) != 1 || g.Players[1].Hand[0] != 4 || g.Players[0].Grow != 5 {
		t.Fatal(g.Players)
	}
	if g.Act(Action{Kind: "skill", Target: 1}) == nil {
		t.Fatal("two skills in one turn")
	}
}

func TestSwapWholeHands(t *testing.T) {
	g := table(Zephyr, Nyx)
	g.Players[0].Hand, g.Players[1].Hand = []int{0}, []int{2, 0, 5}
	must(t, g, Action{Kind: "skill", Target: 1})
	if len(g.Players[0].Hand) != 3 || len(g.Players[1].Hand) != 1 || g.Players[0].Grow != 2 {
		t.Fatal(g.Players)
	}
}

func TestSecondUseGrowsLess(t *testing.T) {
	g := newGame([]int{Ember, Marin, Sol}, Default(3), 0, rand.New(rand.NewPCG(1, 2)))
	must(t, g, Action{Kind: "skill"})
	g.Skilled = false
	must(t, g, Action{Kind: "skill"})
	if g.Players[0].Grow != 5 {
		t.Fatal(g.Players[0].Grow)
	}
	g.Skilled = false
	if g.Act(Action{Kind: "skill"}) == nil {
		t.Fatal("third use")
	}
}

func TestEveryoneGetsTheSameTurns(t *testing.T) {
	g := table(Ember, Marin)
	g.Players[0].Hand, g.Players[0].Grow = []int{1, 2, 3}, 20
	must(t, g, Action{Kind: "open", Tile: g.find(false)})
	if g.Phase != "open" || g.Turn != 1 {
		t.Fatal("ended before the round did")
	}
	must(t, g, Action{Kind: "open", Tile: g.find(true)})
	if g.Phase != "over" || len(g.Winners()) != 1 {
		t.Fatal(g.Phase)
	}
}

func TestRandomFirstSeat(t *testing.T) {
	rng := rand.New(rand.NewPCG(5, 6))
	var n [5]int
	for range 5000 {
		g := New([]int{0, 1, 2, 3, 4}, Default(5), rng)
		n[g.First]++
		if g.Turn != g.First {
			t.Fatal("the first seat does not start")
		}
		for i, p := range g.Players {
			want := 0
			if i == g.First || i == (g.First+1)%5 {
				want = 1
			}
			if p.Grow != want {
				t.Fatalf("seat %d of first %d begins at %d", i, g.First, p.Grow)
			}
		}
	}
	for i, c := range n {
		if c < 850 || c > 1150 {
			t.Errorf("seat %d started %d of 5000 games", i, c)
		}
	}
}

// Every seat plays once per round, and each round starts one seat later.
func TestTurnOrder(t *testing.T) {
	g := newGame([]int{0, 1, 2}, Default(3), 2, rand.New(rand.NewPCG(1, 2)))
	for k, want := range []int{2, 0, 1, 0, 1, 2, 1, 2, 0} {
		if g.Turn != want {
			t.Fatalf("turn %d is seat %d, want %d", k, g.Turn, want)
		}
		must(t, g, Action{Kind: "open", Tile: g.find(true)})
	}
}

func TestBotsFinish(t *testing.T) {
	rng := rand.New(rand.NewPCG(3, 4))
	for k := range 200 {
		n := 2 + k%5
		g := New(rng.Perm(6)[:n], Default(n), rng)
		b := &Bot{Slip: float64(k%3) / 5}
		for m := 0; g.Phase != "over"; m++ {
			if m > 5000 {
				t.Fatal("game never ends")
			}
			must(t, g, b.Move(g, rng))
		}
	}
}
