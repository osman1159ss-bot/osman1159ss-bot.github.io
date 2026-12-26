package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var fish = stage.Shape{
	stage.Poly(stage.None, 8, 0, 4, -4, -2, -4.4, -6, -0.8, -10, -4.5, -10, 4.5, -6, 0.8, -2, 4.4, 4, 4),
	stage.Circle(4, -1.2, 1, stage.White),
}

var whale = stage.Pixels(4.2, map[rune]stage.Color{'b': stage.Blue, 'w': stage.White, 'd': stage.Void},
	"..............................",
	"......bbbbbbbbbb..............",
	"....bbbbbbbbbbbbbbb.......b..b",
	"...bbbbbbbbbbbbbbbbbb.....bbbb",
	"..bbdbbbbbbbbbbbbbbbbbb...bbb.",
	"..bbbbbbbbbbbbbbbbbbbbbbbbbb..",
	"..wwwwwwbbbbbbbbbbbbbbbbbb....",
	"...wwwwwwwwbbbbbbbbbbb........",
	".....wwwwwwbbbbbbb............",
	"..........bbb.................",
	"...........bb.................",
)

func aquarium(p *Play) {
	const (
		dt   = 0.05
		home = 13.6
	)
	p.Away(1.2, 15.6)
	water := p.Add(stage.Shape{stage.Rect(-Width/2, -Height, Width, Height, 0, stage.None)}, stage.Blue, Width/2, Height).Layer(-20)
	water.Fade(0, 0.16).Size(0, 1, 0).Size(0.4, 1, 0).Size(2.6, 1, 1).Size(15.4, 1, 1).Size(17.2, 1, 0)
	school := append([]*Cell{}, p.Active...)
	p.Shuffle(len(school), func(i, j int) { school[i], school[j] = school[j], school[i] })
	if len(school) > 130 {
		for _, c := range school[130:] { // the rest sinks and waits at the bottom
			at := 1.4 + p.Between(0, 1)
			glide(c.Actor, at, at+p.Between(1.2, 2.2), c.X+p.Between(-9, 9), p.Between(186, 193), easeInOut)
			c.Turn(at, 0).Turn(at+1.5, p.Between(-70, 70))
			back := home + 0.6 + p.Between(0, 1)
			c.StayTurned(back).Turn(back+1, 0)
			glide(c.Actor, back, back+1.1, c.X, c.Y, easeInOut)
		}
		school = school[:130]
	}
	whaleX := func(t float64) float64 { return Width + 100 - (t-6)*190 }
	wh := p.Add(whale, stage.Blue, Width+100, 100).Layer(-3)
	for t := 6.0; t <= 12; t += 0.5 {
		wh.To(t, whaleX(t), 100+7*math.Sin(t*1.4))
	}
	wh.Stay(12.2).Jump(12.2, Width+100, 100)
	for _, c := range school {
		size := 0.62 + 0.17*float64(c.Day.Level)
		f := p.Add(fish, c.Home(), c.X, c.Y).Layer(2)
		if c.Day.Level > 2 {
			f.Layer(3)
		}
		start := 1.3 + (170-c.Y)/170*1.1 + p.Between(0, 0.4)
		c.Hide(start)
		f.Fade(0, 0).Show(start).Stay(start)
		x, y, vx, vy := c.X, c.Y, 0.0, 0.0
		face := 1.0
		if p.IntN(2) == 0 {
			face = -1
		}
		f.Size(0, face*size, size)
		tx, ty := x, y
		cruise := p.Between(35, 75) * (1.25 - size*0.35)
		next := start
		step := 0
		t := start
		for ; ; t += dt {
			step++
			goHome := t > home+float64(c.Col)*0.012
			if goHome {
				tx, ty = c.X, c.Y
			} else if t > next || math.Hypot(tx-x, ty-y) < 12 {
				tx, ty = math.Max(30, math.Min(Width-30, x+p.Between(-260, 260))), p.Between(18, 182)
				next = t + p.Between(1.6, 3.6)
			}
			dx, dy := tx-x, ty-y
			d := math.Hypot(dx, dy) + 1e-9
			v := cruise
			if goHome {
				v = math.Min(230, d*3.4+14)
			}
			ax, ay := (dx/d*v-vx)*2.2, (dy/d*v*0.7-vy)*2.2
			if goHome {
				ax, ay = (dx/d*v-vx)*9, (dy/d*v-vy)*9
			}
			if t > 6 && t < 11.5 { // make way for the big one
				wx, wy := x-whaleX(t), y-100
				if q := math.Hypot(wx*0.8, wy*1.4); q < 105 {
					push := (105 - q) * 14
					ax += wx / (q + 1) * push * 0.5
					ay += wy / (q + 1) * push
				}
			}
			vx, vy = vx+ax*dt, vy+ay*dt
			x, y = x+vx*dt, math.Max(10, math.Min(190, y+vy*dt))
			if goHome && d < 3 || t > home+5 {
				break
			}
			if vx*face < -6 {
				f.StaySize(t).Size(t+0.18, -face*size, size)
				face = -face
			}
			if step%5 == 0 {
				f.To(t, x, y)
			}
		}
		f.To(t, c.X, c.Y).Hide(t)
		c.StayFaded(t).Fade(t, 1)
		pop(c.Actor, t)
	}
	for i := 0; i < 34; i++ {
		t, x, r := p.Between(1.5, 13), p.Between(40, Width-40), p.Between(1.2, 3.4)
		b := p.Add(stage.Shape{stage.Circle(0, 0, r, stage.None)}, stage.Blue, x, 206).Fade(0, 0).Fade(t, 0).Fade(t, 0.5).Stay(t)
		for j := 1; j <= 5; j++ {
			b.To(t+float64(j)*0.5, x+p.Between(-5, 5), 206-float64(j)*40)
		}
		b.Hide(t + 2.5)
	}
}
