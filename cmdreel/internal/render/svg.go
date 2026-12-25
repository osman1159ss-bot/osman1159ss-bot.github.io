package render

import (
	"fmt"
	"html"
	"io"
	"math"
	"sort"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// lanes places processes on rows so that none overlap and children sit below their parents.
func lanes(run *model.Run, least float64) (lane []int, count int) {
	useful := make([]bool, len(run.Procs))
	for i := len(run.Procs) - 1; i >= 0; i-- {
		p := run.Procs[i]
		if p.End-p.Start >= least && !p.Forked {
			useful[i] = true
		}
		if useful[i] && p.Parent >= 0 {
			useful[p.Parent] = true
		}
	}
	lane = make([]int, len(run.Procs))
	var ends []float64
	for i, p := range run.Procs {
		lane[i] = -1
		if !useful[i] {
			continue
		}
		l := 0
		if p.Parent >= 0 {
			l = lane[p.Parent] + 1
		}
		for l < len(ends) && ends[l] > p.Start {
			l++
		}
		for len(ends) <= l {
			ends = append(ends, 0)
		}
		ends[l], lane[i] = p.End, l
	}
	return lane, len(ends)
}

// SVG writes a small moving picture of the run, for a README or a chat.
func SVG(w io.Writer, run *model.Run) error {
	const W, pad, maxLanes = 860.0, 28.0, 12
	const secs = 7.0
	t := analyze.Sum(run)
	d := math.Max(run.Duration, 1)
	lane, n := lanes(run, d/250)
	n = min(n, maxLanes)
	const lh, top = 22.0, 96.0
	bottom := top + float64(n)*lh
	acts := bottom + 44
	H := acts + 62
	if len(t.Hosts) == 0 {
		H -= 20
	}
	warn := ""
	for _, a := range run.Alerts {
		if a.Level == "high" {
			if warn != "" {
				warn += "  ·  "
			}
			warn += a.Text
		}
	}
	if warn != "" {
		H += 24
	}
	x := func(ms float64) float64 { return pad + ms/d*(W-2*pad) }
	var b strings.Builder
	p := func(f string, a ...any) { fmt.Fprintf(&b, f, a...) }
	e := html.EscapeString
	p(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %.0f %.0f" width="%.0f" height="%.0f" role="img" aria-label="%s">`, W, H, W, H, e("Recording of "+commandLine(run)+", "+analyze.Ms(run.Duration)))
	p(`<style>text{font:13px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:#a0a6ab}.c{font:600 19px ui-monospace,Menlo,Consolas,monospace;fill:#eef0f1}.t{font-size:26px;font-weight:600;fill:#eef0f1}.n{fill:#eef0f1;font-size:12px}
.w{animation:w %gs linear infinite}.h{animation:h %gs linear infinite}@keyframes w{0%%{transform:scaleX(0)}80%%,100%%{transform:scaleX(1)}}@keyframes h{0%%{transform:translateX(0)}80%%,100%%{transform:translateX(%.0fpx)}}@media(prefers-reduced-motion:reduce){.w,.h{animation:none}.h{transform:translateX(%.0fpx)}}</style>`, secs, secs, W-2*pad, W-2*pad)
	p(`<rect width="%.0f" height="%.0f" rx="12" fill="#1e2022"/>`, W, H)
	p(`<text class="c" x="%.0f" y="42">$ %s</text><text class="t" x="%.0f" y="44" text-anchor="end">%s</text>`, pad, e(clip(commandLine(run), 54)), W-pad, analyze.Ms(run.Duration))
	facts := []string{fileLine(t)}
	if t.Created+t.Modified+t.Deleted+t.Temp > 0 {
		facts[0] = "files: " + facts[0]
	} else {
		facts[0] = "no files changed"
	}
	facts = append(facts, analyze.Count(t.Programs, "program", "programs"))
	if len(t.Hosts) > 0 {
		facts = append(facts, analyze.Count(len(t.Hosts), "server", "servers"))
	}
	p(`<text x="%.0f" y="70">%s</text>`, pad, e(strings.Join(facts, "  ·  ")))
	p(`<defs><clipPath id="k"><rect class="w" x="%.0f" y="0" width="%.0f" height="%.0f" style="transform-origin:%.0fpx 0"/></clipPath></defs>`, pad, W-2*pad, H, pad)
	steps := map[int][]analyze.Step{}
	for _, s := range analyze.CriticalPath(run) {
		steps[s.Proc] = append(steps[s.Proc], s)
	}
	var ghost, lit, names strings.Builder
	for i, q := range run.Procs {
		if lane[i] < 0 || lane[i] >= n {
			continue
		}
		y, a := top+float64(lane[i])*lh, x(q.Start)
		wd := math.Max(x(q.End)-a-1, 1.5)
		r := math.Min(4, wd/2)
		fmt.Fprintf(&ghost, `<rect x="%.1f" y="%.0f" width="%.1f" height="%.0f" rx="%.1f"/>`, a, y, wd, lh-3, r)
		fmt.Fprintf(&lit, `<rect x="%.1f" y="%.0f" width="%.1f" height="%.0f" rx="%.1f" fill="#565c62"/>`, a, y, wd, lh-3, r)
		for _, s := range steps[i] {
			if sw := x(s.To) - x(s.From) - 1; sw > 0.7 {
				fmt.Fprintf(&lit, `<rect x="%.1f" y="%.0f" width="%.1f" height="%.0f" rx="%.1f" fill="#338ced"/>`, x(s.From), y, sw, lh-3, math.Min(4, sw/2))
			}
		}
		name := analyze.Program(q)
		if full := name + " " + analyze.Detail(q); wd > float64(len(full))*7+10 {
			name = strings.TrimSpace(full)
		}
		if wd > float64(len(name))*7+10 {
			fmt.Fprintf(&names, `<text class="n" x="%.1f" y="%.0f">%s</text>`, a+6, y+14, e(name))
		}
	}
	const bins = 200
	var bin [bins]int
	top1 := 1
	for _, f := range run.Files {
		if !f.Dir && f.Kind != model.Deleted {
			k := min(bins-1, int(f.T/d*bins))
			bin[k]++
			top1 = max(top1, bin[k])
		}
	}
	bw := (W - 2*pad) / bins
	for k, c := range bin {
		if c > 0 {
			h := math.Max(2, math.Sqrt(float64(c)/float64(top1))*28)
			fmt.Fprintf(&ghost, `<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f"/>`, pad+float64(k)*bw, acts-h, bw-1, h)
			fmt.Fprintf(&lit, `<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#00a888"/>`, pad+float64(k)*bw, acts-h, bw-1, h)
		}
	}
	p(`<g fill="#2b2e31">%s</g><g clip-path="url(#k)">%s</g>%s`, ghost.String(), lit.String(), names.String())
	// first contact with each server
	first := map[string]float64{}
	for _, c := range run.Conns {
		if v, ok := first[c.Name()]; !c.Local && (!ok || c.T < v) {
			first[c.Name()] = c.T
		}
	}
	hosts := append([]string{}, t.Hosts...)
	sort.Slice(hosts, func(i, j int) bool { return first[hosts[i]] < first[hosts[j]] })
	type spot struct {
		a, b  float64
		names []string
	}
	var spots []spot
	for _, h := range hosts {
		a := math.Min(x(first[h])+4, W-pad-4)
		p(`<circle cx="%.1f" cy="%.0f" r="4.5" fill="#e76624"/>`, a, acts+16)
		if k := len(spots) - 1; k >= 0 && a-spots[k].b < 14 {
			spots[k].b = a
			spots[k].names = append(spots[k].names, h)
		} else {
			spots = append(spots, spot{a, a, []string{h}})
		}
	}
	free := 0.0
	for i, s := range spots {
		end := W - pad
		if i+1 < len(spots) {
			end = spots[i+1].a - 10
		}
		for _, text := range []string{strings.Join(s.names, ", "), fmt.Sprintf("%s +%d", s.names[0], len(s.names)-1)} {
			tw := float64(len(text)) * 7
			at := s.b + 10
			if at+tw > end {
				if at = s.a - 10 - tw; at < free {
					continue
				}
			}
			p(`<text x="%.1f" y="%.0f">%s</text>`, at, acts+20.5, e(text))
			free = at + tw + 10
			break
		}
		free = math.Max(free, s.b+12)
	}
	p(`<rect class="h" x="%.0f" y="%.0f" width="2" height="%.0f" fill="#eef0f1"/>`, pad-1, top-8, acts-top+10)
	if warn != "" {
		p(`<text x="%.0f" y="%.0f" style="fill:#ff8a80;font-weight:600">Check this: %s</text>`, pad, H-40, e(clip(warn, 105)))
	}
	p(`<text x="%.0f" y="%.0f">blue: what the run waited for  ·  green: files written  ·  recorded with cmdreel</text></svg>`, pad, H-16)
	_, err := io.WriteString(w, b.String())
	return err
}
