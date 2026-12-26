package stage

import "fmt"

// RGB is a color as a screen shows it.
type RGB [3]uint8

func (c RGB) hex() string {
	if c[0]>>4 == c[0]&15 && c[1]>>4 == c[1]&15 && c[2]>>4 == c[2]&15 {
		return fmt.Sprintf("#%x%x%x", c[0]&15, c[1]&15, c[2]&15)
	}
	return fmt.Sprintf("#%02x%02x%02x", c[0], c[1], c[2])
}

// Theme gives every role its color. Back is only used where there is no page behind the picture.
type Theme struct {
	Name string
	Dark bool
	Back RGB
	Of   [colors]RGB
}

func h(v uint32) RGB { return RGB{uint8(v >> 16), uint8(v >> 8), uint8(v)} }

func theme(name string, dark bool, greens [5]uint32) Theme {
	t := Theme{Name: name, Dark: dark, Back: h(0xffffff)}
	rest := [9]uint32{0x1f2328, 0x59636e, 0xe5534b, 0xe8a317, 0x3b8eea, 0x8c959f, 0x424a53, 0xffffff, 0x010409}
	if dark {
		t.Back = h(0x0d1117)
		rest = [9]uint32{0xf0f6fc, 0x9198a1, 0xff7b72, 0xf2c14e, 0x58a6ff, 0x9aa4af, 0x3d444d, 0xffffff, 0x010409}
	}
	for i, g := range greens {
		t.Of[int(L0)+i] = h(g)
	}
	for i, c := range rest {
		t.Of[int(Ink)+i] = h(c)
	}
	return t
}

var themes = map[string][2][5]uint32{ // light, dark
	"github": {{0xebedf0, 0x9be9a8, 0x40c463, 0x30a14e, 0x216e39}, {0x161b22, 0x0e4429, 0x006d32, 0x26a641, 0x39d353}},
	"ocean":  {{0xebeef2, 0xa5d8f5, 0x55aee6, 0x2479c2, 0x134a82}, {0x161b22, 0x0d3350, 0x12588c, 0x2b8cd4, 0x6cc3ff}},
	"sunset": {{0xf1edeb, 0xfdd0a2, 0xfb8c4b, 0xe0513a, 0x97264a}, {0x1c1a20, 0x4f1f33, 0x92304a, 0xe2603f, 0xffb457}},
	"candy":  {{0xf2edf1, 0xf9c0dc, 0xf07fb8, 0xcf4a98, 0x862a78}, {0x1c1821, 0x4a1a48, 0x86307c, 0xd151a4, 0xff96cc}},
	"mono":   {{0xededee, 0xc4c8cc, 0x949ba2, 0x5f676f, 0x24292e}, {0x181b20, 0x343a42, 0x59616b, 0x949da7, 0xe3e8ed}},
	"autumn": {{0xf0eee9, 0xf3d77a, 0xe8a33a, 0xc4622d, 0x7c3218}, {0x1b1a18, 0x4d3512, 0x8c5216, 0xd98a2b, 0xffcf5c}},
	"violet": {{0xeeedf4, 0xcfc4f7, 0xa08cee, 0x7256d6, 0x432b96}, {0x191822, 0x2e2560, 0x503fa3, 0x8069e8, 0xb9a8ff}},
}

// Themes lists the names.
func Themes() []string {
	return []string{"github", "ocean", "sunset", "candy", "autumn", "violet", "mono"}
}

// FindTheme returns a theme by name.
func FindTheme(name string, dark bool) (Theme, bool) {
	g, ok := themes[name]
	i := 0
	if dark {
		i = 1
	}
	return theme(name, dark, g[i]), ok
}
