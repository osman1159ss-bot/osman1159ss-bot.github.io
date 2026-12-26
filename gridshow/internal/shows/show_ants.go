package shows

import (
	"math"
	"sort"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var antA = ant(1)
var antB = ant(-1)

func ant(s float64) stage.Shape {
	leg := func(x, d, side float64) stage.Part {
		return stage.Poly(stage.None, x-0.5, 0, x+0.5, 0, x+d+0.5, side*5.2, x+d-0.5, side*5.2)
	}
	return stage.Shape{
		stage.Circle(-4.6, 0, 3, stage.None), stage.Circle(0, 0, 1.9, stage.None), stage.Circle(4, 0, 2.3, stage.None),
		leg(-1, -2+s, 1), leg(0, 0-s, 1), leg(1, 2+s, 1), leg(-1, -2-s, -1), leg(0, 0+s, -1), leg(1, 2-s, -1),
	}
}

func ants(p *Play) {
	const nx, ny, speed = Width / 2, 190.0, 260.0
	mound := p.Add(stage.Shape{stage.Poly(stage.None, -44, 8, -26, -7, -9, -13, 9, -13, 26, -7, 44, 8), stage.Rect(-7, -13.5, 14, 4, 2, stage.Void)}, stage.Dim, nx, ny).Layer(6)
	mound.Size(0, 1, 0).Size(0.4, 1, 0).Size(1, 1, 1)
	todo := append([]*Cell{}, p.Active...)
	sort.SliceStable(todo, func(i, j int) bool {
		return math.Hypot(todo[i].X-nx, todo[i].Y-ny) < math.Hypot(todo[j].X-nx, todo[j].Y-ny)
	})
	n := max(10, min(44, len(todo)/5))
	free := make([]float64, n)
	type walker struct{ a, b *stage.Actor }
	w := make([]walker, n)
	for i := range w {
		free[i] = 1 + float64(i)*0.06
		w[i] = walker{p.Add(antA, stage.Ink, nx, ny-10).Layer(4).Fade(0, 0), p.Add(antB, stage.Ink, nx, ny-10).Layer(4).Fade(0, 0)}
		w[i].a.Show(free[i])
	}
	end := 0.0
	for _, c := range todo {
		i := 0
		for k := range free {
			if free[k] < free[i] {
				i = k
			}
		}
		t := free[i]
		gx, gy := c.X, c.Y+Side/2+3
		dist := math.Hypot(gx-nx, gy-ny+10)
		dur := dist/speed + 0.1
		bend := p.Between(-26, 26)
		walk := func(t0 float64, back bool, carry bool) {
			const n = 7
			ang := 0.0
			for k := 0; k <= n; k++ {
				f := float64(k) / n
				g := f
				if back {
					g = 1 - f
				}
				off := math.Sin(g*math.Pi) * bend
				ux, uy := (gx-nx)/dist, (gy-ny+10)/dist
				x, y := nx+(gx-nx)*g-uy*off+2*math.Sin(g*18), ny-10+(gy-ny+10)*g+ux*off
				dir := math.Atan2(uy, ux) + math.Cos(g*math.Pi)*bend*math.Pi/dist
				if back {
					dir += math.Pi
				}
				d := dir * 180 / math.Pi
				if k > 0 {
					for d-ang > 180 {
						d -= 360
					}
					for d-ang < -180 {
						d += 360
					}
				}
				ang = d
				at := t0 + dur*f
				for _, q := range []*stage.Actor{w[i].a, w[i].b} {
					q.To(at, x, y)
					if k == 0 {
						q.StayTurned(at)
					}
					q.Turn(at, d)
				}
				if carry {
					c.To(at, x+math.Cos(dir)*9, y+math.Sin(dir)*9)
				}
			}
		}
		walk(t, false, false)
		c.Layer(5)
		c.Stay(t+dur).StaySize(t+dur).Size(t+dur+0.12, 0.72, 0.72)
		walk(t+dur+0.12, true, true)
		free[i] = t + 2*dur + 0.2
		c.StaySize(free[i]-0.1).Size(free[i], 0.2, 0.2).Hide(free[i])
		end = math.Max(end, free[i])
	}
	for i := range w {
		for t := 1 + float64(i)*0.06; t < free[i]; t += 0.3 { // six legs
			w[i].a.Show(t).Hide(t + 0.15)
			w[i].b.Show(t + 0.15).Hide(t + 0.3)
		}
		w[i].a.Hide(free[i] + 0.3)
		w[i].b.Hide(free[i] + 0.3)
	}
	// too full
	t := end + 0.5
	for i := 0; i < 8; i++ {
		s := 1 + 0.05*float64(i)*float64(1-2*(i%2))
		mound.StaySize(t).Size(t+0.09, 1/s, s)
		t += 0.09
	}
	last := 0.0
	for _, c := range p.Active {
		at := t + p.Between(0, 1.3)
		fly := 0.8 + math.Abs(c.X-nx)/700
		c.Jump(at, nx, ny-12).Show(at).StaySize(at).Size(at, 0.4, 0.4).Size(at+0.4, 1, 1)
		c.Turn(at, 0).Turn(at, p.Between(-1, 1)*360).Turn(at+fly, 0)
		arc(c.Actor, at, at+fly, c.X, c.Y, p.Between(6, 34))
		last = math.Max(last, at+fly)
	}
	mound.StaySize(last-0.4).Size(last+0.2, 1, 0)
}
