//go:build !js

package stage

import (
	"image"
	"image/color"
	"image/gif"
	"image/png"
	"io"
	"math"
	"runtime"
	"sync"
)

// PNG writes the moment t.
func (s *Stage) PNG(w io.Writer, t, zoom float64, th Theme) error {
	return png.Encode(w, s.Frame(t, zoom, th))
}

// GIF writes the whole performance. A GIF counts in hundredths of a second, so fps is rounded to fit.
func (s *Stage) GIF(w io.Writer, zoom, fps float64, th Theme) error {
	delay := max(2, int(math.Round(100/fps)))
	n := max(1, int(math.Round(s.Dur*100/float64(delay))))
	pal := s.palette(th)
	frames := make([]*image.Paletted, n)
	var wg sync.WaitGroup
	next := make(chan int)
	for range runtime.GOMAXPROCS(0) {
		wg.Add(1)
		go func() {
			defer wg.Done()
			seen := map[[3]uint8]uint8{}
			for i := range next {
				frames[i] = index(s.Frame(float64(i*delay)/100, zoom, th), pal, seen)
			}
		}()
	}
	for i := range n {
		next <- i
	}
	close(next)
	wg.Wait()
	out := &gif.GIF{}
	// after the first one, a frame only has the box that changed, and only the dots in it that did
	for i, f := range frames {
		cut := f
		if i > 0 {
			cut = difference(frames[i-1], f)
		}
		if cut == nil {
			out.Delay[len(out.Delay)-1] += delay
			continue
		}
		out.Image = append(out.Image, cut)
		out.Delay = append(out.Delay, delay)
		out.Disposal = append(out.Disposal, gif.DisposalNone)
	}
	out.Config = image.Config{ColorModel: pal, Width: frames[0].Rect.Dx(), Height: frames[0].Rect.Dy()}
	return gif.EncodeAll(w, out)
}

// palette has a transparent color, and every color of the performance in steps from the background.
func (s *Stage) palette(th Theme) color.Palette {
	pal := color.Palette{color.RGBA{}, color.RGBA{th.Back[0], th.Back[1], th.Back[2], 255}}
	used := [colors]bool{}
	for _, a := range s.actors {
		used[a.fill] = true
		for _, p := range a.shape {
			used[p.fill] = true
		}
		for _, k := range a.paint {
			used[Color(k.a)] = true
		}
	}
	n := 0
	for i := L0; i < colors; i++ {
		if used[i] {
			n++
		}
	}
	steps := min(24, 254/max(1, n))
	for i := L0; i < colors; i++ {
		if !used[i] {
			continue
		}
		for k := 1; k <= steps; k++ {
			f := float64(k) / float64(steps)
			mix := func(ch int) uint8 {
				return uint8(float64(th.Back[ch])*(1-f) + float64(th.Of[i][ch])*f + 0.5)
			}
			pal = append(pal, color.RGBA{mix(0), mix(1), mix(2), 255})
		}
	}
	return pal
}

func index(im *image.RGBA, pal color.Palette, seen map[[3]uint8]uint8) *image.Paletted {
	out := image.NewPaletted(im.Rect, pal)
	for i := range out.Pix {
		c := [3]uint8{im.Pix[4*i], im.Pix[4*i+1], im.Pix[4*i+2]}
		at, ok := seen[c]
		if !ok {
			best := math.MaxInt
			for k, p := range pal[1:] {
				q := p.(color.RGBA)
				r, g, b := int(q.R)-int(c[0]), int(q.G)-int(c[1]), int(q.B)-int(c[2])
				if d := 2*r*r + 4*g*g + 3*b*b; d < best {
					best, at = d, uint8(k+1)
				}
			}
			seen[c] = at
		}
		out.Pix[i] = at
	}
	return out
}

func difference(a, b *image.Paletted) *image.Paletted {
	w, h := b.Rect.Dx(), b.Rect.Dy()
	x0, y0, x1, y1 := w, h, 0, 0
	for y := range h {
		for x := range w {
			if a.Pix[y*w+x] != b.Pix[y*w+x] {
				x0, x1, y0, y1 = min(x0, x), max(x1, x+1), min(y0, y), max(y1, y+1)
			}
		}
	}
	if x1 == 0 {
		return nil
	}
	out := image.NewPaletted(image.Rect(x0, y0, x1, y1), b.Palette)
	for y := y0; y < y1; y++ {
		for x := x0; x < x1; x++ {
			if a.Pix[y*w+x] != b.Pix[y*w+x] {
				out.Pix[(y-y0)*out.Stride+x-x0] = b.Pix[y*w+x]
			}
		}
	}
	return out
}
