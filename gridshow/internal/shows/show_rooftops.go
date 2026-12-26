package shows

import (
	"math"
	"sort"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var catColors = map[rune]stage.Color{'#': stage.Ink, 'o': stage.Gold}
var catA = stage.Pixels(2, catColors,
	"#.........#.#",
	"#.........###",
	".#........#o#",
	".##########.#",
	"..#########..",
	"..#########..",
	".##..#..##...",
	"##........#..",
)
var catB = stage.Pixels(2, catColors,
	"..........#.#",
	"##........###",
	"..#.......#o#",
	"..#########.#",
	"..#########..",
	"..#########..",
	"...##...##...",
	"....##.##....",
)

func rooftops(p *Play) {
	p.Away(0.5, 14.5)
	height, t := p.City(0.7)
	top := func(w int) float64 { return rowY(11-height[w]) - Pitch/2 - 8.5 }
	weekly := p.weekly()
	rich := make([]int, 0, len(weekly))
	for w := range weekly {
		if weekly[w] > 0 {
			rich = append(rich, w)
		}
	}
	sort.SliceStable(rich, func(i, j int) bool { return weekly[rich[i]] > weekly[rich[j]] })
	rich = rich[:min(12, len(rich))]
	coins := map[int]*stage.Actor{}
	coin := stage.Shape{stage.Circle(0, 0, 5, stage.Gold), stage.Rect(-1, -2.6, 2, 5.2, 0, stage.White)}
	for i, w := range rich {
		at := t + 0.05*float64(i)
		a := p.Add(coin, stage.Gold, colX(w), top(w)-14).Layer(3).Fade(0, 0).Show(at)
		a.Size(0, 1, 1)
		for k := at; k < 12; k += 0.5 { // it spins
			a.Size(k, 1, 1).Size(k+0.25, 0.15, 1)
		}
		coins[w] = a
	}
	t += 0.7
	start := t
	x0, y0 := -30.0, top(0)
	a, b := p.Add(catA, stage.Ink, x0, y0).Layer(5), p.Add(catB, stage.Ink, x0, y0).Layer(5)
	both := func(t, x, y float64) { a.To(t, x, y); b.To(t, x, y) }
	both(t, x0, y0)
	t += 0.4
	both(t, colX(0), y0)
	const run = 0.17
	for w := 1; w <= len(p.Cols); w++ {
		x, from, to := colX(w), top(w-1), rowY(11)-Pitch/2-8.5
		if w < len(p.Cols) {
			to = top(w)
		}
		if to == from {
			both(t+run, x, to)
			t += run
		} else {
			dur := run + math.Abs(to-from)/900
			peak := math.Min(from, to) - 12
			u, d := math.Sqrt(from-peak), math.Sqrt(to-peak)
			mid := u / (u + d)
			for i := 1; i <= 6; i++ {
				f := float64(i) / 6
				q := (f - mid) * (u + d)
				both(t+dur*f, x-Pitch+Pitch*f, peak+q*q)
			}
			t += dur
		}
		if c := coins[w]; c != nil {
			cx, cy := c.Where()
			c.Size(t, 1, 1)
			c.Stay(t).To(t+0.35, cx, cy-24).StayFaded(t+0.1).Fade(t+0.35, 0)
			delete(coins, w)
		}
	}
	both(t+0.5, Width+40, rowY(11)-Pitch/2-8.5)
	t += 0.5
	for k := start; k < t; k += 0.24 { // the legs
		a.Fade(k, 1).Fade(k+0.12, 1).Fade(k+0.12, 0).Fade(k+0.24, 0)
		b.Fade(k, 0).Fade(k+0.12, 0).Fade(k+0.12, 1).Fade(k+0.24, 1)
	}
	for w := range rich {
		if c := coins[rich[w]]; c != nil {
			c.Hide(t)
		}
	}
	for _, q := range []*stage.Actor{a, b} {
		q.Hide(t).Jump(t+0.1, x0, y0)
	}
	b.Fade(t, 0)
	p.Board.StayFaded(t)
	p.Rise(math.Max(t+0.1, 14.5))
}
