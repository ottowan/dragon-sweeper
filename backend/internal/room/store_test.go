package room

import (
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"

	"dragon-sweeper/backend/internal/game"
)

var id int

func act(s *Store, c *Client, a Action) {
	id++
	a.RequestID = fmt.Sprint(id)
	s.Act(c, a)
}

func join(t *testing.T, s *Store, code string, p Profile) (*Client, string) {
	t.Helper()
	code, tok, e := s.Enter(code, p)
	c := NewClient()
	if e != "" || !s.Connect(c, code, tok, p) {
		t.Fatal("join", e)
	}
	return c, code
}

func TestLobby(t *testing.T) {
	s := NewStore()
	a, code := join(t, s, "", Profile{Avatar: 3})
	if s.Connect(NewClient(), code, "bad", Profile{}) {
		t.Fatal("wrong token got in")
	}
	var wg sync.WaitGroup
	var mu sync.Mutex
	in := 0
	for range 12 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, _, e := s.Enter(strings.ToLower(code), Profile{Avatar: 3}); e == "" {
				mu.Lock()
				in++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	r := s.rooms[code]
	heroes := map[int]bool{}
	for _, x := range r.Seats {
		heroes[x.Avatar] = true
	}
	if in != 5 || len(heroes) != 6 {
		t.Fatal(in, heroes)
	}
	act(s, a, Action{Type: "leave"})
	if len(r.Seats) != 5 || r.host() != 0 {
		t.Fatal("leave")
	}
}

func TestStartNeedsReadyFriendsAndHost(t *testing.T) {
	s := NewStore()
	a, code := join(t, s, "", Profile{})
	b, _ := join(t, s, code, Profile{})
	r := s.rooms[code]
	act(s, a, Action{Type: "start"})
	act(s, b, Action{Type: "bot"})
	if r.g != nil || len(r.Seats) != 2 {
		t.Fatal("started early or a guest added a bot")
	}
	act(s, a, Action{Type: "bot"})
	act(s, a, Action{Type: "bot"})
	act(s, a, Action{Type: "unbot", Index: 2})
	act(s, a, Action{Type: "unbot", Index: 1}) // a person cannot be removed as a bot
	act(s, b, Action{Type: "ready"})
	act(s, b, Action{Type: "start"})
	if r.g != nil || len(r.Seats) != 3 {
		t.Fatal(len(r.Seats))
	}
	act(s, a, Action{Type: "start"})
	if r.g == nil || len(r.g.Players) != 3 {
		t.Fatal("did not start")
	}
	if _, _, e := s.Enter(code, Profile{}); e != "started" {
		t.Fatal(e)
	}
}

func TestOnlyTheTurnMoves(t *testing.T) {
	s := NewStore()
	a, code := join(t, s, "", Profile{})
	b, _ := join(t, s, code, Profile{})
	act(s, b, Action{Type: "ready"})
	act(s, a, Action{Type: "start"})
	g := s.rooms[code].g
	c := []*Client{a, b}
	at := 0
	for g.Board[at].Open || g.Board[at].Kind < 0 {
		at++
	}
	turn, phase := g.Turn, g.PhaseID
	act(s, c[1-turn], Action{Type: "open", Index: at, PhaseID: phase})
	act(s, c[turn], Action{Type: "open", Index: at, PhaseID: phase - 1})
	act(s, c[turn], Action{Type: "open", Index: 999, PhaseID: phase})
	if g.PhaseID != phase {
		t.Fatal("a wrong move counted")
	}
	act(s, c[turn], Action{Type: "open", Index: at, PhaseID: phase})
	if g.PhaseID != phase+1 || g.Phase != "choose" {
		t.Fatal("open")
	}
	act(s, c[turn], Action{Type: "hold", PhaseID: phase + 1})
	if g.Turn == turn {
		t.Fatal("hold")
	}
}

// Nothing sent to a player may tell what is under a closed tile.
func TestViewHidesTheBoard(t *testing.T) {
	m := game.NewMatch([]int{game.Sol, game.Ember, game.Nyx}, 30, 0, 0)
	for m.Turn != 0 {
		m.Think(0)
	}
	at := 0
	for m.Board[at].Open {
		at++
	}
	if err := m.Play(game.Action{Kind: "skill", Tile: at}, 0); err != nil {
		t.Fatal(err)
	}
	for i := range 3 {
		v := m.View(i)
		for j, x := range v.Board {
			if !x.Open && (x.Kind != game.Hidden || x.Clue != 0) {
				t.Fatal("closed tile shown", j)
			}
		}
		if _, ok := v.Seen[at]; ok != (i == 0) {
			t.Fatal("peek", i, ok)
		}
		if last := v.Log[len(v.Log)-1]; (last.Tile == at) != (i == 0) {
			t.Fatal("peeked place", i, last)
		}
		if _, err := json.Marshal(v); err != nil {
			t.Fatal(err)
		}
	}
}

func TestSoloPlaysToTheEndAndAgain(t *testing.T) {
	s := NewStore()
	a, code := join(t, s, "", Profile{Bots: 3})
	go func() {
		for range a.Out {
		}
	}()
	r := s.rooms[code]
	if r.g == nil || len(r.Seats) != 4 {
		t.Fatal("solo starts at once")
	}
	now := int64(0)
	for k := 0; r.g.Phase != "over"; k++ {
		if k > 3000 {
			t.Fatal("never ends")
		}
		now = r.g.Deadline
		if r.Seats[r.g.Turn].Bot {
			r.g.Think(now)
		} else if !r.g.Expire(now) {
			t.Fatal("clock")
		}
	}
	if len(r.g.View(0).Winners) == 0 {
		t.Fatal("no winner")
	}
	before := r.g.PhaseID
	act(s, a, Action{Type: "rematch"})
	if r.g == nil || r.g.Phase == "over" || r.g.PhaseID <= before {
		t.Fatal("rematch")
	}
}

func TestQueueMatchesPlayers(t *testing.T) {
	s := NewStore()
	var c []*Client
	for i := range 7 {
		x := NewClient()
		if !s.Connect(x, "queue", fmt.Sprintf("token-number-%012d", i), Profile{Pace: 15}) {
			t.Fatal("queue")
		}
		c = append(c, x)
	}
	if len(s.rooms) != 1 || len(s.queue) != 1 || c[0].room == nil || c[6].room != nil {
		t.Fatal(len(s.rooms), len(s.queue))
	}
}
