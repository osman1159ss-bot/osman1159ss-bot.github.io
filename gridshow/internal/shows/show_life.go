package shows

import (
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func life(p *Play) {
	const gens, step = 52, 0.27
	cols := len(p.Cols)
	type at [2]int
	age := map[at]int{}
	home := map[at]*Cell{}
	for _, c := range p.Cells {
		home[at{c.Col, c.Row}] = c
	}
	for _, c := range p.Active {
		age[at{c.Col, c.Row}] = 1
	}
	actors := map[at]*stage.Actor{}
	shade := func(a int) stage.Color { return []stage.Color{stage.L4, stage.L3, stage.L2, stage.L1}[min(a-1, 3)] }
	t0 := 1.2
	for _, c := range p.Active {
		c.Hide(t0)
		actors[at{c.Col, c.Row}] = p.Add(Square, c.Home(), c.X, c.Y).Fade(0, 0).Show(t0)
	}
	label := func(t float64, g int) {
		a := p.Add(stage.Text("GENERATION "+count(g, "")[:len(count(g, ""))-map[bool]int{true: 1, false: 2}[g == 1]], 1.3, 0.5), stage.Dim, Width/2, 172).Fade(0, 0)
		a.Show(t).Hide(t + step*4)
	}
	for g := 1; g <= gens; g++ {
		t := t0 + float64(g)*step
		if g%4 == 1 {
			label(t, g)
		}
		young := 0
		for _, a := range age {
			if a < 3 {
				young++
			}
		}
		if young < 34 && g%2 == 0 { // it got quiet: something falls from the sky (five squares that go wild)
			x, y := p.IntN(cols), p.IntN(7)
			for _, d := range []at{{1, 0}, {2, 0}, {0, 1}, {1, 1}, {1, 2}} {
				age[at{(x + d[0]) % cols, (y + d[1]) % 7}] = 1
			}
		}
		n := map[at]int{}
		for k := range age {
			for dx := -1; dx <= 1; dx++ {
				for dy := -1; dy <= 1; dy++ {
					if dx != 0 || dy != 0 {
						n[at{(k[0] + dx + cols) % cols, (k[1] + dy + 7) % 7}]++
					}
				}
			}
		}
		next := map[at]int{}
		for k, c := range n {
			if a, alive := age[k]; c == 3 || alive && c == 2 {
				next[k] = a + 1
			}
		}
		// in the order of the days, so that the same seed draws the same picture
		for _, c := range p.Cells {
			k := at{c.Col, c.Row}
			a, now := next[k]
			_, was := age[k]
			q := actors[k]
			switch {
			case now && q == nil:
				q = p.Add(Square, shade(a), c.X, c.Y).Fade(0, 0).Show(t)
				actors[k] = q
			case now:
				if !was {
					q.StayFaded(t).Fade(t, 1)
				}
				if q.Color() != shade(a) {
					q.Paint(t, shade(a))
				}
			case was && q != nil:
				q.StayFaded(t).Fade(t+step*0.8, 0)
			}
		}
		age = next
	}
	end := t0 + gens*step + 0.6
	for _, q := range actors {
		q.StayFaded(end).Fade(end+0.4, 0)
	}
	p.Curtain(end + 0.4)
}
