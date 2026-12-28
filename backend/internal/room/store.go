// Package room keeps the tables: who sits where, the quick-match queue and the bots.
package room

import (
	secure "crypto/rand"
	"encoding/base64"
	"encoding/json"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"dragon-sweeper/backend/internal/game"
)

const (
	awayAfter = 15000 // a dropped player is played by a bot after this long
	emoteGap  = 1500
	think     = 650 // a bot's pause once the last move has been shown
)

var (
	maxSeats = len(game.Heroes) // no two players share a hero
	emotes   = []string{"laugh", "shock", "evil", "clap", "cry"}
)

type Profile struct {
	Name         string
	Avatar, Bots int
	Pace         int // seconds per turn, one of game.Paces
}

func (p *Profile) Valid() bool {
	p.Name = strings.TrimSpace(p.Name)
	if p.Name == "" {
		p.Name = "Mage"
	}
	if p.Pace == 0 {
		p.Pace = game.Paces[1]
	}
	return len([]rune(p.Name)) <= 20 && p.Avatar >= 0 && p.Avatar < maxSeats && slices.Contains(game.Paces, p.Pace) && p.Bots >= 0 && p.Bots < maxSeats
}

type Seat struct {
	Name                  string
	Avatar                int
	Ready, Connected, Bot bool
	token                 string
	seen                  map[string]bool
	order                 []string
	client                *Client
	left                  bool
	since, emoted         int64
}

type Client struct {
	Replaced atomic.Bool
	once     sync.Once
	count    int
	Out      chan []byte
	Done     chan struct{}
	room     *Room
	seat     *Seat
	pace     int
}

func NewClient() *Client { return &Client{Out: make(chan []byte, 16), Done: make(chan struct{})} }

func (c *Client) Stop() { c.once.Do(func() { close(c.Done) }) }

func (c *Client) send(data any) {
	b, e := json.Marshal(data)
	if e != nil {
		panic(e)
	}
	select {
	case c.Out <- b:
	default:
		c.Stop()
	}
}

type Room struct {
	Code           string
	Seats          []*Seat
	Pace           int
	Version        int64
	g              *game.Match
	updated, epoch int64
}

type Store struct {
	mu    sync.Mutex
	rooms map[string]*Room
	queue []*Client
}

func NewStore() *Store { return &Store{rooms: map[string]*Room{}} }

func random(n int) []byte {
	b := make([]byte, n)
	if _, err := secure.Read(b); err != nil {
		panic(err)
	}
	return b
}

func roomCode() string {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	b := random(6)
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b)
}

func seat(p Profile, now int64) *Seat {
	return &Seat{Name: p.Name, Avatar: p.Avatar, token: base64.RawURLEncoding.EncodeToString(random(24)), seen: map[string]bool{}, since: now}
}

func (s *Store) newRoom(pace int, now int64) *Room {
	code := roomCode()
	for s.rooms[code] != nil {
		code = roomCode()
	}
	r := &Room{Code: code, Pace: pace, updated: now}
	s.rooms[code] = r
	return r
}

func (s *Store) Enter(code string, p Profile) (string, string, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !p.Valid() {
		return "", "", "invalid"
	}
	now := time.Now().UnixMilli()
	var r *Room
	if code == "" {
		r = s.newRoom(p.Pace, now)
	} else {
		r = s.rooms[strings.ToUpper(code)]
		if r == nil {
			return "", "", "missing"
		}
		if r.g != nil || p.Bots != 0 {
			return "", "", "started"
		}
		if len(r.Seats) >= maxSeats {
			return "", "", "full"
		}
	}
	p.Avatar = r.free(p.Avatar)
	x := seat(p, now)
	r.Seats = append(r.Seats, x)
	for range p.Bots {
		r.addBot()
	}
	if p.Bots > 0 {
		r.start(now)
	}
	r.publish(now)
	return r.Code, x.token, ""
}

// free returns the wanted hero, or the next one nobody in the room plays.
func (r *Room) free(want int) int {
	for slices.ContainsFunc(r.Seats, func(x *Seat) bool { return x.Avatar == want }) {
		want = (want + 1) % maxSeats
	}
	return want
}

// Bots take the name of the hero they play.
func (r *Room) addBot() {
	a := r.free((r.Seats[len(r.Seats)-1].Avatar + 1) % maxSeats)
	r.Seats = append(r.Seats, &Seat{Name: game.Heroes[a], Avatar: a, Bot: true, Connected: true, Ready: true})
}

