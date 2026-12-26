package shows

import (
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var engine = stage.Pixels(2.6, map[rune]stage.Color{'r': stage.Red, 'd': stage.Dark, 'm': stage.Metal, 'g': stage.Gold, 'b': stage.Blue},
	"..rrrrrrr.......dd..",
	"..rbbrbbr..mm...dd..",
	"..rbbrbbr..mm...dd..",
	"..rrrrrrrrrrrrrrrrr.",
	"..rrrrrrrrrrrrrrrrrg",
	"..rrrrrrrrrrrrrrrrr.",
	"ddddddddddddddddddd.",
	".mm..mm..mm...mm.mmr",
	".mm..mm..mm...mm.mm.",
)

func train(p *Play) {
	const load = 0.3 // size of a day on a wagon
	const railY = 193.0
	const bedY = railY - 6
	weeks := len(p.Cols)
	p.Add(stage.Shape{stage.Rect(-Width/2, 0, Width, 1.5, 0, stage.None)}, stage.Dim, Width/2, railY+3).Fade(0, 0.5)
	wagon := stage.Shape{
		stage.Rect(-6.4, -1.5, 12.8, 3, 0.5, stage.Metal), stage.Rect(-6.4, -5, 1.2, 4, 0, stage.Metal), stage.Rect(5.2, -5, 1.2, 4, 0, stage.Metal),
		stage.Circle(-3.4, 2, 1.8, stage.Dark), stage.Circle(3.4, 2, 1.8, stage.Dark), stage.Rect(-7.6, 0, 15.2, 1, 0, stage.Dark),
	}
	length := float64(weeks) * Pitch
	// where the train is: offset 0 is exactly below the graph
	type leg struct{ t0, t1, from, to float64 }
	drive := func(a *stage.Actor, x, y float64, l leg) {
		for i := 0; i <= 14; i++ {
			f := float64(i) / 14
			e := 0.0
			if l.to == 0 { // braking
				e = easeOut(f)
			} else {
				e = easeIn(f)
			}
			a.To(l.t0+(l.t1-l.t0)*f, x+l.from+(l.to-l.from)*e, y)
		}
	}
	away := length + 130
	in := leg{0.6, 4.2, -away, 0}
	drop := 4.4
	leave := drop + float64(weeks)*0.035 + 1.6
	out := leg{leave, leave + 3.4, 0, away}
	again := out.t1 + 0.5
	in2 := leg{again, again + 3.4, -away, 0}
	lift := in2.t1 + 0.2
	leave2 := lift + float64(weeks)*0.03 + 1.3
	out2 := leg{leave2, leave2 + 3, 0, away}
	parts := func(shape stage.Shape, x, y float64) *stage.Actor {
		a := p.Add(shape, stage.Metal, x-away, y).Layer(2)
		for i, l := range []leg{in, out, in2, out2} {
			if i > 0 {
				a.Stay(l.t0)
				if l.from != 0 {
					a.Jump(l.t0, x+l.from, y)
				}
			}
			drive(a, x, y, l)
		}
		a.Jump(out2.t1+0.1, x-away, y)
		return a
	}
	for i := 0; i < weeks; i++ {
		parts(wagon, colX(i), railY-1)
	}
	parts(engine, colX(weeks-1)+38, railY-9)
	for i := 0; i < 26; i++ { // smoke, from the chimney of a moving engine
		l := []leg{in, out, in2, out2}[i%4]
		f := (float64(i/4) + 0.5) / 7
		e := easeIn(f)
		if l.to == 0 {
			e = easeOut(f)
		}
		x, t := colX(weeks-1)+54+l.from+(l.to-l.from)*e, l.t0+(l.t1-l.t0)*f
		if x > Width+20 || x < -20 {
			continue
		}
		s := p.Add(stage.Shape{stage.Circle(0, 0, 5, stage.None)}, stage.Dim, x, railY-24).Layer(1)
		s.Fade(0, 0).Fade(t, 0).Fade(t, 0.55).Fade(t+1.6, 0).Size(0, 0.5, 0.5).Size(t, 0.5, 0.5).Size(t+1.6, 2.4, 2.4).Stay(t).To(t+1.6, x-14, railY-62)
	}
	for w, col := range p.Cols {
		n := 0
		for i := len(col) - 1; i >= 0; i-- { // the lowest one falls first
			c := col[i]
			if c.Day.Level == 0 {
				continue
			}
			c.Layer(3)
			t := drop + float64(w)*0.035 + float64(n)*0.07 + p.Between(0, 0.05)
			y := bedY - 1.4 - float64(n)*Side*load*1.08
			c.StaySize(t).Size(t+0.35, load*1.6, load)
			glide(c.Actor, t, t+0.45, c.X, y, bounceOut)
			drive(c.Stay(out.t0), c.X, y, out)
			c.Jump(in2.t0, c.X+in2.from, y)
			drive(c.Actor, c.X, y, in2)
			t = lift + float64(w)*0.03 + float64(len(col)-n)*0.05
			c.StaySize(t).Size(t+0.4, 1, 1)
			glide(c.Actor, t, t+0.55, c.X, c.Y, overshoot)
			n++
		}
	}
}
