//go:build !js

package stage

import (
	"fmt"
	"image"
	"math"
	"strings"
)

// Blocks draws the moment t as text, with two dots in every character. The lowest part of the stage, with the
// captions, is left out: that text would be too small to read.
// full says whether the terminal knows all colors; otherwise the nearest of 256 is taken.
func (s *Stage) Blocks(t float64, columns int, height float64, th Theme, full bool) string {
	const fine = 3 // draw larger, then take the average
	zoom := float64(columns) / s.W
	im := s.Frame(t, zoom*fine, th)
	rows := int(math.Ceil(height * zoom / 2))
	dot := func(x, y int) RGB {
		var sum [3]int
		n := 0
		for j := range fine {
			for i := range fine {
				if p := (image.Point{X: x*fine + i, Y: y*fine + j}); p.In(im.Rect) {
					o := im.PixOffset(p.X, p.Y)
					sum[0], sum[1], sum[2] = sum[0]+int(im.Pix[o]), sum[1]+int(im.Pix[o+1]), sum[2]+int(im.Pix[o+2])
					n++
				}
			}
		}
		if n == 0 {
			return th.Back
		}
		return RGB{uint8(sum[0] / n), uint8(sum[1] / n), uint8(sum[2] / n)}
	}
	code := func(what int, c RGB) string {
		if full {
			return fmt.Sprintf("%d;2;%d;%d;%d", what, c[0], c[1], c[2])
		}
		return fmt.Sprintf("%d;5;%d", what, nearest(c))
	}
	var b strings.Builder
	for y := range rows {
		fg, bg := "", ""
		for x := range columns {
			up, down := dot(x, 2*y), dot(x, 2*y+1)
			f, g := code(38, up), code(48, down)
			switch {
			case f != fg && g != bg:
				b.WriteString("\x1b[" + f + ";" + g + "m")
			case f != fg:
				b.WriteString("\x1b[" + f + "m")
			case g != bg:
				b.WriteString("\x1b[" + g + "m")
			}
			fg, bg = f, g
			b.WriteString("▀")
		}
		b.WriteString("\x1b[0m\n")
	}
	return b.String()
}

// nearest finds a color in the 256 that every terminal has.
func nearest(c RGB) int {
	lv := [6]int{0, 95, 135, 175, 215, 255}
	near := func(v uint8) int {
		best := 0
		for i, l := range lv {
			if abs(int(v)-l) < abs(int(v)-lv[best]) {
				best = i
			}
		}
		return best
	}
	r, g, b := near(c[0]), near(c[1]), near(c[2])
	dist := func(x, y, z int) int {
		x, y, z = x-int(c[0]), y-int(c[1]), z-int(c[2])
		return x*x + y*y + z*z
	}
	gray := max(0, min(23, (int(c[0])+int(c[1])+int(c[2])-24+15)/30))
	if v := 8 + 10*gray; dist(v, v, v) < dist(lv[r], lv[g], lv[b]) {
		return 232 + gray
	}
	return 16 + 36*r + 6*g + b
}

func abs(v int) int { return max(v, -v) }
