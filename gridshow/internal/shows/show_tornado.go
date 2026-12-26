package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func tornado(p *Play) {
	const start, end, foot = 1.0, 12.5, 190.0
	x := func(t float64) float64 { // the path of its foot: across, back a little, and out
		f := (t - start) / (end - start)
		return -90 + (Width+180)*(f+0.09*math.Sin(f*4*math.Pi))
	}
	lean := func(t, h float64) float64 { return h * h * 34 * math.Sin(t*1.7) } // h: 0 at the foot, 1 at the top
	radius := func(h float64) float64 { return 7 + 62*math.Pow(h, 1.5) }
	for i := 0; i < 22; i++ { // rings of dust
		h := float64(i) / 21
		r := radius(h)
		a := p.Add(stage.Shape{stage.Rect(-r, -2.6, 2*r, 5.2, 2.6, stage.None)}, stage.Dim, x(start), foot-h*180).Layer(-1)
		if i%2 == 0 {
			a.Layer(4)
		}
		a.Fade(0, 0.3)
		for t := start; t <= end+0.01; t += 0.23 {
			a.To(t, x(t)+lean(t, h)+6*math.Sin(t*9+float64(i)*1.9), foot-h*180)
		}
		a.Jump(end+0.1, x(start), foot-h*180)
	}
	for _, c := range p.Active {
		// caught when it is close
		t := start
		for t < end && math.Abs(x(t)+lean(t, (foot-c.Y)/180)-c.X) > 34 {
			t += 0.03
		}
		h, th := (foot-c.Y)/180, math.Atan2(0, c.X-x(t))
		out := t + p.Between(1.6, 4)
		if out > end-0.3 {
			out = end - 0.3
		}
		spin := p.Between(6, 9)
		target := p.Between(0.25, 1)
		t0 := t
		c.Stay(t)
		for ; t < out; t += 0.1 {
			f := math.Min(1, (t-t0)/0.6)
			r := radius(h) * (0.85 + 0.25*math.Sin(float64(c.Col)))
			gx, gy := x(t)+lean(t, h)+math.Cos(th)*r, foot-h*180+math.Sin(th)*r*0.16
			c.To(t, c.X+(gx-c.X)*easeInOut(f), c.Y+(gy-c.Y)*easeInOut(f))
			c.Turn(t, (t-t0)*300)
			s := 0.82 + 0.2*math.Sin(th)*f
			c.Size(t, s, s)
			th += spin * 0.1 / (0.6 + h*0.7)
			h += (target - h) * 0.04
		}
		// thrown out, and home
		turn := math.Round((t - t0) * 300 / 360)
		fly := p.Between(0.9, 1.5)
		arc(c.Actor, t, t+fly, c.X, c.Y, p.Between(4, 20))
		c.StayTurned(t).Turn(t+fly, turn*360).Turn(t+fly, 0)
		c.StaySize(t).Size(t+fly, 1, 1).Size(t+fly+0.08, 1.2, 0.8).Size(t+fly+0.2, 1, 1)
	}
}
