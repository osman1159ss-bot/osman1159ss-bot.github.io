package shows

import (
	"math"
	"sort"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var hull = []string{
	"......#......",
	".....###.....",
	".....###.....",
	"....#####....",
	"....#####....",
	"....#ooo#....",
	"....#ooo#....",
	"....#####....",
	"....#####....",
	"....#####....",
	"....#####....",
	"...#######...",
	"..#########..",
	".##.#####.##.",
	".#...###...#.",
}

func rocket(p *Play) {
	const px, cx, bottom = 8.6, Width / 2, 178.0
	type spot struct {
		x, y   float64
		window bool
	}
	var spots []spot
	for r := len(hull) - 1; r >= 0; r-- {
		for i, ch := range hull[r] {
			if ch != '.' {
				spots = append(spots, spot{cx + (float64(i)-6)*px, bottom - float64(len(hull)-1-r)*px, ch == 'o'})
			}
		}
	}
	p.Away(0.5, 14.2)
	crew := p.Best(len(spots))
	sort.SliceStable(crew, func(i, j int) bool { return crew[i].Y > crew[j].Y })
	lift := 7.4
	fly := func(a *stage.Actor, x, y float64) { // shake, then go
		a.Stay(lift - 0.9)
		for i := 0; i < 9; i++ {
			a.To(lift-0.8+float64(i)*0.1, x+[]float64{-0.9, 0.9}[i%2], y)
		}
		for i := 1; i <= 10; i++ {
			f := float64(i) / 10
			a.To(lift+1.9*f, x, y-330*f*f)
		}
	}
	used := map[*Cell]bool{}
	for i, s := range spots {
		t := 1 + float64(i)/float64(len(spots))*3.4
		if i >= len(crew) || s.window { // not enough days, or glass
			col := stage.Metal
			if s.window {
				col = stage.Blue
			}
			b := p.Add(Square, col, s.x, s.y).Layer(3).Fade(0, 0).Show(t + 0.6)
			k := px / Side
			b.Size(t+0.6, 0, 0).Size(t+0.75, k*1.2, k*1.2).Size(t+0.9, k, k)
			fly(b, s.x, s.y)
			b.Hide(lift + 1.9)
			continue
		}
		c := crew[i]
		used[c] = true
		c.Layer(3)
		c.StaySize(t).Size(t+0.8, px/Side, px/Side)
		arc(c.Actor, t, t+0.8, s.x, s.y, 14)
		fly(c.Actor, s.x, s.y)
		c.Hide(lift + 1.9)
	}
	for _, c := range p.Active { // everybody else makes room, down on the ground
		if used[c] {
			continue
		}
		t := 0.8 + p.Between(0, 1.2)
		side := math.Copysign(1, c.X-cx)
		x := c.X
		if math.Abs(c.X-cx) < 85 {
			x = cx + side*p.Between(85, 130)
		}
		glide(c.Actor, t, t+0.9, x, 193-p.Between(0, 1)*Pitch*0.5, bounceOut)
	}
	// 3, 2, 1
	for i, d := range []string{"3", "2", "1"} {
		t := lift - 2.7 + float64(i)*0.9
		n := p.Add(stage.Text(d, 6, 0.5), stage.Ink, cx+130, 80).Fade(0, 0).Show(t).Fade(t+0.7, 1).Fade(t+0.85, 0)
		n.Size(0, 1, 1)
	}
	for i := 0; i < 3; i++ {
		f := p.Add(stage.Shape{stage.Poly(stage.Red, -13, 0, 13, 0, 0, 46), stage.Poly(stage.Gold, -7, 0, 7, 0, 0, 28)}, stage.Red, cx, bottom+px*0.5).Layer(2).Fade(0, 0)
		for t := lift - 0.8; t < lift+1.9; t += 0.18 {
			f.Show(t + float64(i)*0.06).Hide(t + float64(i)*0.06 + 0.06)
		}
		k := []float64{0.8, 1.15, 0.95}[i]
		f.Size(0, k, 0.5).Size(lift-0.8, k, 0.3).Size(lift, k, 0.7).Size(lift+0.6, k*1.1, 1.8)
		fly(f, cx, bottom+px*0.5)
	}
	for i := 0; i < 30; i++ {
		t := lift - 0.8 + p.Between(0, 1.5)
		side := []float64{-1, 1}[i%2]
		s := p.Add(stage.Shape{stage.Circle(0, 0, 9, stage.None)}, stage.Dim, cx, 190).Layer(1).Fade(0, 0).Fade(t, 0).Fade(t, 0.5).Fade(t+1.8, 0)
		s.Stay(t).To(t+0.7, cx+side*p.Between(30, 110), 191-p.Between(0, 12)).To(t+1.8, cx+side*p.Between(90, 210), 184-p.Between(0, 26))
		s.Size(0, 0.4, 0.4).Size(t, 0.4, 0.4).Size(t+1.8, 2.2, 2.2)
	}
	// up there
	for i := 0; i < 46; i++ {
		t := lift + 1.9 + p.Between(0, 0.8)
		p.Add(stage.Shape{stage.Circle(0, 0, p.Between(0.8, 1.8), stage.None)}, stage.Gold, p.Between(20, Width-20), p.Between(8, 170)).Layer(-3).
			Fade(0, 0).Fade(t, 0).Fade(t+0.4, 0.9).Fade(t+1.6, 0.3).Fade(t+2.8, 0.9).Fade(14.4, 0.6).Fade(15.2, 0)
	}
	for i, c := range p.Active {
		if !used[c] {
			glide(c.Actor, 13+p.Between(0, 1), 14.4+p.Between(0, 0.8), c.X, c.Y, overshoot)
			continue
		}
		t := lift + 3.1 + p.Between(0, 3.6)
		fx, fy := c.X-260, c.Y-260*0.8
		c.Jump(t, fx, fy).StaySize(t).Size(t, 0.7, 0.7).Show(t)
		c.To(t+0.75, c.X, c.Y)
		c.StaySize(t+0.75).Size(t+0.82, 1.5, 1.5).Size(t+1.05, 1, 1)
		if i%2 == 0 {
			l := p.Add(stage.Shape{stage.Poly(stage.None, 0, -2.4, 0, 2.4, -64, 0)}, c.Home(), fx, fy).Layer(1).Fade(0, 0).Fade(t, 0).Fade(t, 0.6)
			l.Turn(0, 38.7)
			l.Stay(t).To(t+0.75, c.X, c.Y).Fade(t+0.75, 0.6).Fade(t+0.95, 0)
		}
	}
}