func (r *Room) start(now int64) {
	heroes := make([]int, len(r.Seats))
	for i, x := range r.Seats {
		heroes[i] = x.Avatar
	}
	r.g = game.NewMatch(heroes, r.Pace, now, r.epoch)
}

func (r *Room) view(i int, now int64, err string) {
	x := r.Seats[i]
	if x.client == nil {
		return
	}
	out := map[string]any{"Code": r.Code, "Pace": r.Pace, "Seats": r.Seats, "Host": r.host(), "Me": i, "Version": r.Version, "Now": now, "Error": err}
	if r.g != nil {
		out["Game"] = r.g.View(i)
	}
	x.client.send(out)
}

func (r *Room) publish(now int64) {
	r.Version++
	r.updated = now
	for i := range r.Seats {
		r.view(i, now, "")
	}
}

func (s *Store) Connect(c *Client, code, token string, p Profile) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UnixMilli()
	if code == "queue" && p.Valid() && p.Bots == 0 && len(token) >= 24 && len(token) <= 80 {
		for _, q := range s.queue {
			if q.seat.token == token {
				return false
			}
		}
		c.pace = p.Pace
		c.seat = seat(p, now)
		c.seat.token = token
		c.seat.Connected = true
		c.seat.client = c
		s.queue = append(s.queue, c)
		s.match(now)
		return true
	}
	r := s.rooms[strings.ToUpper(code)]
	if r == nil {
		return false
	}
	for _, x := range r.Seats {
		if !x.Bot && !x.left && x.token == token {
			if x.client != nil {
				x.client.Replaced.Store(true)
				x.client.Stop()
			}
			c.room = r
			c.seat = x
			x.client = c
			x.Connected = true
			r.publish(now)
			return true
		}
	}
	return false
}

// match seats everyone in the queue together once it is full, or ten seconds after a second player came.
func (s *Store) match(now int64) {
	a := s.queue
	if len(a) >= maxSeats || len(a) >= 2 && now-a[1].seat.since >= 10000 {
		a = a[:min(len(a), maxSeats)]
		r := s.newRoom(a[0].pace, now)
		for _, c := range a {
			r.Pace = max(r.Pace, c.pace) // the table waits for whoever asked for the most time
			c.room = r
			c.seat.Ready = true
			c.seat.Avatar = r.free(c.seat.Avatar)
			r.Seats = append(r.Seats, c.seat)
			c.send(map[string]string{"Matched": r.Code})
		}
		s.queue = slices.Clone(s.queue[len(a):])
		r.start(now)
		r.publish(now)
		return
	}
	for _, c := range a {
		if c.count != len(a) {
			c.count = len(a)
			c.send(map[string]int{"Queue": len(a)})
		}
	}
}

func (s *Store) Disconnect(c *Client) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if c.seat == nil || c.seat.client != c {
		return
	}
	c.seat.client = nil
	c.seat.Connected = false
	c.seat.since = time.Now().UnixMilli()
	if c.room == nil {
		s.queue = slices.DeleteFunc(s.queue, func(x *Client) bool { return x == c })
		s.match(c.seat.since)
		return
	}
	c.room.publish(c.seat.since)
}

type Action struct {
	Type, RequestID, Emote    string
	Index, Target, Take, Pace int
	PhaseID                   int64
}

// emote is cosmetic: spam and slow receivers are dropped without an error,
// and it neither changes the game nor keeps an idle room alive.
func (r *Room) emote(i int, kind string, now int64) {
	x := r.Seats[i]
	if !slices.Contains(emotes, kind) || now-x.emoted < emoteGap {
		return
	}
	x.emoted = now
	b, err := json.Marshal(map[string]any{"Emote": map[string]any{"Seat": i, "Kind": kind}})
	if err != nil {
		panic(err)
	}
	for _, y := range r.Seats {
		if y.client == nil {
			continue
		}
		select {
		case y.client.Out <- b:
		default:
		}
	}
}

func (s *Store) Act(c *Client, a Action) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, x := c.room, c.seat
	if x == nil || x.client != c {
		return
	}
	if r == nil {
		if a.Type == "leave" {
			s.queue = slices.DeleteFunc(s.queue, func(q *Client) bool { return q == c })
			c.Stop()
		}
		return
	}
	i := slices.Index(r.Seats, x)
	if i < 0 || x.left {
		return
	}
	now := time.Now().UnixMilli()
	if a.Type == "emote" {
		r.emote(i, a.Emote, now)
		return
	}
	if a.RequestID == "" || len(a.RequestID) > 80 {
		r.view(i, now, "invalid")
		return
	}
	if x.seen[a.RequestID] {
		r.view(i, now, "")
		return
	}
	if r.g != nil && r.g.Expire(now) {
		r.publish(now)
	}
	if !r.act(i, a, now) {
		r.view(i, now, "invalid")
		return
	}
	x.seen[a.RequestID] = true
	x.order = append(x.order, a.RequestID)
	if len(x.order) > 256 {
		delete(x.seen, x.order[0])
		x.order = x.order[1:]
	}
	r.publish(now)
}

