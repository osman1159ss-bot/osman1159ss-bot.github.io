package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var bird = stage.Shape{
	stage.Poly(stage.None, 6.5, 0, -1, -2.2, -5, -8, -3.4, -1.2, -7, 0, -3.4, 1.2, -5, 8, -1, 2.2),
}

func birds(p *Play) {
	flock := p.Active
	if len(flock) > 170 { // enough for a cloud; the others watch
		flock = append([]*Cell{}, flock...)
		p.Shuffle(len(flock), func(i, j int) { flock[i], flock[j] = flock[j], flock[i] })
		flock = flock[:170]
	}
	type body struct {
		x, y, vx, vy, off, seen, ang float64
		home                         bool
		a                            *stage.Actor
	}
	b := make([]body, len(flock))
	for i, c := range flock {
		b[i] = body{x: c.X, y: c.Y, off: 0.9 + float64(c.Col)*0.03 + p.Between(0, 0.8), ang: -90}
		b[i].a = p.Add(bird, c.Home(), c.X, c.Y).Layer(3).Fade(0, 0)
	}
	const dt, homeAt, maxV = 0.04, 15.0, 165.0
	t, left := 0.0, len(flock)
	for ; left > 0 && t < 26; t += dt {
		// the leader is a point that draws a loop over the whole stage
		lx := Width/2 + 330*math.Sin(t*0.62-0.9)
		ly := 100 + 62*math.Sin(t*1.31+0.4)
		for i := range b {
			q := &b[i]
			if t < q.off || q.home {
				continue
			}
			c := flock[i]
			if q.seen == 0 {
				q.seen = t
				c.Hide(t)
				q.a.Show(t).Turn(t, -90)
				q.vx, q.vy = p.Between(-20, 20), -70
			}
			ax, ay := 0.0, 0.0
			var cx, cy, sx, sy, mx, my, n float64
			for j := range b {
				o := &b[j]
				if i == j || t < o.off || o.home {
					continue
				}
				dx, dy := o.x-q.x, o.y-q.y
				d2 := dx*dx + dy*dy
				if d2 > 46*46 {
					continue
				}
				n++
				cx, cy, mx, my = cx+dx, cy+dy, mx+o.vx, my+o.vy
				if d2 < 14*14 {
					sx, sy = sx-dx/(d2+4)*14, sy-dy/(d2+4)*14
				}
			}
			tx, ty, pull := lx, ly, 1.1
			back := t > homeAt+float64(c.Col)*0.05
			if back {
				tx, ty, pull = c.X, c.Y, 4
			} else if n > 0 {
				ax += cx/n*1.1 + (mx/n-q.vx)*1.6 + sx*26
				ay += cy/n*1.1 + (my/n-q.vy)*1.6 + sy*26
			}
			dx, dy := tx-q.x, ty-q.y
			d := math.Hypot(dx, dy) + 1e-6
			if back && d < 9 {
				q.home = true
				left--
				q.a.To(t+dt, c.X, c.Y).Hide(t + dt)
				c.StayFaded(t+dt).Fade(t+dt, 1)
				c.StaySize(t+dt).Size(t+dt, 0.6, 0.6).Size(t+dt+0.16, 1.2, 1.2).Size(t+dt+0.28, 1, 1)
				continue
			}
			want := maxV
			if back {
				want = math.Min(maxV*1.25, d*2.2+40)
			}
			ax += (dx/d*want - q.vx) * pull
			ay += (dy/d*want - q.vy) * pull
			if q.y < 16 {
				ay += (16 - q.y) * 30
			}
			if q.y > 186 {
				ay -= (q.y - 186) * 30
			}
			q.vx, q.vy = q.vx+ax*dt, q.vy+ay*dt
			v := math.Hypot(q.vx, q.vy)
			lim, low := maxV*1.3, 60.0
			if back {
				low = 0
			}
			if v > lim {
				q.vx, q.vy = q.vx/v*lim, q.vy/v*lim
			} else if v < low && v > 0 {
				q.vx, q.vy = q.vx/v*low, q.vy/v*low
			}
			q.x, q.y = q.x+q.vx*dt, q.y+q.vy*dt
			ang := math.Atan2(q.vy, q.vx) * 180 / math.Pi
			for ang-q.ang > 180 {
				ang -= 360
			}
			for ang-q.ang < -180 {
				ang += 360
			}
			q.ang = ang
			if k := int(math.Round(t / dt)); k%5 == i%5 { // a key every 0.2 s is plenty
				q.a.To(t+dt, q.x, q.y).Turn(t+dt, ang)
			}
		}
	}
	for i := range b { // nobody is left behind
		if !b[i].home {
			b[i].a.Hide(t)
			flock[i].StayFaded(t).Fade(t, 1)
		}
	}
}
