// Package shows holds the performances. Each one is a small simulation that starts and ends with the
// contribution graph as it is, so that it can repeat forever.
package shows

import (
	"fmt"
	"hash/fnv"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/cal"
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

// Show is one performance.
type Show struct {
	Name  string // for the command line
	Title string // on the poster
	About string // one sentence
	Play  func(p *Play)
}

// The stage. The graph sits in the middle, with sky above it and a floor below.
const (
	Width  = 820.0
	Height = 220.0
	Pitch  = 14.0 // from one square to the next
	Side   = 11.0 // of a square
	Left   = 46.0 // center of the first column
	Top    = 52.0 // center of the first row
	Floor  = 194.0
)

// Cell is one day of the graph and the actor that plays it.
type Cell struct {
	*stage.Actor
	Col, Row int
	X, Y     float64 // home
	Day      cal.Day
}

// Home is the color of the cell in the graph.
func (c *Cell) Home() stage.Color { return stage.Level(c.Day.Level) }

// Play is what a show works with.
type Play struct {
	*stage.Stage
	*rand.Rand
	Cells  []*Cell      // every day, oldest first
	Active []*Cell      // the days with contributions
	Cols   [][]*Cell    // by week
	Board  *stage.Actor // the empty graph, behind everything
	Cal    *cal.Calendar
}

// Square is the shape of a day.
var Square = stage.Shape{stage.Rect(-Side/2, -Side/2, Side, Side, 2, stage.None)}

func colX(c int) float64 { return Left + float64(c)*Pitch }
func rowY(r int) float64 { return Top + float64(r)*Pitch }

// Perform plays a show for a calendar, with a title and a caption below it. The same seed gives the same performance.
func Perform(sh *Show, c *cal.Calendar, seed uint64, title, caption string) *stage.Stage {
	p := &Play{Stage: &stage.Stage{W: Width, H: Height}, Rand: rand.New(rand.NewPCG(seed, 1)), Cal: c}
	first := int(c.Days[0].Time().Weekday())
	for i, d := range c.Days {
		k := first + i
		cell := &Cell{Col: k / 7, Row: k % 7, Day: d}
		cell.X, cell.Y = colX(cell.Col), rowY(cell.Row)
		p.Cells = append(p.Cells, cell)
		if d.Level > 0 {
			p.Active = append(p.Active, cell)
		}
		for len(p.Cols) <= cell.Col {
			p.Cols = append(p.Cols, nil)
		}
		p.Cols[cell.Col] = append(p.Cols[cell.Col], cell)
	}
	p.Add(stage.Text(title, 1.3, 0), stage.Ink, 40, 205)
	if caption != "" {
		p.Add(stage.Text(caption, 1.3, 1), stage.Dim, Width-39, 205)
	}
	var empty stage.Shape
	for _, cell := range p.Cells {
		empty = append(empty, stage.Rect(cell.X-Side/2, cell.Y-Side/2, Side, Side, 2, stage.None))
	}
	p.Board = p.Add(empty, stage.L0, 0, 0).Layer(-10)
	for _, cell := range p.Cells {
		if cell.Day.Level > 0 {
			cell.Actor = p.Add(Square, cell.Home(), cell.X, cell.Y)
		}
	}
	sh.Play(p)
	// and then a moment to look at the graph
	p.Dur = max(4, p.Quiet()) + 1.6
	return p.Stage
}

// Between is a random number from a to b.
func (p *Play) Between(a, b float64) float64 { return a + (b-a)*p.Float64() }

/* ------------------------------------------------------------- movements */

func easeIn(f float64) float64    { return f * f }
func easeOut(f float64) float64   { return 1 - (1-f)*(1-f) }
func easeInOut(f float64) float64 { return f * f * (3 - 2*f) }

// overshoot goes a little too far and comes back.
func overshoot(f float64) float64 { g := f - 1; return 1 + 2.4*g*g*g + 1.4*g*g }

// bounceOut lands like a ball.
func bounceOut(f float64) float64 {
	const n, d = 7.5625, 2.75
	switch {
	case f < 1/d:
		return n * f * f
	case f < 2/d:
		f -= 1.5 / d
		return n*f*f + 0.75
	case f < 2.5/d:
		f -= 2.25 / d
		return n*f*f + 0.9375
	}
	f -= 2.625 / d
	return n*f*f + 0.984375
}

// glide moves the actor from where it is to x, y between t0 and t1.
func glide(a *stage.Actor, t0, t1, x, y float64, ease func(float64) float64) {
	x0, y0 := a.Where()
	a.Stay(t0)
	const n = 12
	for i := 1; i <= n; i++ {
		f := float64(i) / n
		e := ease(f)
		a.To(t0+(t1-t0)*f, x0+(x-x0)*e, y0+(y-y0)*e)
	}
}

// arc throws the actor to x, y; top is how far above the higher end it flies.
func arc(a *stage.Actor, t0, t1, x, y, top float64) {
	x0, y0 := a.Where()
	a.Stay(t0)
	peak := math.Min(y0, y) - top
	// height over time is a parabola through both ends and the peak
	u, d := math.Sqrt(y0-peak), math.Sqrt(y-peak)
	mid := u / (u + d + 1e-9)
	const n = 12
	for i := 1; i <= n; i++ {
		f := float64(i) / n
		q := (f - mid) * (u + d)
		a.To(t0+(t1-t0)*f, x0+(x-x0)*f, peak+q*q)
	}
}

// pop makes the actor grow from nothing at t.
func pop(a *stage.Actor, t float64) {
	a.StaySize(t).Size(t, 0, 0).Size(t+0.18, 1.2, 1.2).Size(t+0.3, 1, 1)
}

// Curtain brings every day back to its square in a wave from the left.
// Cells that are already home stay as they are.
func (p *Play) Curtain(t float64) {
	for _, c := range p.Active {
		at := t + float64(c.Col)*0.022 + float64(c.Row)*0.03
		c.StayFaded(at).StaySize(at).StayTurned(at)
		c.Jump(at, c.X, c.Y)
		c.Size(at, 0, 0).Fade(at, 1).Turn(at, 0).Paint(at, c.Home())
		c.Size(at+0.2, 1.15, 1.15).Size(at+0.32, 1, 1)
	}
}

// Away lets the empty graph fade out from t0 and come back at t1.
func (p *Play) Away(t0, t1 float64) {
	p.Board.StayFaded(t0).Fade(t0+0.7, 0).StayFaded(t1).Fade(t1+0.7, 1)
}

// City lets every week fall down into a tower that stands on the floor, from t on.
// It returns the height of each tower in squares and the time when all is quiet.
func (p *Play) City(t float64) (height []int, end float64) {
	height = make([]int, len(p.Cols))
	for w, col := range p.Cols {
		for i := len(col) - 1; i >= 0; i-- {
			c := col[i]
			if c.Day.Level == 0 {
				continue
			}
			at := t + float64(w)*0.018 + float64(height[w])*0.05
			dur := 0.55
			glide(c.Actor, at, at+dur, c.X, rowY(10-height[w]), bounceOut)
			height[w]++
			end = math.Max(end, at+dur)
		}
	}
	return
}

// Rise brings the towers back up.
func (p *Play) Rise(t float64) {
	for _, c := range p.Active {
		at := t + float64(c.Col)*0.018 + float64(c.Row)*0.04
		glide(c.Actor, at, at+0.6, c.X, c.Y, overshoot)
	}
}

// weekly is the number of contributions in each week.
func (p *Play) weekly() []int {
	out := make([]int, len(p.Cols))
	for i, c := range p.Cols {
		for _, d := range c {
			out[i] += d.Day.Count
		}
	}
	return out
}

// Best returns the n busiest days, the busiest first.
func (p *Play) Best(n int) []*Cell {
	out := append([]*Cell{}, p.Active...)
	sort.SliceStable(out, func(i, j int) bool { return out[i].Day.Count > out[j].Day.Count })
	return out[:min(n, len(out))]
}

/* ------------------------------------------------------------- programme */

// Find returns a show by name.
func Find(name string) *Show {
	for _, s := range All {
		if s.Name == name {
			return s
		}
	}
	return nil
}

func hash(parts ...any) uint64 {
	h := fnv.New64a()
	fmt.Fprint(h, parts...)
	return h.Sum64()
}

// Today picks the show for a day. Everybody gets an order of their own, and sees every show once before
// one comes back. Some days of the year have a show of their own.
func Today(user string, day time.Time) (*Show, uint64) {
	user = strings.ToLower(user)
	n := int(day.Unix() / 86400)
	seed := hash(user, "/", n)
	switch day.Format("01-02") {
	case "12-31", "01-01":
		return Find("fireworks"), seed
	}
	round := n / len(All)
	order := func(round int) []int {
		return rand.New(rand.NewPCG(hash(user), uint64(round))).Perm(len(All))
	}
	now, i := order(round), n%len(All)
	if before := order(round - 1); before[len(before)-1] == now[0] { // not twice in a row
		now[0], now[1] = now[1], now[0]
	}
	return All[now[i]], seed
}

// Caption is the line on the right: how much, and for how long.
func Caption(c *cal.Calendar) string {
	if c.Made {
		return ""
	}
	s := count(c.Total(), "CONTRIBUTION")
	if n := c.Streak(); n > 2 {
		s += fmt.Sprintf("  -  %d DAYS IN A ROW", n)
	}
	return s
}

func count(n int, what string) string {
	s := fmt.Sprint(n)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	if n != 1 {
		what += "S"
	}
	return s + " " + what
}
