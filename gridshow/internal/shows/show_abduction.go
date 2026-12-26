package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var saucer = stage.Pixels(3, map[rune]stage.Color{'m': stage.Metal, 'd': stage.Dark, 'b': stage.Blue, 'r': stage.Red, 'g': stage.Gold},
	"......bbbbbb......",
	".....bbbbbbbb.....",
	"....bbbbbbbbbb....",
	".mmmmmmmmmmmmmmmm.",
	"mmrmmmgmmmrmmmgmmm",
	".dddddddddddddddd.",
	"....dddddddddd....",
)

func abduction(p *Play) {
	const hover, half = 18.0, 2 // the beam is 5 weeks wide
	weeks := len(p.Cols)
	var stops []int
	for c := half; c-half < weeks; c += 2*half + 1 {
		stops = append(stops, min(c, weeks-1))
	}
	p.Shuffle(len(stops), func(i, j int) { stops[i], stops[j] = stops[j], stops[i] })
	const ships = 3
	beam := stage.Shape{stage.Poly(stage.None, -15, 0, 15, 0, 38, 150, -38, 150)}
	end := 0.0
	for s := 0; s < ships; s++ {
		x := -60.0
		if s%2 == 1 {
			x = Width + 60
		}
		x0 := x
		ship := p.Add(saucer, stage.Metal, x, hover).Layer(6)
		light := p.Add(beam, stage.Gold, x, hover+8).Layer(4).Fade(0, 0)
		t := 0.7 + float64(s)*0.6
		for i := s; i < len(stops); i += ships {
			cx := colX(stops[i])
			go1 := math.Abs(cx-x)/420 + 0.45
			ship.Stay(t)
			for k := 1; k <= 8; k++ {
				f := float64(k) / 8
				ship.To(t+go1*f, x+(cx-x)*easeInOut(f), hover+5*math.Sin(f*math.Pi))
				ship.Turn(t+go1*f, math.Copysign(9, cx-x)*math.Sin(f*math.Pi))
			}
			t += go1
			x = cx
			light.Jump(t, cx, hover+8).StayFaded(t).Fade(t+0.15, 0.32)
			last := t
			for _, c := range p.Active {
				if d := c.Col - stops[i]; d < -half || d > half {
					continue
				}
				at := t + 0.15 + float64(c.Row)*0.09 + p.Between(0, 0.25)
				up := 0.45 + float64(c.Row)*0.05
				c.Layer(5)
				glide(c.Actor, at, at+up, cx, hover+6, easeIn)
				c.Turn(at, 0).Turn(at+up, p.Between(-200, 200))
				c.StaySize(at).Size(at+up, 0.25, 0.25)
				c.Hide(at + up)
				last = math.Max(last, at+up)
			}
			t = math.Max(last, t+0.5) + 0.1
			light.StayFaded(t-0.1).Fade(t, 0)
		}
		ship.Stay(t + 0.2)
		glide(ship, t+0.2, t+1.3, Width/2+float64(s-1)*90, -40, easeIn)
		end = math.Max(end, t+1.3)
		ship.Jump(end+9, x0, hover)
	}
	// they thought about it
	t := end + 0.5
	text := p.Add(stage.Text("SORRY!", 2.4, 0.5), stage.Ink, Width/2, 84).Fade(0, 0)
	text.Show(t+0.7).Fade(t+1.9, 1).Fade(t+2.1, 0)
	big := p.Add(saucer, stage.Metal, Width/2, -70).Layer(6)
	big.Size(0, 2.6, 2.6)
	glide(big, t, t+0.8, Width/2, 24, easeOut)
	big.Stay(t + 0.9)
	last := 0.0
	for _, c := range p.Active {
		at := t + 1.3 + p.Between(0, 1.2)
		c.Jump(at, Width/2+p.Between(-30, 30), 40).Show(at)
		c.StaySize(at).Size(at, 0.4, 0.4).Size(at+0.5, 1, 1)
		fly := 0.7 + math.Abs(c.X-Width/2)/900
		c.StayTurned(at).Turn(at, p.Between(-1, 1)*300).Turn(at+fly, 0)
		arc(c.Actor, at, at+fly, c.X, c.Y, 8)
		last = math.Max(last, at+fly)
	}
	big.Stay(last - 0.6)
	glide(big, last-0.6, last+0.4, Width/2, -70, easeIn)
}
