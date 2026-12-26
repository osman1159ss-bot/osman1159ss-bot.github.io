package stage

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

func num(v float64, digits int) string {
	p := math.Pow(10, float64(digits))
	v = math.Round(v*p) / p
	if v == 0 {
		return "0"
	}
	s := strconv.FormatFloat(v, 'f', -1, 64)
	if strings.HasPrefix(s, "0.") {
		return s[1:]
	}
	if strings.HasPrefix(s, "-0.") {
		return "-" + s[2:]
	}
	return s
}

func n1(v float64) string { return num(v, 1) }

// path draws a part as path data, moved by dx, dy.
func (p Part) path(dx, dy float64) string {
	var b strings.Builder
	switch p.kind {
	case rect:
		x, y, w, h, r := p.v[0]+dx, p.v[1]+dy, p.v[2], p.v[3], math.Min(p.v[4], math.Min(p.v[2], p.v[3])/2)
		if r <= 0 {
			fmt.Fprintf(&b, "M%s %sh%sv%sh%sz", n1(x), n1(y), n1(w), n1(h), n1(-w))
			break
		}
		a := func(x, y float64) string { return "a" + n1(r) + " " + n1(r) + " 0 0 1 " + n1(x) + " " + n1(y) }
		fmt.Fprintf(&b, "M%s %sh%s%sv%s%sh%s%sv%s%sz", n1(x+r), n1(y), n1(w-2*r), a(r, r), n1(h-2*r), a(-r, r), n1(2*r-w), a(-r, -r), n1(2*r-h), a(r, -r))
	case circle:
		x, y, r := p.v[0]+dx, p.v[1]+dy, p.v[2]
		fmt.Fprintf(&b, "M%s %sa%s %s 0 1 1 0 %sa%s %s 0 1 1 0 %sz", n1(x), n1(y-r), n1(r), n1(r), n1(2*r), n1(r), n1(r), n1(-2*r))
	case poly:
		for i := 0; i+1 < len(p.pts); i += 2 {
			if i == 0 {
				b.WriteByte('M')
			} else {
				b.WriteByte('L')
			}
			b.WriteString(n1(p.pts[i]+dx) + " " + n1(p.pts[i+1]+dy))
		}
		b.WriteByte('z')
	}
	return b.String()
}

type sheet struct {
	dur   float64
	names map[string]string // body of the keyframes -> name
	css   strings.Builder
}

func (c *sheet) name(body string) string {
	if n, ok := c.names[body]; ok {
		return n
	}
	i := len(c.names)
	n := string(rune('a'+i%26)) + strconv.FormatInt(int64(i/26), 36)
	c.names[body] = n
	c.css.WriteString("@keyframes " + n + "{" + body + "}\n")
	return n
}

// track writes keyframes. CSS cannot jump, so a jump is a move that takes a thousandth of a percent.
// Moments with the same value share one rule.
func (c *sheet) track(ks []key, value func(k key) string) string {
	type frame struct {
		t int // in thousandths of a percent
		v string
	}
	var out []frame
	const end = 100_000
	for i, k := range ks {
		t, v := int(math.Round(end*math.Min(k.t, c.dur)/c.dur)), value(k)
		if i == 0 {
			t = 0
		}
		if n := len(out); n > 0 {
			if t <= out[n-1].t {
				if v == out[n-1].v {
					continue
				}
				if out[n-1].t == end { // no room left: the last value counts
					out[n-1].v = v
					continue
				}
				t = out[n-1].t + 1
			}
			if n > 1 && v == out[n-1].v && v == out[n-2].v { // in the middle of a rest
				out[n-1].t = t
				continue
			}
		}
		out = append(out, frame{t, v})
	}
	if n := len(out); n > 0 && out[n-1].t != end {
		if n > 1 && out[n-1].v == out[n-2].v {
			out[n-1].t = end
		} else {
			out = append(out, frame{end, out[n-1].v})
		}
	}
	var b strings.Builder
	for i := 0; i < len(out); i++ {
		if out[i].t == end {
			b.WriteString("to")
		} else {
			b.WriteString(num(float64(out[i].t)/1000, 3) + "%")
		}
		if i+1 < len(out) && out[i+1].v == out[i].v {
			b.WriteByte(',')
			continue
		}
		b.WriteString("{" + out[i].v + "}")
	}
	return b.String()
}

func place(k key) string  { return "translate:" + n1(k.a) + "px " + n1(k.b) + "px" }
func turned(k key) string { return "rotate:" + num(k.a, 0) + "deg" }
func scaled(k key) string {
	if k.a == k.b {
		return "scale:" + num(k.a, 2)
	}
	return "scale:" + num(k.a, 2) + " " + num(k.b, 2)
}

