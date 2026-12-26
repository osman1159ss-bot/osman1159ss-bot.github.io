package shows

import (
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/cal"
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

// With SHEET=dir, writes a picture with moments of every show (or those in SHOWS).
func TestSheet(t *testing.T) {
	dir := os.Getenv("SHEET")
	if dir == "" {
		t.Skip("set SHEET to a folder")
	}
	c := cal.Demo(3, time.Date(2026, 12, 26, 0, 0, 0, 0, time.UTC))
	for _, sh := range All {
		if w := os.Getenv("SHOWS"); w != "" && w != sh.Name {
			continue
		}
		start := time.Now()
		s := Perform(sh, c, 5, sh.Title, Caption(c))
		light, _ := stage.FindTheme("github", false)
		dark, _ := stage.FindTheme("github", true)
		svg := s.SVG(light, "x")
		os.WriteFile(filepath.Join(dir, sh.Name+".svg"), []byte(svg), 0o644)
		took := time.Since(start)
		const nx, ny, z = 2, 6, 0.8
		w, h := int(Width*z)+6, int(Height*z)+6
		im := image.NewRGBA(image.Rect(0, 0, nx*w, ny*h))
		for i := 0; i < nx*ny; i++ {
			th := light
			if i%2 == 1 {
				th = dark
			}
			f := s.Frame(s.Dur*(float64(i)+0.3)/nx/ny, z, th)
			draw.Draw(im, f.Bounds().Add(image.Pt(i%nx*w, i/nx*h)), f, image.Point{}, draw.Src)
		}
		o, _ := os.Create(filepath.Join(dir, sh.Name+".png"))
		png.Encode(o, im)
		o.Close()
		t.Logf("%-10s %4.1f s, %4d KB, made in %v", sh.Name, s.Dur, len(svg)/1024, took.Round(time.Millisecond))
	}
}
