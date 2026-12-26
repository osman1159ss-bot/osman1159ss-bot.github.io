package shows

import (
	"math"
	"sort"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func stars(p *Play) {
	const away, back = 0.8, 14.5
	p.Away(away, back)
	night := p.Add(stage.Shape{stage.Rect(0, 0, Width, Height-22, 0, stage.None)}, stage.Void, 0, 0).Layer(-20)
	night.Fade(0, 0).Fade(away, 0).Fade(away+1.4, 1).Fade(back, 1).Fade(back+1.3, 0)
	point := stage.Shape{stage.Poly(stage.None, 0, -6, 1.5, -1.5, 6, 0, 1.5, 1.5, 0, 6, -1.5, 1.5, -6, 0, -1.5, -1.5)}
	var edge []float64 // of a crescent: out along one circle, back along another
	for i := 0; i <= 16; i++ {
		a := math.Pi * (0.5 + float64(i)/16)
		edge = append(edge, 17*math.Cos(a), -17*math.Sin(a))
	}
	for i := 1; i < 16; i++ {
		a := math.Pi * (1.5 - float64(i)/16)
		edge = append(edge, 8*math.Cos(a), -17*math.Sin(a))
	}
	moon := p.Add(stage.Shape{stage.Poly(stage.White, edge...)}, stage.White, 90, 240).Layer(-6).Turn(0, 28)
	moon.Fade(0, 0).Show(away + 0.6).Stay(away + 0.6)
	for i := 0; i <= 12; i++ {
		f := float64(i) / 12
		moon.To(away+0.6+(back-away-0.6)*f, 90+640*f, 215-180*math.Sin(f*math.Pi*0.92+0.12))
	}
	moon.StayFaded(back-0.5).Fade(back+0.3, 0)
	// the sky: everybody drifts to a place that is free
	type star struct {
		x, y float64
		c    *Cell
		a    *stage.Actor
	}
	var sky []star
	for _, c := range p.Active {
		x, y := 0.0, 0.0
		for try := 0; try < 30; try++ {
			x, y = p.Between(14, Width-14), 12+(Height-52)*p.Float64()
			ok := true
			for _, s := range sky {
				ok = ok && math.Hypot(s.x-x, s.y-y) > 24
			}
			if ok {
				break
			}
		}
		t := away + p.Between(0, 1)
		k := 0.18 + 0.14*float64(c.Day.Level)
		glide(c.Actor, t, t+1.8, x, y, easeInOut)
		c.StaySize(t).Size(t+1.8, 0.3, 0.3)
		c.StayFaded(t+1.6).Fade(t+1.8, 0)
		col := stage.White
		if c.Day.Level == 4 {
			col = stage.Gold
		}
		a := p.Add(point, col, x, y).Layer(-4).Fade(0, 0).Fade(t+1.5, 0).Fade(t+1.9, 0.9)
		a.Size(0, k, k)
		for q := t + 2.4 + p.Between(0, 2.5); q < back-0.8; q += p.Between(2.6, 4.2) { // twinkle
			a.StayFaded(q).Fade(q+0.25, 0.3).Fade(q+0.55, 0.9)
		}
		home := back + p.Between(0, 1)
		a.StayFaded(home-0.1).Fade(home+0.1, 0)
		c.StayFaded(home).Fade(home+0.15, 1)
		c.StaySize(home).Size(home+1.2, 1, 1)
		glide(c.Actor, home, home+1.3, c.X, c.Y, easeInOut)
		sky = append(sky, star{x, y, c, a})
	}
	// pictures in the sky: from the best days to their neighbours
	bright := append([]star{}, sky...)
	sort.SliceStable(bright, func(i, j int) bool { return bright[i].c.Day.Count > bright[j].c.Day.Count })
	used := map[*Cell]bool{}
	t := away + 3.2
	for i := 0; i < len(bright) && t < back-3; i++ {
		s := bright[i]
		if used[s.c] {
			continue
		}
		used[s.c] = true
		t2 := t
		for n := 0; n < 5+p.IntN(3); n++ {
			best, far := -1, 105.0
			for j, o := range sky {
				if d := math.Hypot(o.x-s.x, o.y-s.y); !used[o.c] && d < far && d > 26 && o.c.Day.Level > 1 {
					best, far = j, d
				}
			}
			if best < 0 {
				break
			}
			o := sky[best]
			used[o.c] = true
			l := p.Add(stage.Shape{stage.Rect(0, -0.6, far, 1.2, 0, stage.None)}, stage.Blue, s.x, s.y).Layer(-5)
			l.Turn(0, math.Atan2(o.y-s.y, o.x-s.x)*180/math.Pi)
			l.Fade(0, 0).Fade(t2, 0).Fade(t2, 0.75).Fade(back-1.2, 0.75).Fade(back-0.4, 0)
			l.Size(0, 0, 1).Size(t2, 0, 1).Size(t2+0.35, 1, 1)
			t2 += 0.35
			if p.IntN(3) > 0 { // sometimes a branch
				s = o
			}
		}
		t += 0.75
	}
	for i := 0; i < 4; i++ { // make a wish
		t := 4 + float64(i)*2.3 + p.Between(0, 1)
		x, y := p.Between(120, Width-60), p.Between(5, 50)
		m := p.Add(stage.Shape{stage.Poly(stage.None, 0, -1.2, 0, 1.2, 58, -26)}, stage.White, x, y).Layer(-3).Fade(0, 0).Fade(t, 0).Fade(t, 1).Fade(t+0.55, 0)
		m.Stay(t).To(t+0.55, x-190, y+85)
	}
}