// SVG writes the performance as one picture that moves by itself. label describes it for screen readers.
func (s *Stage) SVG(th Theme, label string) string {
	c := &sheet{dur: s.Dur, names: map[string]string{}}
	var body strings.Builder
	defs := map[string]string{} // shape -> id
	var defText strings.Builder
	var still [colors]strings.Builder // actors that never change, in one path for each color
	stillLayer, open := 0, false
	flush := func() {
		if !open {
			return
		}
		for i := range still {
			if still[i].Len() > 0 {
				fmt.Fprintf(&body, "<path class=\"f%d\" d=\"%s\"/>\n", i, still[i].String())
				still[i].Reset()
			}
		}
		open = false
	}
	fill := func(p Part, a Color) Color {
		if p.fill == None {
			return a
		}
		return p.fill
	}
	for _, a := range s.sorted() {
		pos, rot, size := thin(a.pos, 0.35), thin(a.rot, 2), thin(a.size, 0.02)
		fade := thin(a.fade, 0.01)
		mt, mf, mp := moves(pos) || moves(rot) || moves(size), moves(fade), moves(append([]key{{0, float64(a.fill), 0}}, a.paint...))
		if o, _ := at(fade, 0, 1, 0); !mf && o == 0 {
			continue
		}
		x, y := pos[0].a, pos[0].b
		plain := len(rot) == 0 && len(size) == 0
		if o, _ := at(fade, 0, 1, 0); !mt && !mf && !mp && plain && o == 1 {
			// overlapping parts of different colors must keep their order, so only shapes of one color are merged
			if a.shape.plain() {
				if open && stillLayer != a.layer {
					flush()
				}
				stillLayer, open = a.layer, true
				for _, p := range a.shape {
					still[fill(p, a.fill)].WriteString(p.path(x, y))
				}
				continue
			}
		}
		flush()
		var names []string
		style := ""
		for _, tr := range []struct {
			ks    []key
			value func(key) string
		}{{pos, place}, {rot, turned}, {size, scaled}} {
			if moves(tr.ks) {
				names = append(names, c.name(c.track(tr.ks, tr.value)))
			} else if len(tr.ks) > 0 {
				style += ";" + tr.value(tr.ks[0])
			}
		}
		if mf {
			names = append(names, c.name(c.track(fade, func(k key) string { return "opacity:" + num(k.a, 2) })))
		}
		if mp {
			ks := []key{{0, float64(a.fill), 0}}
			for _, k := range a.paint {
				if v, _ := last(ks, 0, 0); v != k.a {
					ks = append(ks, key{k.t, v, 0}, k)
				}
			}
			names = append(names, c.name(c.track(ks, func(k key) string { return "fill:" + th.Of[Color(k.a)].hex() })))
		}
		if len(names) > 0 {
			style += ";animation-name:" + strings.Join(names, ",")
		}
		if o, _ := at(fade, 0, 1, 0); !mf && o != 1 {
			style += ";opacity:" + num(o, 2)
		}
		// shapes are drawn once and used many times
		var sh strings.Builder
		paths := 0
		for i := 0; i < len(a.shape); {
			p, d := a.shape[i], ""
			for ok := true; ok; ok = i < len(a.shape) && a.shape[i].joins(p) {
				d += a.shape[i].path(0, 0)
				i++
			}
			paths++
			if p.fill == None {
				fmt.Fprintf(&sh, "<path d=\"%s\"/>", d)
			} else {
				fmt.Fprintf(&sh, "<path class=\"f%d\" d=\"%s\"/>", p.fill, d)
			}
		}
		id, ok := defs[sh.String()]
		if !ok {
			id = "s" + strconv.Itoa(len(defs))
			defs[sh.String()] = id
			if paths == 1 {
				defText.WriteString(strings.Replace(sh.String(), "<path", "<path id=\""+id+"\"", 1))
			} else {
				defText.WriteString("<g id=\"" + id + "\">" + sh.String() + "</g>")
			}
		}
		fmt.Fprintf(&body, "<use href=\"#%s\" class=\"f%d\" style=\"%s\"/>\n", id, a.fill, strings.TrimPrefix(style, ";"))
	}
	flush()
	var out strings.Builder
	fmt.Fprintf(&out, "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 %s %s\" width=\"%s\" height=\"%s\" role=\"img\" aria-label=\"%s\">\n<style>\n", n1(s.W), n1(s.H), n1(s.W), n1(s.H), escape(label))
	for i := 1; i < int(colors); i++ {
		if cl := fmt.Sprintf("class=\"f%d\"", i); strings.Contains(body.String(), cl) || strings.Contains(defText.String(), cl) {
			fmt.Fprintf(&out, ".f%d{fill:%s}", i, th.Of[i].hex())
		}
	}
	fmt.Fprintf(&out, "\nuse{animation:0s linear infinite;animation-duration:%ss}\n@media(prefers-reduced-motion:reduce){use{animation-play-state:paused}}\n%s</style>\n<defs>%s</defs>\n%s</svg>\n", num(s.Dur, 3), c.css.String(), defText.String(), body.String())
	return out.String()
}

func escape(s string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", "\"", "&quot;").Replace(s)
}

// joins says whether two neighbouring parts can be one path.
func (p Part) joins(q Part) bool { return p.kind != poly && q.kind != poly && p.fill == q.fill }

// plain says whether the whole shape has one color and could be one path.
func (s Shape) plain() bool {
	for _, p := range s[1:] {
		if !p.joins(s[0]) {
			return false
		}
	}
	return true
}
