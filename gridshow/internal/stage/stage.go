// Package stage holds a performance: actors, and where they are at each moment.
// A show only says what happens. The same performance is then written as SVG, GIF or terminal frames.
package stage

import (
	"math"
	"sort"
)

// Color is a role, not a value: the theme decides how it looks.
type Color uint8

// The roles. L0 to L4 are the five greens of the contribution graph.
const (
	None Color = iota
	L0
	L1
	L2
	L3
	L4
	Ink   // text
	Dim   // quiet text and lines
	Red   // fire, danger
	Gold  // coins, sparks, windows
	Blue  // water, glass
	Metal // machines
	Dark  // the dark parts of machines
	White
	Void // black in every theme
	colors
)

// Level returns the green for a level from 0 to 4.
func Level(n int) Color { return L0 + Color(max(0, min(4, n))) }

type kind uint8

const (
	rect kind = iota
	circle
	poly
)

// Part is one simple shape of an actor, around the actor's own origin.
type Part struct {
	kind kind
	v    [5]float64 // rect: x y w h r; circle: x y r
	pts  []float64
	fill Color // None: the color of the actor
}

// Rect is a rectangle with its top left corner at x, y and corners rounded by r.
func Rect(x, y, w, h, r float64, c Color) Part {
	return Part{kind: rect, v: [5]float64{x, y, w, h, r}, fill: c}
}

// Circle is a circle around x, y.
func Circle(x, y, r float64, c Color) Part {
	return Part{kind: circle, v: [5]float64{x, y, r}, fill: c}
}

// Poly is a closed polygon: x, y, x, y, ...
func Poly(c Color, pts ...float64) Part { return Part{kind: poly, pts: pts, fill: c} }

// Shape is what an actor looks like.
type Shape []Part

// Pixels draws a shape from text, one letter for each pixel of the given size, centered on the origin.
// A dot or a space is empty; colors says what each letter means.
func Pixels(size float64, colors map[rune]Color, rows ...string) Shape {
	w := 0
	for _, r := range rows {
		w = max(w, len(r))
	}
	x0, y0 := -float64(w)*size/2, -float64(len(rows))*size/2
	type run struct{ x, w int }
	var out Shape
	open := map[run]int{} // runs that can grow downwards, by index in out
	for y, row := range rows {
		next := map[run]int{}
		for x := 0; x < len(row); {
			c := rune(row[x])
			n := x + 1
			for n < len(row) && rune(row[n]) == c {
				n++
			}
			if c != '.' && c != ' ' {
				k := run{x, n - x}
				if i, ok := open[k]; ok && out[i].fill == colors[c] {
					out[i].v[3] += size
					next[k] = i
				} else {
					next[k] = len(out)
					out = append(out, Rect(x0+float64(x)*size, y0+float64(y)*size, float64(n-x)*size, size, 0, colors[c]))
				}
			}
			x = n
		}
		open = next
	}
	return out
}

type key struct{ t, a, b float64 }

// Actor is one thing on the stage. Between two keys it moves in a straight line at a steady speed;
// two keys at the same moment are a jump.
type Actor struct {
	shape Shape
	fill  Color
	layer int
	pos   []key
	rot   []key
	size  []key
	fade  []key
	paint []key // jumps only
}

// Stage is a performance that repeats after Dur seconds.
type Stage struct {
	W, H   float64
	Dur    float64
	actors []*Actor
}

// Add puts an actor on the stage. Later actors are in front of earlier ones.
func (s *Stage) Add(shape Shape, fill Color, x, y float64) *Actor {
	a := &Actor{shape: shape, fill: fill}
	a.pos = append(a.pos, key{0, x, y})
	s.actors = append(s.actors, a)
	return a
}

// Layer moves the actor behind (negative) or in front of (positive) the others.
func (a *Actor) Layer(n int) *Actor { a.layer = n; return a }

func put(ks []key, k key) []key {
	if n := len(ks); n > 0 && k.t < ks[n-1].t { // shows write forward in time; tiny steps back are rounding
		k.t = ks[n-1].t
	}
	return append(ks, k)
}

func last(ks []key, a, b float64) (float64, float64) {
	if n := len(ks); n > 0 {
		return ks[n-1].a, ks[n-1].b
	}
	return a, b
}

// To is where the actor is at time t.
func (a *Actor) To(t, x, y float64) *Actor { a.pos = put(a.pos, key{t, x, y}); return a }

// Stay keeps the actor in its last place until t.
func (a *Actor) Stay(t float64) *Actor {
	x, y := last(a.pos, 0, 0)
	return a.To(t, x, y)
}

// Jump puts the actor somewhere else at once.
func (a *Actor) Jump(t, x, y float64) *Actor { return a.Stay(t).To(t, x, y) }

// Turn is the angle at time t, in degrees clockwise.
func (a *Actor) Turn(t, deg float64) *Actor {
	if len(a.rot) == 0 {
		a.rot = append(a.rot, key{})
	}
	a.rot = put(a.rot, key{t, deg, 0})
	return a
}

// StayTurned keeps the angle until t.
func (a *Actor) StayTurned(t float64) *Actor { r, _ := last(a.rot, 0, 0); return a.Turn(t, r) }

// Size is the scale at time t.
func (a *Actor) Size(t, sx, sy float64) *Actor {
	if len(a.size) == 0 {
		a.size = append(a.size, key{0, 1, 1})
	}
	a.size = put(a.size, key{t, sx, sy})
	return a
}

// StaySize keeps the scale until t.
func (a *Actor) StaySize(t float64) *Actor { x, y := last(a.size, 1, 1); return a.Size(t, x, y) }

