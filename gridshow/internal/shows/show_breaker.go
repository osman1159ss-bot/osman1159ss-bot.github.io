package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func breaker(p *Play) {
	const (
		dt     = 1.0 / 240
		speed  = 400.0
		radius = 4.0
		padY   = 186.0
		length = 25.0
	)
	pad := p.Add(stage.Shape{stage.Rect(-32, -3, 64, 7, 3.5, stage.None)}, stage.Blue, Width/2, padY)
	pad.Size(0, 0, 1).Size(0.5, 0, 1).Size(0.8, 1, 1)
	type ball struct {
		a          *stage.Actor
		x, y, u, v float64
	}
	var balls []*ball
	add := func(t, x, y, ang float64) {
		b := &ball{a: p.Add(stage.Shape{stage.Circle(0, 0, radius, stage.None)}, stage.Red, x, y).Layer(5), x: x, y: y, u: math.Cos(ang) * speed, v: math.Sin(ang) * speed}
		b.a.Fade(0, 0).Show(t).Stay(t)
		balls = append(balls, b)
	}
	grid := map[[2]int]*Cell{}
	lives := map[*Cell]int{}
	for _, c := range p.Active {
		grid[[2]int{c.Col, c.Row}] = c
		lives[c] = c.Day.Level
	}
	px, hits, next := Width/2, 0, []int{6, 16, 30, 50}
	t := 1.0
	add(t, px, padY-8, -math.Pi/2+0.35)
	for ; t < length && len(grid) > 0; t += dt {
		for bi := 0; bi < len(balls); bi++ {
			b := balls[bi]
			turned := false
			b.x += b.u * dt
			b.y += b.v * dt
			if b.x < 20 && b.u < 0 || b.x > Width-20 && b.u > 0 {
				b.u, turned = -b.u, true
			}
			if b.y < 10 && b.v < 0 {
				b.v, turned = -b.v, true
			}
			if b.y > padY-7 && b.v > 0 {
				off := math.Max(-1, math.Min(1, (b.x-px)/30))
				ang := -math.Pi/2 + off*0.55 + p.Between(-0.35, 0.35)
				b.u, b.v, turned = math.Cos(ang)*speed, math.Sin(ang)*speed, true
			}
			col, row := int(math.Round((b.x-Left)/Pitch)), int(math.Round((b.y-Top)/Pitch))
			for _, k := range [5][2]int{{col, row}, {col - 1, row}, {col + 1, row}, {col, row - 1}, {col, row + 1}} {
				c := grid[k]
				if c == nil {
					continue
				}
				nx, ny := math.Max(c.X-Side/2, math.Min(b.x, c.X+Side/2)), math.Max(c.Y-Side/2, math.Min(b.y, c.Y+Side/2))
				dx, dy := b.x-nx, b.y-ny
				if dx*dx+dy*dy > radius*radius {
					continue
				}
				if math.Abs(b.x-c.X) > math.Abs(b.y-c.Y) {
					if (b.x-c.X)*b.u < 0 {
						b.u = -b.u
					}
				} else if (b.y-c.Y)*b.v < 0 {
					b.v = -b.v
				}
				turned = true
				hits++
				lives[c]--
				if lives[c] <= 0 {
					delete(grid, k)
					c.StaySize(t).Size(t+0.06, 1.35, 1.35).Size(t+0.16, 0, 0)
				} else {
					c.Paint(t, stage.Level(lives[c]))
					c.StaySize(t).Size(t+0.05, 1.3, 1.3).Size(t+0.14, 1, 1)
				}
				if len(next) > 0 && hits >= next[0] {
					next = next[1:]
					add(t, b.x, b.y, math.Atan2(b.v, b.u)+0.5)
				}
				break
			}
			if turned {
				b.a.To(t, b.x, b.y)
			}
		}
		// the paddle goes to where the next ball comes down
		best, goal := math.Inf(1), px
		for _, b := range balls {
			if b.v > 0 {
				if eta := (padY - 7 - b.y) / b.v; eta < best {
					x := b.x + b.u*eta
					for x < 20 || x > Width-20 { // off the walls
						if x < 20 {
							x = 40 - x
						} else {
							x = 2*(Width-20) - x
						}
					}
					best, goal = eta, x
				}
			}
		}
		if step := 1500 * dt; math.Abs(goal-px) > step {
			goal = px + math.Copysign(step, goal-px)
		}
		px = goal
		if int(math.Round(t/dt))%12 == 0 {
			pad.To(t, px, padY)
		}
	}
	for _, b := range balls {
		b.a.To(t, b.x, b.y).Hide(t)
	}
	pad.StaySize(t).Size(t+0.3, 0, 1)
	pad.StaySize(t+0.4).Jump(t+0.4, Width/2, padY)
	// what is left goes out together
	for _, c := range grid {
		at := t + 0.1 + float64(c.Col)*0.01
		c.StaySize(at).Size(at+0.06, 1.3, 1.3).Size(at+0.2, 0, 0)
	}
	p.Curtain(t + 1)
}
