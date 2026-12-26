package shows

import (
	"math"
	"sort"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func sand(p *Play) {
	const step = 0.05
	rows := int(math.Floor((Floor-Top)/Pitch)) + 1 // lines down to the floor
	cols := len(p.Cols) + 4
	full := make([]map[int]*Cell, rows)
	for i := range full {
		full[i] = map[int]*Cell{}
	}
	type grain struct {
		x, y int
		free float64
		path [][3]float64
	}
	g := map[*Cell]*grain{}
	mid := p.Between(0.2, 0.8) * float64(len(p.Cols))
	for _, c := range p.Active {
		full[c.Row][c.Col+2] = c
		g[c] = &grain{x: c.Col + 2, y: c.Row, free: 1 + math.Abs(float64(c.Col)-mid)*0.09 + float64(6-c.Row)*0.05 + p.Between(0, 0.25)}
	}
	list := append([]*Cell{}, p.Active...)
	end := 0.0
	rest := 0
	for t := 0.8; t < 12 && rest < 8; t += step {
		sort.SliceStable(list, func(i, j int) bool { return g[list[i]].y > g[list[j]].y })
		moved := false
		for _, c := range list {
			q := g[c]
			if t < q.free {
				moved = true
				continue
			}
			if q.y == rows-1 {
				continue
			}
			to := q.x
			if full[q.y+1][to] != nil {
				d := 1 - 2*p.IntN(2)
				ok := false
				for _, dx := range [2]int{d, -d} {
					n := q.x + dx
					if n >= 0 && n < cols && full[q.y+1][n] == nil && full[q.y][n] == nil {
						to, ok = n, true
						break
					}
				}
				if !ok {
					continue
				}
			}
			if len(q.path) == 0 || q.path[len(q.path)-1][0] < t-step/2 {
				q.path = append(q.path, [3]float64{t, float64(q.x), float64(q.y)})
			}
			delete(full[q.y], q.x)
			q.x, q.y = to, q.y+1
			full[q.y][q.x] = c
			q.path = append(q.path, [3]float64{t + step, float64(q.x), float64(q.y)})
			moved, end = true, t+step
		}
		if !moved {
			rest++
		}
	}
	ground := p.Add(stage.Shape{stage.Rect(-Width/2+30, 0, Width-60, 2, 1, stage.None)}, stage.Dim, Width/2, Floor+7)
	ground.Size(0, 0, 1).Size(0.4, 0, 1).Size(0.9, 1, 1)
	wait := end + 1.3
	const fast = 2.4 // the way back
	total := wait + end/fast
	for _, c := range p.Active {
		q := g[c]
		for _, k := range q.path {
			c.To(k[0], colX(int(k[1])-2), rowY(int(k[2])))
		}
		for i := len(q.path) - 1; i >= 0; i-- {
			k := q.path[i]
			c.To(wait+(end-k[0])/fast, colX(int(k[1])-2), rowY(int(k[2])))
		}
	}
	ground.StaySize(total-0.6).Size(total, 0, 1)
	// the button
	back := p.Add(stage.Shape{stage.Poly(stage.None, 0, 0, 14, -9, 14, 9), stage.Poly(stage.None, 14, 0, 28, -9, 28, 9)}, stage.Ink, Width-76, 24).Layer(8).Fade(0, 0)
	for t := wait - 0.5; t < total; t += 0.5 {
		back.Show(t).Hide(t + 0.32)
	}
}
