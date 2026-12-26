package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func garden(p *Play) {
	p.Away(0.8, 14)
	soil := p.Add(stage.Shape{stage.Rect(-Width/2+28, 0, Width-56, 5, 2.5, stage.None)}, stage.Dim, Width/2, 194)
	soil.Size(0, 0, 1).Size(0.5, 0, 1).Size(1.2, 1, 1).Size(14, 1, 1).Size(14.8, 0, 1)
	for _, c := range p.Active { // sow
		t := 1 + float64(c.Col)*0.02 + float64(6-c.Row)*0.05
		c.StaySize(t).Size(t+0.5, 0.4, 0.4)
		glide(c.Actor, t, t+0.55, c.X, 193, easeIn)
		c.StayFaded(t+0.6).Fade(t+0.9, 0)
	}
	// the cloud
	cloud := stage.Shape{stage.Circle(-26, 4, 13, stage.None), stage.Circle(-8, -5, 18, stage.None), stage.Circle(14, -2, 15, stage.None), stage.Circle(30, 5, 11, stage.None), stage.Rect(-30, 3, 62, 14, 7, stage.None)}
	const c0, c1 = 3.0, 8.2
	cx := func(t float64) float64 { return -70 + (t-c0)/(c1-c0)*(Width+140) }
	p.Add(cloud, stage.Metal, -70, 26).Layer(5).Stay(c0).To(c1, Width+70, 26).Jump(c1+0.1, -70, 26)
	for i := 0; i < 90; i++ {
		t := c0 + 0.3 + p.Between(0, c1-c0-0.6)
		x := cx(t) + p.Between(-34, 34)
		d := p.Add(stage.Shape{stage.Rect(-0.8, -4, 1.6, 8, 0.8, stage.None)}, stage.Blue, x, 44).Layer(4).Fade(0, 0).Show(t).Stay(t)
		d.To(t+0.55, x-3, 190).Hide(t + 0.55)
	}
	weekly := p.weekly()
	most := 1
	for _, n := range weekly {
		most = max(most, n)
	}
	petals := []stage.Color{stage.Red, stage.Gold, stage.Blue, stage.White}
	type bloom struct{ x, y, t float64 }
	var blooms []bloom
	for w, n := range weekly {
		if n == 0 {
			continue
		}
		x := colX(w)
		h := 22 + 118*math.Sqrt(float64(n)/float64(most))*p.Between(0.8, 1)
		t := c0 + (x+70)/(Width+140)*(c1-c0) + 0.5
		grow := 1.3 + h/160
		out := 13.2 + float64(w)*0.012
		green := stage.L3
		if w%3 == 0 {
			green = stage.L4
		}
		stem := p.Add(stage.Shape{stage.Rect(-1, -h, 2, h, 1, stage.None)}, green, x, 194).Layer(1)
		stem.Size(0, 1, 0).Size(t, 1, 0).Size(t+grow*0.6, 1, 0.8).Size(t+grow, 1, 1).Size(out, 1, 1).Size(out+0.5, 1, 0)
		for l, f := range []float64{0.35, 0.6} {
			if h*f < 14 {
				continue
			}
			s := []float64{1, -1}[(l+w)%2]
			leaf := p.Add(stage.Shape{stage.Poly(stage.None, 0, 0, 4*s, -5, 10*s, -5, 6*s, 0)}, green, x, 194-h*f).Layer(1)
			at := t + grow*(f+0.15)
			leaf.Size(0, 0, 0).Size(at, 0, 0).Size(at+0.3, 1, 1).Size(out, 1, 1).Size(out+0.2, 0, 0)
		}
		pc := petals[(w*7+n)%3]
		r := 2.6 + 2.2*float64(n)/float64(most)
		fl := p.Add(stage.Shape{
			stage.Circle(r, 0, r, pc), stage.Circle(-r, 0, r, pc), stage.Circle(0, r, r, pc), stage.Circle(0, -r, r, pc),
			stage.Circle(0, 0, r*0.75, stage.White),
		}, pc, x, 194-h).Layer(2)
		at := t + grow*0.95
		fl.Size(0, 0, 0).Size(at, 0, 0).Size(at+0.35, 1.25, 1.25).Size(at+0.5, 1, 1)
		fl.Turn(0, 45).Turn(at+0.5, 45).Turn(at+2, 52).Turn(at+3.5, 38).Turn(out, 45)
		fl.StaySize(out-0.2).Size(out+0.1, 0, 0)
		blooms = append(blooms, bloom{x, 194 - h, at})
	}
	bee := stage.Shape{stage.Circle(-1.5, -4, 3, stage.White), stage.Circle(2, -4.4, 3, stage.White), stage.Rect(-5, -3, 10, 6, 3, stage.Gold), stage.Rect(-2.4, -3, 1.7, 6, 0, stage.Void), stage.Rect(0.8, -3, 1.7, 6, 0, stage.Void)}
	for i := 0; i < 4 && len(blooms) > 0; i++ {
		t := 7.2 + float64(i)*0.5
		x0 := []float64{-20, Width + 20}[i%2]
		b := p.Add(bee, stage.Gold, x0, 60).Layer(6).Stay(t)
		for t < 12 {
			q := blooms[p.IntN(len(blooms))]
			x, y := b.Where()
			if q.t > t || math.Abs(q.x-x) > 420 {
				q = bloom{x: math.Max(60, math.Min(Width-60, x+p.Between(-120, 120))), y: p.Between(30, 90)}
			}
			d := 0.35 + math.Hypot(q.x-x, q.y-y)/170
			for k := 1; k <= 6; k++ {
				f := float64(k) / 6
				b.To(t+d*f, x+(q.x-x)*f, y+(q.y-8-y)*easeInOut(f)+4*math.Sin(f*math.Pi*4))
			}
			t += d
			b.Stay(t + 0.35)
			t += 0.35
		}
		glide(b, t, t+1.6, []float64{Width + 20, -20}[i%2], 30, easeIn)
		b.Hide(t+1.7).Jump(t+1.8, x0, 60)
		b.Show(t + 1.9)
	}
	for _, c := range p.Active { // the petals fly home
		h := 22 + 118*math.Sqrt(float64(weekly[c.Col])/float64(most))*0.85
		t := 13.3 + float64(c.Col)*0.012 + p.Between(0, 0.3)
		c.Jump(t, c.X, 194-h).StaySize(t).Size(t, 0.4, 0.4).Show(t).Size(t+0.9, 1, 1)
		c.Turn(t, p.Between(-1, 1)*180).Turn(t+1.1, 0)
		arc(c.Actor, t, t+1.1, c.X, c.Y, 16)
	}
}
