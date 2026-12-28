package main

import (
	"dragon-sweeper/backend/internal/room"
	"encoding/json"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/websocket/v2"
	"log"
	"net/url"
	"os"
	"strings"
	"time"
)

var rooms = room.NewStore()

func main() {
	cfg := fiber.Config{BodyLimit: 16384, Immutable: true}
	if os.Getenv("TRUST_PROXY") == "1" {
		cfg.ProxyHeader = "X-Real-IP"
	}
	app := fiber.New(cfg)
	app.Get("/api/health", func(c *fiber.Ctx) error { return c.JSON(fiber.Map{"ok": true}) })
	app.Use(limiter.New(limiter.Config{Max: 120, Expiration: time.Minute}))
	enter := func(c *fiber.Ctx) error {
		var p room.Profile
		if c.BodyParser(&p) != nil {
			return c.Status(400).JSON(fiber.Map{"Error": "invalid"})
		}
		code, t, e := rooms.Enter(c.Params("code"), p)
		if e != "" {
			return c.Status(400).JSON(fiber.Map{"Error": e})
		}
		c.Set("Cache-Control", "no-store")
		return c.JSON(fiber.Map{"Code": code, "Token": t})
	}
	app.Post("/api/rooms", enter)
	app.Post("/api/rooms/:code/join", enter)
	app.Get("/ws/:code", func(c *fiber.Ctx) error {
		u, e := url.Parse(c.Get("Origin"))
		if e != nil || u.Scheme != "https" && u.Scheme != "http" || !strings.EqualFold(u.Host, c.Get("Host")) {
			return fiber.ErrForbidden
		}
		if !websocket.IsWebSocketUpgrade(c) {
			return fiber.ErrUpgradeRequired
		}
		return c.Next()
	}, websocket.New(socket))
	go func() {
		for range time.Tick(100 * time.Millisecond) {
			rooms.Tick()
		}
	}()
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Fatal(app.Listen(":" + port))
}
func socket(w *websocket.Conn) {
	defer w.Close()
	w.SetReadLimit(4096)
	w.SetReadDeadline(time.Now().Add(5 * time.Second))
	var auth struct {
		Token string
		room.Profile
	}
	c := room.NewClient()
	if w.ReadJSON(&auth) != nil || !rooms.Connect(c, w.Params("code"), auth.Token, auth.Profile) {
		w.WriteJSON(fiber.Map{"Error": "expired"})
		return
	}
	defer rooms.Disconnect(c)
	closed := make(chan struct{})
	go func() {
		defer close(closed)
		defer w.Close()
		ping := time.NewTicker(20 * time.Second)
		defer ping.Stop()
		for {
			select {
			case <-c.Done:
				if c.Replaced.Load() {
					_ = w.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(4001, "seat replaced"), time.Now().Add(time.Second))
				}
				return
			case b := <-c.Out:
				w.SetWriteDeadline(time.Now().Add(4 * time.Second))
				if w.WriteMessage(websocket.TextMessage, b) != nil {
					return
				}
			case <-ping.C:
				if w.WriteControl(websocket.PingMessage, nil, time.Now().Add(4*time.Second)) != nil {
					return
				}
			}
		}
	}()
	defer func() { c.Stop(); <-closed }()
	refresh := func(string) error { return w.SetReadDeadline(time.Now().Add(55 * time.Second)) }
	refresh("")
	w.SetPongHandler(refresh)
	start := time.Now()
	count := 0
	for {
		_, b, e := w.ReadMessage()
		if e != nil {
			return
		}
		if time.Since(start) > time.Second {
			count = 0
			start = time.Now()
		}
		count++
		if count > 30 {
			return
		}
		a := room.Action{}
		a.Index = -1
		a.Target = -1
		if json.Unmarshal(b, &a) != nil {
			return
		}
		rooms.Act(c, a)
	}
}