func (r *Room) act(i int, a Action, now int64) bool {
	x, host, lobby := r.Seats[i], i == r.host(), r.g == nil
	switch a.Type {
	case "leave":
		x.left = true
		x.Connected = false
		x.client.Stop()
		x.client = nil
		if lobby {
			r.Seats = slices.Delete(r.Seats, i, i+1)
		}
	case "pace":
		if !host || !slices.Contains(game.Paces, a.Pace) {
			return false
		}
		r.Pace = a.Pace
		if !lobby {
			r.g.Pace = a.Pace // from the next move on
		}
	case "hero":
		if !lobby || a.Index < 0 || a.Index >= maxSeats || a.Index != x.Avatar && r.free(a.Index) != a.Index {
			return false
		}
		x.Avatar = a.Index
	case "bot":
		if !host || !lobby || len(r.Seats) >= maxSeats {
			return false
		}
		r.addBot()
	case "unbot":
		if !host || !lobby || a.Index < 0 || a.Index >= len(r.Seats) || !r.Seats[a.Index].Bot {
			return false
		}
		r.Seats = slices.Delete(r.Seats, a.Index, a.Index+1)
	case "ready":
		if !lobby {
			return false
		}
		x.Ready = !x.Ready
	case "start":
		waiting := func(y *Seat) bool { return y != x && (!y.Ready || !y.Connected) }
		if !host || !lobby || len(r.Seats) < 2 || slices.ContainsFunc(r.Seats, waiting) {
			return false
		}
		r.start(now)
	case "rematch":
		if !host || lobby || r.g.Phase != "over" {
			return false
		}
		r.epoch = r.g.PhaseID
		r.g = nil
		r.Seats = slices.DeleteFunc(r.Seats, func(y *Seat) bool { return y.left })
		alone := true
		for _, y := range r.Seats {
			y.Ready = y.Bot
			alone = alone && (y.Bot || y == x)
		}
		if alone && len(r.Seats) > 1 {
			r.start(now)
		}
	case "open", "feed", "hold", "skill":
		if lobby || r.g.Phase == "over" || r.g.Turn != i || a.PhaseID != r.g.PhaseID {
			return false
		}
		return r.g.Play(game.Action{Kind: a.Type, Tile: a.Index, Target: a.Target, Take: a.Take}, now) == nil
	default:
		return false
	}
	return true
}

// away seats are played by a bot so nobody waits out every timer for them.
// A dropped player gets the seat back as soon as they reconnect.
func (x *Seat) away(now int64) bool {
	return x.left || !x.Connected && now-x.since > awayAfter
}

func (r *Room) host() int {
	if r.g != nil && r.g.Phase == "over" {
		if i := slices.IndexFunc(r.Seats, func(x *Seat) bool { return !x.Bot && !x.left && x.Connected }); i >= 0 {
			return i
		}
	}
	return slices.IndexFunc(r.Seats, func(x *Seat) bool { return !x.left && !x.Bot })
}

func (s *Store) Tick() {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UnixMilli()
	s.match(now)
	for code, r := range s.rooms {
		people := slices.ContainsFunc(r.Seats, func(x *Seat) bool { return !x.Bot && !x.left })
		if !people || now-r.updated > 900000 && !slices.ContainsFunc(r.Seats, func(x *Seat) bool { return x.Connected && !x.Bot }) {
			delete(s.rooms, code)
			continue
		}
		if r.g == nil {
			n := len(r.Seats)
			r.Seats = slices.DeleteFunc(r.Seats, func(x *Seat) bool { return !x.Connected && now-x.since > 60000 })
			if n != len(r.Seats) {
				r.publish(now)
			}
			continue
		}
		g := r.g
		if g.Phase == "over" {
			continue
		}
		if x := r.Seats[g.Turn]; now >= g.Ready+think && (x.Bot || x.away(now)) {
			g.Think(now)
			r.publish(now)
		} else if g.Expire(now) {
			r.publish(now)
		}
	}
}
