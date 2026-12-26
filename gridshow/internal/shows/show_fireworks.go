package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func fireworks(p *Play) {
	p.Away(0.6, 19.4)
	height, t := p.City(0.8)
	spark := stage.Shape{stage.Circle(0, 0, 2.5, stage.None)}
	tail := stage.Shape{stage.Rect(-1, 0, 2, 16, 1, stage.None)}
	hues := []stage.Color{stage.Red, stage.Gold, stage.Blue, stage.L4, stage.L2, stage.White}
	t += 0.3
	for i := 0; i < 22; i++ {
		w := 2 + p.IntN(max(1, len(p.Cols)-4))
		x, y0 := colX(w), rowY(10-height[w])-8
		hx, hy := x+p.Between(-30, 30), p.Between(28, 78)
		hx = math.Max(50, math.Min(Width-50, hx))
		up := 0.75
		r := p.Add(tail, stage.Gold, x, y0).Layer(-2).Fade(0, 0).Show(t).Stay(t)
		glide(r, t, t+up, hx, hy, easeOut)
		r.Turn(t, math.Atan2(hx-x, y0-hy)*180/math.Pi)
		r.Size(t, 1, 1).Size(t+up, 1, 0.2)
		r.Hide(t + up)
		at := t + up
		c, c2 := hues[p.IntN(len(hues))], hues[p.IntN(len(hues))]
		if c == stage.White { // white is invisible on a white page
			c = stage.Gold
		}
		if c2 == stage.White {
			c2 = stage.Red
		}
		flash := p.Add(stage.Shape{stage.Circle(0, 0, 12, stage.None)}, c, hx, hy).Layer(-1).Fade(0, 0).Show(at).Fade(at+0.25, 0)
		flash.Size(at, 0.3, 0.3).Size(at+0.25, 1.8, 1.8)
		n := 22 + p.IntN(12)
		reach := p.Between(44, 70)
		rings := 1 + p.IntN(2)
		for k := 0; k < n; k++ {
			a := 2 * math.Pi * (float64(k) + p.Between(-0.15, 0.15)) / float64(n)
			v, col := reach, c
			if rings == 2 && k%2 == 1 {
				v, col = reach*0.55, c2
			}
			s := p.Add(spark, col, hx, hy).Layer(-1).Fade(0, 0).Show(at).Stay(at)
			for j := 1; j <= 5; j++ {
				f := float64(j) / 5
				e := 1 - math.Pow(1-f, 3) // the air stops it, then it falls
				s.To(at+1.3*f, hx+math.Cos(a)*v*e, hy+math.Sin(a)*v*e*0.92+22*f*f)
			}
			s.Fade(at+0.7, 1).Fade(at+1.3, 0)
		}
		if i > 14 {
			t += p.Between(0.12, 0.35) // the finale
		} else {
			t += p.Between(0.4, 0.9)
		}
	}
	// windows blink in the towers
	for i, c := range p.Best(30) {
		at := 3 + float64(i)*0.33
		c.Paint(at, stage.Gold)
		c.Paint(at+p.Between(1.2, 4), c.Home())
	}
	p.Board.StayFaded(t + 1.6)
	p.Rise(math.Max(t+1.6, 19.4))
}
