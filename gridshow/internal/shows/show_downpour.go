package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func downpour(p *Play) {
	const glyphs = "0123456789<>+*#=/&%?"
	const back = 13.0
	p.Board.Fade(0.8, 1).Fade(1.8, 0.35).Fade(back+0.8, 0.35).Fade(back+1.8, 1)
	letters := make([]stage.Shape, len(glyphs))
	for i, g := range glyphs {
		letters[i] = stage.Shape{}
		for _, q := range stage.Text(string(g), 1.5, 0.5) {
			letters[i] = append(letters[i], q)
		}
	}
	for w, col := range p.Cols {
		x := colX(w)
		busy := 0
		for _, c := range col {
			if c.Day.Level > 0 {
				busy++
			}
		}
		// the days melt into letters
		melt := 0.9 + p.Between(0, 1.4)
		for _, c := range col {
			if c.Day.Level == 0 {
				continue
			}
			at := melt + float64(c.Row)*0.07
			c.StaySize(at).Size(at+0.12, 1.2, 0.1).Hide(at + 0.12)
		}
		// a busy week rains more
		drops := 1 + busy/3
		for d := 0; d < drops; d++ {
			n := 5 + p.IntN(5)
			t := melt + 0.2 + p.Between(0, 1.2) + float64(d)*p.Between(1, 1.7)
			speed := p.Between(85, 150)
			const gap = 13.0
			const from, to = -14.0, 193.0
			travel := (to - from) / speed
			tail := float64(n)*gap/speed + 0.3
			repeat := int(math.Max(1, math.Floor((back-t)/(travel+tail))))
			for i := 0; i < n; i++ {
				c := stage.Level(max(1, 4-i*4/n))
				if i == 0 {
					c = stage.Ink
				}
				a := p.Add(letters[p.IntN(len(letters))], c, x, from).Layer(1)
				for r := 0; r < repeat; r++ {
					s := t + float64(r)*(travel+tail) + float64(i)*gap/speed
					a.Stay(s).To(s+travel, x, to).To(s+travel, x, from)
				}
				a.Fade(0, math.Max(0.25, 1-float64(i)/float64(n)*0.8))
			}
		}
		for _, c := range col {
			if c.Day.Level == 0 {
				continue
			}
			at := back + float64(c.Row)*0.09 + p.Between(0, 1)
			c.StaySize(at).Size(at, 0.2, 1.8).Show(at).Size(at+0.2, 1.2, 0.9).Size(at+0.35, 1, 1)
			c.Paint(at, stage.Ink).Paint(at+0.16, c.Home())
		}
	}
}
