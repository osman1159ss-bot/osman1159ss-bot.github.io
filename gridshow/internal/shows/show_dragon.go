package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func dragon(p *Play) {
	const dt, speed, gap = 1.0 / 30, 250.0, 11.0
	head := stage.Shape{
		stage.Poly(stage.Gold, -6, -6, -15, -15, -9, -3), stage.Poly(stage.Gold, -6, 6, -15, 15, -9, 3),
		stage.Poly(stage.Red, -9, -7, 2, -8, 14, -4, 16, 0, 14, 4, 2, 8, -9, 7),
		stage.Circle(3, -4, 2.4, stage.White), stage.Circle(3, 4, 2.4, stage.White), stage.Circle(4, -4, 1.1, stage.Void), stage.Circle(4, 4, 1.1, stage.Void),
	}
	const parts = 26
	type point struct{ x, y, a float64 }
	x, y, a := -40.0, 60.0, 0.0
	var trail []point
	food := map[*Cell]bool{}
	for _, c := range p.Active {
		food[c] = true
	}
	tex := []*stage.Actor{p.Add(head, stage.Red, x, y).Layer(9)}
	for i := 1; i < parts; i++ {
		r := 7.5 * math.Pow(1-float64(i)/parts, 0.6)
		c := stage.Red
		if i%3 == 0 {
			c = stage.Gold
		}
		sh := stage.Shape{stage.Circle(0, 0, r, c)}
		if i == 6 || i == 7 { // wings
			sh = append(stage.Shape{stage.Poly(stage.Gold, 5, 0, -10, -26, -14, -12, -6, 0), stage.Poly(stage.Gold, 5, 0, -10, 26, -14, 12, -6, 0)}, sh...)
			if i == 7 {
				sh = sh[2:]
			}
		}
		tex = append(tex, p.Add(sh, c, x, y).Layer(8))
	}
	begin := 0.8
	t, end := begin, begin+15.5
	for i := range tex {
		tex[i].Stay(begin)
	}
	step := 0
	for ; ; t += dt {
		step++
		// to the place with the most days close by
		tx, ty, best := Width+60, 100.0, 0.0
		if t < end {
			for _, c := range p.Active {
				if !food[c] {
					continue
				}
				d := math.Hypot(c.X-x, c.Y-y)
				turn := math.Abs(math.Remainder(math.Atan2(c.Y-y, c.X-x)-a, 2*math.Pi))
				v := (1 + 0.25*float64(c.Day.Level)) / (26 + d) / (1 + turn*0.9)
				if v > best {
					tx, ty, best = c.X, c.Y, v
				}
			}
			if best == 0 {
				end = t
			}
		}
		want := math.Remainder(math.Atan2(ty-y, tx-x)-a, 2*math.Pi)
		a += math.Max(-5.2*dt, math.Min(5.2*dt, want))
		x, y = x+math.Cos(a)*speed*dt, y+math.Sin(a)*speed*dt
		trail = append(trail, point{x, y, a})
		for _, c := range p.Active {
			if food[c] && math.Hypot(c.X-x-math.Cos(a)*7, c.Y-y-math.Sin(a)*7) < 17 {
				delete(food, c)
				c.StaySize(t).Stay(t).Size(t+0.12, 0.2, 0.2).To(t+0.12, x+math.Cos(a)*9, y+math.Sin(a)*9).Hide(t + 0.12)
			}
		}
		for i, q := range tex {
			if step%4 != i%4 && i > 0 || i == 0 && step%3 != 0 {
				continue
			}
			k := len(trail) - 1 - int(float64(i)*gap/(speed*dt))
			if k < 0 {
				continue
			}
			w := trail[k]
			nx, ny := -math.Sin(w.a), math.Cos(w.a)
			s := 2.4 * math.Sin(t*9-float64(i)*0.7) * math.Min(1, float64(i)/5)
			q.To(t, w.x+nx*s, w.y+ny*s)
			if i == 0 || i == 6 {
				q.Turn(t, w.a*180/math.Pi)
			}
		}
		if t > end && x > Width+30+parts*gap || t > end+7 {
			break
		}
	}
	for i := range tex {
		tex[i].Hide(t)
	}
	// it breathes the year back
	at := t - 1.1
	d := p.Add(head, stage.Red, Width+40, 100).Layer(9)
	d.Turn(0, 180).Stay(at)
	d.To(at+0.6, Width-22, 100).To(at+0.9, Width-26, 97).To(at+2.6, Width-26, 103).To(at+3.2, Width+40, 100)
	at += 0.9
	for i := 0; i < 90; i++ {
		s := at + p.Between(0, 1.5)
		far := p.Between(160, 700)
		dy := p.Between(-1, 1) * far * 0.16
		dur := far / 560
		f := p.Add(stage.Shape{stage.Circle(0, 0, 5, stage.None)}, []stage.Color{stage.Red, stage.Gold, stage.Gold}[i%3], Width-42, 100).Layer(7).Fade(0, 0).Fade(s, 0).Fade(s, 0.85).Fade(s+dur, 0)
		f.Stay(s).To(s+dur, Width-42-far, 100+dy)
		k := far / 160
		f.Size(0, 0.5, 0.5).Size(s, 0.5, 0.5).Size(s+dur, k, k)
	}
	for _, c := range p.Active {
		if food[c] {
			continue
		}
		s := at + 0.1 + p.Between(0, 0.5) + (Width-c.X)/900
		c.Jump(s, Width-42, 100).Show(s).StaySize(s).Size(s, 0.3, 0.3)
		c.Paint(s, stage.Gold)
		dur := 0.25 + (Width-42-c.X)/900
		c.To(s+dur, c.X, c.Y).Size(s+dur, 1.25, 1.25).Size(s+dur+0.15, 1, 1)
		c.Paint(s+dur+0.35, c.Home())
	}
}
