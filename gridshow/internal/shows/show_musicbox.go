package shows

import (
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var note = stage.Shape{stage.Circle(-2.6, 5, 3, stage.None), stage.Rect(-0.6, -8, 1.6, 13, 0, stage.None), stage.Poly(stage.None, 0.4, -8, 6.5, -5, 6.5, -1.5, 0.4, -4.5)}

func musicbox(p *Play) {
	const x0, x1 = Left - 20, Left + 52*Pitch + 20
	bar := p.Add(stage.Shape{stage.Rect(-1.2, -62, 2.4, 124, 1.2, stage.None), stage.Circle(0, -64, 4.5, stage.None)}, stage.Red, x0, 97).Layer(5).Fade(0, 0)
	type sweep struct{ t0, t1, from, to float64 }
	sweeps := []sweep{{0.8, 8.2, x0, x1}, {8.8, 12.4, x1, x0}, {12.8, 15.2, x0, x1}}
	for _, s := range sweeps {
		bar.Jump(s.t0, s.from, 97).StayFaded(s.t0).Fade(s.t0+0.2, 1).To(s.t1, s.to, 97).Fade(s.t1, 1).Fade(s.t1+0.2, 0)
	}
	bar.Jump(16, x0, 97)
	for i, s := range sweeps {
		cols := append([][]*Cell{}, p.Cols...)
		if s.from > s.to {
			for a, b := 0, len(cols)-1; a < b; a, b = a+1, b-1 {
				cols[a], cols[b] = cols[b], cols[a]
			}
		}
		for _, col := range cols {
			for _, c := range col {
				if c.Day.Level == 0 {
					continue
				}
				t := s.t0 + (c.X-s.from)/(s.to-s.from)*(s.t1-s.t0)
				l := float64(c.Day.Level)
				switch i {
				case 0: // it jumps, the louder the higher
					jump, d := 6+7*l, 0.3+0.06*l
					c.Stay(t).To(t+d*0.25, c.X, c.Y-jump*0.75).To(t+d*0.5, c.X, c.Y-jump).To(t+d*0.75, c.X, c.Y-jump*0.75).To(t+d, c.X, c.Y)
					c.StaySize(t+d).Size(t+d+0.06, 1.2, 0.75).Size(t+d+0.18, 1, 1)
				case 1: // it turns
					c.StayTurned(t).Turn(t+0.5, -90*l)
					c.Turn(12.7, -90*l).Turn(12.7, 0)
				case 2: // it swells
					c.StaySize(t).Size(t+0.12, 1.1+0.12*l, 1.1+0.12*l).Size(t+0.5, 1, 1)
				}
				if c.Day.Level == 4 && i != 1 && p.IntN(3) > 0 {
					hue := []stage.Color{stage.Red, stage.Gold, stage.Blue}[p.IntN(3)]
					n := p.Add(note, hue, c.X, c.Y-10).Layer(4).Fade(0, 0).Fade(t, 0).Fade(t, 1).Stay(t)
					dx := p.Between(-12, 12)
					n.To(t+0.5, c.X+dx, c.Y-34).To(t+1, c.X-dx*0.3, c.Y-56).To(t+1.5, c.X+dx, c.Y-78)
					n.Fade(t+0.9, 1).Fade(t+1.5, 0)
				}
			}
		}
	}
}
