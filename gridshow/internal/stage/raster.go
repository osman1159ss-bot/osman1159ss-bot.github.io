package stage

import (
	"image"
	"image/color"
	"math"

	"golang.org/x/image/vector"
)

type matrix struct{ a, b, c, d, e, f float64 }

func (m matrix) at(x, y float64) (float32, float32) {
	return float32(m.a*x + m.c*y + m.e), float32(m.b*x + m.d*y + m.f)
}

// Frame draws the moment t, scaled by zoom, on the background of the theme.
func (s *Stage) Frame(t, zoom float64, th Theme) *image.RGBA {
	im := image.NewRGBA(image.Rect(0, 0, int(math.Ceil(s.W*zoom)), int(math.Ceil(s.H*zoom))))
	back := color.RGBA{th.Back[0], th.Back[1], th.Back[2], 255}
	for i := 0; i < len(im.Pix); i += 4 {
		im.Pix[i], im.Pix[i+1], im.Pix[i+2], im.Pix[i+3] = back.R, back.G, back.B, 255
	}
	z := &vector.Rasterizer{}
	mask := image.NewAlpha(image.Rect(0, 0, 1, 1))
	for _, a := range s.sorted() {
		op, _ := at(a.fade, t, 1, 0)
		if op <= 0.004 {
			continue
		}
		x, y := at(a.pos, t, 0, 0)
		deg, _ := at(a.rot, t, 0, 0)
		sx, sy := at(a.size, t, 1, 1)
		sin, cos := math.Sincos(deg * math.Pi / 180)
		m := matrix{cos * sx * zoom, sin * sx * zoom, -sin * sy * zoom, cos * sy * zoom, x * zoom, y * zoom}
		c := a.colorAt(t)
		for i := 0; i < len(a.shape); {
			n := i + 1
			for n < len(a.shape) && a.shape[n].joins(a.shape[i]) {
				n++
			}
			pc := a.shape[i].fill
			if pc == None {
				pc = c
			}
			a.shape[i:n].draw(im, z, &mask, m, th.Of[pc], op)
			i = n
		}
	}
	return im
}

func (p Part) bounds() (x0, y0, x1, y1 float64) {
	switch p.kind {
	case rect:
		return p.v[0], p.v[1], p.v[0] + p.v[2], p.v[1] + p.v[3]
	case circle:
		return p.v[0] - p.v[2], p.v[1] - p.v[2], p.v[0] + p.v[2], p.v[1] + p.v[2]
	}
	x0, y0, x1, y1 = math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for i := 0; i+1 < len(p.pts); i += 2 {
		x0, x1 = math.Min(x0, p.pts[i]), math.Max(x1, p.pts[i])
		y0, y1 = math.Min(y0, p.pts[i+1]), math.Max(y1, p.pts[i+1])
	}
	return
}

func (s Shape) draw(im *image.RGBA, z *vector.Rasterizer, mask **image.Alpha, m matrix, c RGB, op float64) {
	x0, y0, x1, y1 := s[0].bounds()
	for _, p := range s[1:] {
		a, b, c, d := p.bounds()
		x0, y0, x1, y1 = math.Min(x0, a), math.Min(y0, b), math.Max(x1, c), math.Max(y1, d)
	}
	minX, minY, maxX, maxY := math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for _, q := range [4][2]float64{{x0, y0}, {x1, y0}, {x0, y1}, {x1, y1}} {
		x, y := m.at(q[0], q[1])
		minX, maxX = math.Min(minX, float64(x)), math.Max(maxX, float64(x))
		minY, maxY = math.Min(minY, float64(y)), math.Max(maxY, float64(y))
	}
	box := image.Rect(int(math.Floor(minX)), int(math.Floor(minY)), int(math.Ceil(maxX))+1, int(math.Ceil(maxY))+1).Intersect(im.Bounds())
	if box.Empty() {
		return
	}
	w, h := box.Dx(), box.Dy()
	z.Reset(w, h)
	m.e -= float64(box.Min.X)
	m.f -= float64(box.Min.Y)
	move := func(x, y float64) { z.MoveTo(m.at(x, y)) }
	line := func(x, y float64) { z.LineTo(m.at(x, y)) }
	cube := func(a, b, c, d, e, f float64) {
		x1, y1 := m.at(a, b)
		x2, y2 := m.at(c, d)
		x3, y3 := m.at(e, f)
		z.CubeTo(x1, y1, x2, y2, x3, y3)
	}
	const k = 0.5523
	for _, p := range s {
		switch p.kind {
		case rect:
			x, y, w, h := p.v[0], p.v[1], p.v[2], p.v[3]
			r := math.Min(p.v[4], math.Min(w, h)/2)
			q := r * (1 - k)
			move(x+r, y)
			line(x+w-r, y)
			cube(x+w-q, y, x+w, y+q, x+w, y+r)
			line(x+w, y+h-r)
			cube(x+w, y+h-q, x+w-q, y+h, x+w-r, y+h)
			line(x+r, y+h)
			cube(x+q, y+h, x, y+h-q, x, y+h-r)
			line(x, y+r)
			cube(x, y+q, x+q, y, x+r, y)
		case circle:
			x, y, r := p.v[0], p.v[1], p.v[2]
			move(x+r, y)
			cube(x+r, y+k*r, x+k*r, y+r, x, y+r)
			cube(x-k*r, y+r, x-r, y+k*r, x-r, y)
			cube(x-r, y-k*r, x-k*r, y-r, x, y-r)
			cube(x+k*r, y-r, x+r, y-k*r, x+r, y)
		case poly:
			for i := 0; i+1 < len(p.pts); i += 2 {
				if i == 0 {
					move(p.pts[0], p.pts[1])
				} else {
					line(p.pts[i], p.pts[i+1])
				}
			}
		}
		z.ClosePath()
	}
	if (*mask).Rect.Dx() < w || (*mask).Rect.Dy() < h {
		*mask = image.NewAlpha(image.Rect(0, 0, max(w, (*mask).Rect.Dx()), max(h, (*mask).Rect.Dy())))
	}
	mk := *mask
	for y := 0; y < h; y++ {
		clear(mk.Pix[y*mk.Stride : y*mk.Stride+w])
	}
	z.Draw(mk, image.Rect(0, 0, w, h), image.Opaque, image.Point{})
	for y := 0; y < h; y++ {
		row := im.Pix[im.PixOffset(box.Min.X, box.Min.Y+y):]
		for x := 0; x < w; x++ {
			if al := float64(mk.Pix[y*mk.Stride+x]) * op / 255; al > 0 {
				for ch := 0; ch < 3; ch++ {
					o := float64(row[4*x+ch])
					row[4*x+ch] = uint8(o + (float64(c[ch])-o)*al + 0.5)
				}
			}
		}
	}
}