// Fade is the opacity at time t.
func (a *Actor) Fade(t, op float64) *Actor {
	if len(a.fade) == 0 {
		a.fade = append(a.fade, key{0, 1, 0})
	}
	a.fade = put(a.fade, key{t, op, 0})
	return a
}

// StayFaded keeps the opacity until t.
func (a *Actor) StayFaded(t float64) *Actor { o, _ := last(a.fade, 1, 0); return a.Fade(t, o) }

// Show makes the actor visible at t, at once.
func (a *Actor) Show(t float64) *Actor {
	if len(a.fade) == 0 && t > 0 {
		a.fade = append(a.fade, key{0, 0, 0})
	}
	return a.StayFaded(t).Fade(t, 1)
}

// Hide makes the actor invisible at t, at once.
func (a *Actor) Hide(t float64) *Actor { return a.StayFaded(t).Fade(t, 0) }

// Paint changes the color at t, at once.
func (a *Actor) Paint(t float64, c Color) *Actor {
	a.paint = put(a.paint, key{t, float64(c), 0})
	return a
}

// Color is the color the actor has after everything painted so far.
func (a *Actor) Color() Color { c, _ := last(a.paint, float64(a.fill), 0); return Color(c) }

// Busy is the moment of the last place given to the actor.
func (a *Actor) Busy() float64 { return a.pos[len(a.pos)-1].t }

// Where is the last place given to the actor.
func (a *Actor) Where() (x, y float64) { return last(a.pos, 0, 0) }

func at(ks []key, t, a, b float64) (float64, float64) {
	n := len(ks)
	if n == 0 {
		return a, b
	}
	i := sort.Search(n, func(i int) bool { return ks[i].t > t }) // the first key after t
	if i == 0 {
		return ks[0].a, ks[0].b
	}
	k := ks[i-1]
	if i == n || ks[i].t <= k.t {
		return k.a, k.b
	}
	f := (t - k.t) / (ks[i].t - k.t)
	return k.a + (ks[i].a-k.a)*f, k.b + (ks[i].b-k.b)*f
}

func (a *Actor) colorAt(t float64) Color {
	c := a.fill
	for _, k := range a.paint {
		if k.t > t {
			break
		}
		c = Color(k.a)
	}
	return c
}

// thin drops keys that lie on the line between their neighbours, within tol.
func thin(ks []key, tol float64) []key {
	if len(ks) < 3 {
		return ks
	}
	keep := make([]bool, len(ks))
	keep[0], keep[len(ks)-1] = true, true
	var split func(i, j int)
	split = func(i, j int) {
		if j-i < 2 {
			return
		}
		worst, at := tol, -1
		p, q := ks[i], ks[j]
		for m := i + 1; m < j; m++ {
			f := 0.0
			if q.t > p.t {
				f = (ks[m].t - p.t) / (q.t - p.t)
			}
			if d := math.Hypot(ks[m].a-p.a-(q.a-p.a)*f, ks[m].b-p.b-(q.b-p.b)*f); d > worst {
				worst, at = d, m
			}
		}
		if at >= 0 {
			keep[at] = true
			split(i, at)
			split(at, j)
		}
	}
	// jumps split the track into pieces that are handled one by one
	start := 0
	for i := 1; i < len(ks); i++ {
		if ks[i].t == ks[i-1].t {
			keep[i-1], keep[i] = true, true
			split(start, i-1)
			start = i
		}
	}
	split(start, len(ks)-1)
	out := make([]key, 0, 8)
	for i, k := range ks {
		if keep[i] {
			out = append(out, k)
		}
	}
	return out
}

func moves(ks []key) bool {
	for _, k := range ks {
		if k.a != ks[0].a || k.b != ks[0].b {
			return true
		}
	}
	return false
}

func (s *Stage) sorted() []*Actor {
	out := append([]*Actor{}, s.actors...)
	sort.SliceStable(out, func(i, j int) bool { return out[i].layer < out[j].layer })
	return out
}

// Quiet is the moment after which nothing that can be seen changes any more.
func (s *Stage) Quiet() float64 {
	quiet := 0.0
	for _, a := range s.actors {
		for i, ks := range [][]key{a.pos, a.rot, a.size, a.fade, a.paint} {
			prev := key{a: float64(a.fill)} // only for paint; the others begin with a key at 0
			for j, k := range ks {
				if j > 0 || i == 4 {
					if k.t > quiet && (k.a != prev.a || k.b != prev.b) && a.seen(s, prev.t, k.t, i == 3) {
						quiet = k.t
					}
				}
				prev = k
			}
		}
	}
	return quiet
}

// seen says whether the actor can be seen on its way from t0 to t1.
func (a *Actor) seen(s *Stage, t0, t1 float64, fading bool) bool {
	if fading { // the change itself is what is seen, unless it happens off the stage
		return a.near(s, t0) || a.near(s, t1)
	}
	for i := 0; i <= 4; i++ {
		t := t0 + (t1-t0)*float64(i)/4
		if t0 == t1 {
			t = t1 - 1e-6 + 2e-6*float64(i%2)
		}
		if op, _ := at(a.fade, t, 1, 0); op > 0 && a.near(s, t) {
			return true
		}
	}
	return false
}

func (a *Actor) near(s *Stage, t float64) bool {
	x, y := at(a.pos, t, 0, 0)
	sx, sy := at(a.size, t, 1, 1)
	r := 0.0
	for _, p := range a.shape {
		x0, y0, x1, y1 := p.bounds()
		r = max(r, math.Abs(x0), math.Abs(x1), math.Abs(y0), math.Abs(y1))
	}
	r *= max(math.Abs(sx), math.Abs(sy))
	return x+r > 0 && x-r < s.W && y+r > 0 && y-r < s.H
}
