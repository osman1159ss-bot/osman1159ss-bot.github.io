package stage

import (
	"bytes"
	"image/gif"
	"image/png"
	"math"
	"strings"
	"testing"
)

func small() *Stage {
	s := &Stage{W: 60, H: 30, Dur: 2}
	a := s.Add(Shape{Rect(-5, -5, 10, 10, 2, None)}, L4, 10, 15)
	a.Stay(0.5).To(1, 30, 15).Jump(1.2, 50, 15).Turn(1, 90).Size(1.5, 2, 1).Paint(1.6, Red).Hide(1.8)
	s.Add(Text("hi", 1, 0), Ink, 2, 2)
	s.Add(Shape{Circle(0, 0, 3, Gold), Poly(None, 0, 0, 5, 0, 0, 5)}, Blue, 40, 20).Layer(-1)
	return s
}

func TestThin(t *testing.T) {
	var ks []key
	for i := 0; i <= 400; i++ {
		x := float64(i) / 40
		k := key{x, 100 * math.Sin(x), 60 * math.Cos(x*1.7)}
		if i == 200 { // a jump
			ks = append(ks, k)
			k.a += 500
		}
		if i > 200 {
			k.a += 500
		}
		ks = append(ks, k)
	}
	out := thin(ks, 0.5)
	if len(out) > 130 {
		t.Error(len(out), "keys are left")
	}
	for _, k := range ks {
		a, b := at(out, k.t, 0, 0)
		if d := math.Hypot(a-k.a, b-k.b); d > 0.51 && k.t != 5 {
			t.Fatalf("%.2f away at %.2f", d, k.t)
		}
	}
	if a, _ := at(out, 4.9999, 0, 0); a > 0 {
		t.Error("the jump became a slope")
	}
}

func TestTrack(t *testing.T) {
	c := &sheet{dur: 10}
	v := func(k key) string { return "x:" + n1(k.a) }
	for want, ks := range map[string][]key{
		"0%,20%{x:1}30%,to{x:2}":             {{0, 1, 0}, {1, 1, 0}, {2, 1, 0}, {3, 2, 0}, {5, 2, 0}},
		"0%,20%{x:1}20.001%,to{x:2}":         {{0, 1, 0}, {2, 1, 0}, {2, 1, 0}, {2, 2, 0}, {2, 2, 0}},
		"0%{x:1}to{x:5}":                     {{0, 1, 0}, {10, 5, 0}},
		"0%{x:1}.001%{x:2}.002%{x:1}to{x:3}": {{0, 1, 0}, {0, 2, 0}, {0, 1, 0}, {10, 3, 0}},
	} {
		if got := c.track(ks, v); got != want {
			t.Errorf("got  %s\nwant %s", got, want)
		}
	}
}

func TestSVG(t *testing.T) {
	th, _ := FindTheme("ocean", true)
	svg := small().SVG(th, `"<&>`)
	for _, want := range []string{`aria-label="&quot;&lt;&amp;&gt;"`, "prefers-reduced-motion", "translate:10px 15px", "rotate:90deg", "scale:2 1", th.Of[Red].hex(), "opacity:0"} {
		if !strings.Contains(svg, want) {
			t.Errorf("no %s in %s", want, svg)
		}
	}
}

func TestMovies(t *testing.T) {
	th, _ := FindTheme("github", false)
	s := small()
	var b bytes.Buffer
	if err := s.GIF(&b, 1, 20, th); err != nil {
		t.Fatal(err)
	}
	g, err := gif.DecodeAll(&b)
	if err != nil {
		t.Fatal(err)
	}
	sum := 0
	for _, d := range g.Delay {
		sum += d
	}
	if sum != 200 || g.LoopCount != 0 || g.Config.Width != 60 {
		t.Error(sum, g.LoopCount, g.Config.Width)
	}
	b.Reset()
	if err := s.PNG(&b, 0, 2, th); err != nil {
		t.Fatal(err)
	}
	im, err := png.Decode(&b)
	if err != nil {
		t.Fatal(err)
	}
	r, gr, bl, _ := im.At(20, 30).RGBA()
	if w := th.Of[L4]; uint8(r) != w[0] || uint8(gr) != w[1] || uint8(bl) != w[2] {
		t.Error("the square is not where it should be")
	}
}

func TestBlocks(t *testing.T) {
	th, _ := FindTheme("github", true)
	for _, full := range []bool{true, false} {
		out := small().Blocks(0, 30, 30, th, full)
		if n := strings.Count(out, "\n"); n != 8 || strings.Count(out, "▀") != 8*30 {
			t.Error(n, strings.Count(out, "▀"))
		}
		if strings.Contains(out, "38;2;") != full {
			t.Error("wrong kind of colors")
		}
	}
	for c, want := range map[RGB]int{{0, 0, 0}: 16, {255, 255, 255}: 231, {255, 0, 0}: 196, {128, 128, 128}: 244} {
		if got := nearest(c); got != want {
			t.Error(c, got, want)
		}
	}
}

func TestLetters(t *testing.T) {
	for c := '!'; c <= 'Z'; c++ {
		if _, ok := font[c]; !ok && !strings.ContainsRune("\"$;@", c) {
			t.Errorf("no picture of %c", c)
		}
	}
}

func TestThemes(t *testing.T) {
	for _, n := range Themes() {
		for _, dark := range []bool{false, true} {
			th, ok := FindTheme(n, dark)
			if !ok {
				t.Fatal(n)
			}
			for i := L0; i < colors; i++ {
				if th.Of[i] == (RGB{}) {
					t.Error(n, "has no color", i)
				}
			}
		}
	}
	if len(Themes()) != len(themes) {
		t.Error("a theme is not in the list")
	}
}
