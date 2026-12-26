package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func blackhole(p *Play) {
	const cx, cy, squash = Width / 2, 108.0, 0.27
	disk := func(r float64, c stage.Color, op float64) *stage.Actor {
		return p.Add(stage.Shape{stage.Circle(0, 0, r, stage.None)}, c, cx, cy).Fade(0, op)
	}
	halo := disk(30, stage.Red, 0.35).Layer(3)
	ring := disk(24, stage.Gold, 0.9).Layer(4)
	core := disk(19, stage.Void, 1).Layer(5)
	hole := []*stage.Actor{halo, ring, core}
	for _, a := range hole {
		a.Size(0, 0, 0).Size(0.8, 0, 0).Size(1.6, 1.15, 1.15).Size(1.9, 1, 1)
	}
	end := 5.0
	for _, c := range p.Active {
		dx, dy := c.X-cx, (c.Y-cy)/squash
		r, th := math.Hypot(dx, dy), math.Atan2(dy, dx)
		start := 1.7 + r/420*3.2 + p.Between(0, 0.5)
		c.Stay(start).StayTurned(start)
		c.Layer(2)
		// gravity pulls harder close by: the orbit gets smaller and faster
		const dt = 0.05
		v, t, r0 := 6.0, start, r
		for r > 13 {
			t += dt
			v += 5200 / (r + 22) * dt * 3.2
			r -= v * dt
			th += math.Sqrt(9000/(r+16)) * 0.16 * dt * 7
			r = math.Max(r, 12)
			s := math.Min(1, 0.25+r/(0.6*math.Min(r0, 220)))
			c.To(t, cx+r*math.Cos(th), cy+r*math.Sin(th)*squash)
			c.Turn(t, (th-math.Atan2(dy, dx))*180/math.Pi)
			c.Size(t, s, s)
		}
		c.Hide(t)
		end = math.Max(end, t)
	}
	// too much: it shakes, shrinks, and lets go
	t := end + 0.2
	for i := 0; i < 8; i++ {
		s := 1.1 + 0.1*float64(i%2) + 0.05*float64(i)
		for _, a := range hole {
			a.StaySize(t).Size(t+0.08, s, s)
		}
		t += 0.09
	}
	for _, a := range hole {
		a.Size(t+0.22, 0, 0)
	}
	t += 0.26
	wave := p.Add(stage.Shape{stage.Circle(0, 0, 100, stage.None)}, stage.Gold, cx, cy).Layer(1)
	wave.Fade(0, 0).Fade(t, 0).Fade(t, 0.8).Fade(t+0.7, 0)
	wave.Size(0, 0, 0).Size(t, 0, 0).Size(t+0.7, 4.6, 1.6)
	for _, c := range p.Active {
		d := math.Hypot(c.X-cx, c.Y-cy)
		t1 := t + 0.7 + d/500 + p.Between(0, 0.3)
		c.Jump(t, cx, cy).StaySize(t).Size(t, 0.3, 0.3).Show(t)
		c.StayTurned(t)
		a := math.Atan2(c.Y-cy, c.X-cx)
		far := 1.12 + p.Between(0, 0.1)
		c.To(t+(t1-t)*0.35, cx+(c.X-cx)*0.72, cy+(c.Y-cy)*0.9+math.Sin(a*3)*8)
		c.To(t+(t1-t)*0.65, cx+(c.X-cx)*far, cy+(c.Y-cy)*1.25)
		c.To(t1, c.X, c.Y)
		turns := math.Round(p.Between(-1, 1)) * 360
		c.Turn(t, turns).Turn(t1, 0)
		c.Size(t1, 1, 1)
	}
}
