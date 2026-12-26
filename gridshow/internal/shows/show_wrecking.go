package shows

import (
	"math"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func wrecking(p *Play) {
	const (
		dt     = 1.0 / 60
		ground = Floor + 5
		length = 172.0 // of the chain
		ballR  = 17.0
	)
	p.Away(0.5, 15.6)
	_, quiet := p.City(0.7)
	// the crane drives along the top and its ball swings under it
	begin := quiet + 0.3
	heap := map[int]int{} // how many lie on top of each other, by place
	place := func(x float64) int { return int(math.Round((x - Left) / Pitch)) }
	cart := func(t float64) float64 { return -150 + (t-begin)*108 }
	th, om := 0.9, 0.0 // angle from straight down, and its speed
	type body struct {
		c              *Cell
		x, y, vx, vy   float64
		a, va          float64
		loose, resting bool
		wall           bool
	}
	var bs []*body
	cols := map[int][]*body{}
	for _, c := range p.Active {
		x, y := c.Where()
		b := &body{c: c, x: x, y: y}
		bs = append(bs, b)
		cols[c.Col] = append(cols[c.Col], b)
	}
	rail := p.Add(stage.Shape{stage.Rect(-13, -6, 26, 9, 2, stage.Metal), stage.Circle(-7, 4, 3, stage.Dark), stage.Circle(7, 4, 3, stage.Dark)}, stage.Metal, -150, 8).Layer(7)
	chain := p.Add(stage.Shape{stage.Rect(-1, 0, 2, length-ballR, 0, stage.None)}, stage.Dim, -150, 10).Layer(5)
	ball := p.Add(stage.Shape{stage.Circle(0, 0, ballR, stage.Dark), stage.Circle(-5, -6, 4, stage.Metal)}, stage.Dark, -150, 180).Layer(6)
	bar := p.Add(stage.Shape{stage.Rect(-Width/2, 0, Width, 1.6, 0, stage.None)}, stage.Dim, Width/2, 15).Layer(-1)
	bar.Size(0, 0, 1).Size(0.8, 0, 1).Size(1.8, 1, 1)
	t := begin
	step := 0
	for ; t < begin+10.2; t += dt {
		step++
		// a pendulum that is kept swinging by its driver
		om += (-420/length*math.Sin(th)*2.6 - 0.25*om) * dt
		if math.Abs(om) < 1.9 && math.Abs(th) < 0.2 {
			om += math.Copysign(1.6*dt, om)
		}
		th += om * dt
		cx := cart(t)
		bx, by := cx+math.Sin(th)*length, 10+math.Cos(th)*length
		bvx, bvy := 108+math.Cos(th)*om*length, -math.Sin(th)*om*length
		if step%5 == 1 {
			rail.To(t, cx, 8)
			chain.To(t, cx, 10).Turn(t, -th*180/math.Pi)
			ball.To(t, bx, by)
		}
		for _, b := range bs {
			if dx, dy := b.x-bx, b.y-by; dx*dx+dy*dy < (ballR+6)*(ballR+6) && bvx*dx+bvy*dy > 0 {
				d := math.Hypot(dx, dy) + 1e-6
				v := (bvx*dx + bvy*dy) / d
				if !b.loose {
					b.c.Stay(t).StayTurned(t)
				}
				if b.resting { // what lies on it comes down
					heap[place(b.x)] = 0
					for _, o := range bs {
						if o != b && o.resting && place(o.x) == place(b.x) {
							o.resting, o.vy = false, 0
							o.c.Stay(t).StayTurned(t)
						}
					}
					b.c.Stay(t).StayTurned(t)
				}
				b.loose, b.resting = true, false
				b.vx = dx/d*v*1.25 + bvx*0.3 + p.Between(-40, 40)
				b.vy = dy/d*v*0.9 - p.Between(60, 190)
				b.va = p.Between(-500, 500)
			}
		}
		for _, col := range cols { // what stood on it comes down too
			hole := false
			for i := len(col) - 1; i >= 0; i-- {
				b := col[i]
				if hole && !b.loose {
					b.c.Stay(t).StayTurned(t)
					b.loose, b.vx, b.vy, b.va = true, 12, 0, 40
				}
				hole = hole || b.loose
			}
		}
		for i, b := range bs {
			if !b.loose || b.resting {
				continue
			}
			b.vy += 620 * dt
			b.x += b.vx * dt
			b.y += b.vy * dt
			b.a += b.va * dt
			hit := false
			if low := ground - Side/2 - Side*float64(min(4, heap[place(b.x)])); b.y > low && b.vy > 0 {
				b.y, hit = low, true
				if b.vy < 70 {
					b.vx, b.vy, b.resting = 0, 0, true
					heap[place(b.x)]++
					b.x = colX(place(b.x)) + p.Between(-2, 2)
					b.a = math.Round(b.a/90) * 90
				} else {
					b.vy *= -0.36
					b.vx *= 0.6
					b.va *= 0.5
				}
			}
			if b.x < 12 && b.vx < 0 || b.x > Width-12 && b.vx > 0 {
				b.vx, hit = -b.vx*0.5, true
			}
			if hit || step%7 == i%7 {
				b.c.To(t, b.x, b.y).Turn(t, b.a)
			}
		}
	}
	for _, a := range []*stage.Actor{rail, chain, ball} {
		a.Stay(t)
		a.Hide(t)
	}
	bar.StaySize(t-0.6).Size(t, 0, 1)
	for _, b := range bs { // rebuilt, better than before
		c := b.c
		at := t + 0.4 + float64(c.Col)*0.02 + float64(6-c.Row)*0.08
		c.StayTurned(at).Turn(at+0.7, math.Round(b.a/360)*360).Turn(at+0.7, 0)
		glide(c.Actor, at, at+0.7, c.X, c.Y, overshoot)
	}
}
