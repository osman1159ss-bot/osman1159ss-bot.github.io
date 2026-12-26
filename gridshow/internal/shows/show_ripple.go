package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func ripple(p *Play) {
	drop := stage.Shape{stage.Circle(0, 0, 4, stage.None)}
	for i, best := range p.Best(6) {
		t := 0.8 + 1.6*float64(i)
		// a drop falls on one of the best days
		d := p.Add(drop, stage.Blue, best.X, -10).Layer(2)
		glide(d, t, t+0.6, best.X, best.Y, easeIn)
		d.Hide(t + 0.6)
		// and every day jumps when the ring gets there, less and less far out
		for _, c := range p.Active {
			far := math.Hypot(c.X-best.X, c.Y-best.Y)
			at, high := t+0.6+far/330, 26*math.Exp(-far/190)
			if high < 1.5 {
				continue
			}
			c.StaySize(at).Size(at+0.15, 1+high/40, 1+high/40).Size(at+0.4, 1, 1)
			if x, y := c.Where(); y == c.Y && at > c.Busy() {
				arc(c.Actor, at, at+0.4, x, y, high)
			}
		}
	}
}
