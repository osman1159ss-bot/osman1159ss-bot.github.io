package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func blocks(p *Play) {
	at := map[[2]int]*Cell{}
	for _, c := range p.Cells {
		at[[2]int{c.Col, c.Row}] = c
	}
	type piece struct {
		cells []*Cell
		below map[int]bool
	}
	var pieces []piece
	var order []int
	for try := 0; try < 400; try++ { // until no two pieces lock into each other
		pieces, order = nil, nil
		owner := map[*Cell]int{}
		for row := 6; row >= 0; row-- {
			for col := 0; col < len(p.Cols); col++ {
				c := at[[2]int{col, row}]
				if c == nil {
					continue
				}
				if _, used := owner[c]; used {
					continue
				}
				id := len(pieces)
				cells := []*Cell{c}
				owner[c] = id
				for len(cells) < 4 {
					var free []*Cell
					for _, q := range cells {
						for _, d := range [4][2]int{{0, -1}, {1, 0}, {-1, 0}, {0, 1}} {
							if n := at[[2]int{q.Col + d[0], q.Row + d[1]}]; n != nil {
								if _, used := owner[n]; !used {
									free = append(free, n)
								}
							}
						}
					}
					if len(free) == 0 {
						break
					}
					n := free[p.IntN(len(free))]
					owner[n] = id
					cells = append(cells, n)
				}
				pieces = append(pieces, piece{cells: cells, below: map[int]bool{}})
			}
		}
		for i := range pieces {
			for _, c := range pieces[i].cells {
				if n := at[[2]int{c.Col, c.Row + 1}]; n != nil && owner[n] != i {
					pieces[i].below[owner[n]] = true
				}
			}
		}
		// a piece can fall when everything below it is there
		done := map[int]bool{}
		for {
			var ready []int
			for i := range pieces {
				ok := !done[i]
				for b := range pieces[i].below {
					ok = ok && done[b]
				}
				if ok {
					ready = append(ready, i)
				}
			}
			if len(ready) == 0 {
				break
			}
			i := ready[p.IntN(len(ready))]
			done[i] = true
			order = append(order, i)
		}
		if len(order) == len(pieces) {
			break
		}
	}
	if len(order) != len(pieces) {
		return
	}
	// the days are played by the pieces they belong to
	for _, c := range p.Active {
		c.Fade(0, 0)
	}
	p.Board.Fade(0.5, 1).Fade(1.5, 0.3)
	land := make([]float64, len(pieces))
	t := 2.2
	const step = 0.045
	for _, i := range order {
		pc := pieces[i]
		x, y, active := 0.0, 0.0, false
		for _, c := range pc.cells {
			x, y = x+c.X/float64(len(pc.cells)), y+c.Y/float64(len(pc.cells))
			active = active || c.Day.Level > 0
		}
		x, y = colX(int(math.Round((x-Left)/Pitch))), rowY(int(math.Round((y-Top)/Pitch)))
		var sh stage.Shape
		for _, c := range pc.cells {
			sh = append(sh, stage.Rect(c.X-x-Side/2, c.Y-y-Side/2, Side, Side, 2, c.Home()))
		}
		a := p.Add(sh, stage.L0, x, y)
		// the old graph goes, line after line
		a.Fade(0, 1)
		gone := 0.5 + float64(6-pc.cells[0].Row)*0.13 + float64(pc.cells[0].Col)*0.006
		a.Fade(gone, 1).Fade(gone, 0.2).Fade(gone+0.08, 1).Fade(gone+0.16, 0)
		start := t
		for b := range pc.below {
			start = math.Max(start, land[b]-0.3)
		}
		steps := int(math.Ceil((y + 40) / Pitch))
		shift := float64(p.IntN(5)-2) * Pitch
		a.Jump(start-0.01, x+shift, y-float64(steps)*Pitch).StayFaded(start).Fade(start, 1)
		a.Stay(start)
		slide := start + step*float64(steps)*0.35
		a.To(slide, x+shift, y-float64(steps)*Pitch*0.65)
		a.To(slide+0.07, x, y-float64(steps)*Pitch*0.65+Pitch)
		end := slide + 0.07 + step*float64(steps)*0.4
		a.To(end, x, y)
		a.Size(end, 1, 1).Size(end+0.05, 1.06, 0.92).Size(end+0.14, 1, 1)
		land[i] = end
		t += 17.0 / float64(len(pieces))
	}
	end := 0.0
	for _, l := range land {
		end = math.Max(end, l)
	}
	p.Board.StayFaded(end).Fade(end+0.4, 1)
	// everything fits: one flash from left to right
	for i := range p.Cols {
		s := p.Add(stage.Shape{stage.Rect(-Pitch/2, -Pitch/2, Pitch, 7*Pitch, 0, stage.None)}, stage.White, colX(i), Top).Layer(6).Fade(0, 0)
		at := end + 0.35 + float64(i)*0.014
		s.StayFaded(at).Fade(at+0.05, 0.6).Fade(at+0.3, 0)
	}
}
