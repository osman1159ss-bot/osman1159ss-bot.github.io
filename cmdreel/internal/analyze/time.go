package analyze

import (
	"fmt"
	"slices"
	"sort"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// Step is a stretch of the critical path: the run was waiting for this process.
type Step struct {
	Proc int     `json:"proc"`
	From float64 `json:"from"`
	To   float64 `json:"to"`
}

// CriticalPath walks back from the end of the run, always along the process that finished last.
// Making anything outside this path faster does not make the command faster.
func CriticalPath(run *model.Run) []Step {
	if len(run.Procs) == 0 {
		return nil
	}
	kids := map[int][]*model.Proc{}
	for _, p := range run.Procs {
		if p.Parent >= 0 {
			kids[p.Parent] = append(kids[p.Parent], p)
		}
	}
	for _, k := range kids {
		sort.Slice(k, func(i, j int) bool { return k[i].End > k[j].End })
	}
	var out []Step
	add := func(p *model.Proc, from, to float64) {
		if to-from > 0.01 {
			out = append(out, Step{p.ID, from, to})
		}
	}
	var walk func(p *model.Proc, until float64)
	walk = func(p *model.Proc, until float64) {
		t := until
		for _, k := range kids[p.ID] {
			if k.End > t+0.5 || k.Alive || k.End <= p.Start {
				continue // still running at that moment: the parent was not waiting for it
			}
			end := min(k.End, t)
			if end <= k.Start {
				continue
			}
			add(p, end, t)
			walk(k, end)
			t = k.Start
		}
		add(p, p.Start, t)
	}
	walk(run.Procs[0], run.Duration)
	slices.Reverse(out)
	// neighbouring steps of one process belong together
	merged := out[:0]
	for _, s := range out {
		if n := len(merged); n > 0 && merged[n-1].Proc == s.Proc && s.From-merged[n-1].To < 0.5 {
			merged[n-1].To = s.To
			continue
		}
		merged = append(merged, s)
	}
	return merged
}

// Use is the total for one program.
type Use struct {
	Name  string  `json:"name"`
	Runs  int     `json:"runs"`
	Time  float64 `json:"time"` // ms on the critical path
	CPU   float64 `json:"cpu"`
	Total float64 `json:"total"` // ms, all runs added up
}

// Uses adds up the run by program, the one that was waited for longest first.
func Uses(run *model.Run, path []Step) []Use {
	m := map[string]*Use{}
	get := func(p *model.Proc) *Use {
		n := Program(p)
		if m[n] == nil {
			m[n] = &Use{Name: n}
		}
		return m[n]
	}
	for _, p := range run.Procs {
		if p.Forked { // a copy of its parent that never became another program
			get(p).CPU += p.CPU
			continue
		}
		u := get(p)
		u.Runs++
		u.CPU += p.CPU
		u.Total += p.End - p.Start
	}
	for _, s := range path {
		get(run.Procs[s.Proc]).Time += s.To - s.From
	}
	out := make([]Use, 0, len(m))
	for _, u := range m {
		out = append(out, *u)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Time != out[j].Time {
			return out[i].Time > out[j].Time
		}
		if out[i].CPU != out[j].CPU {
			return out[i].CPU > out[j].CPU
		}
		return out[i].Name < out[j].Name
	})
	return out
}

// Totals are the headline numbers.
type Totals struct {
	Programs int      `json:"programs"`
	Created  int      `json:"created"`
	Modified int      `json:"modified"`
	Deleted  int      `json:"deleted"`
	Temp     int      `json:"temp"`
	Bytes    int64    `json:"bytes"`
	Hosts    []string `json:"hosts"`
	CPU      float64  `json:"cpu"`
	Peak     int64    `json:"peak"`
	Idle     float64  `json:"idle"`
	Cores    float64  `json:"cores"`
}

// Sum computes the headline numbers.
func Sum(run *model.Run) Totals {
	t := Totals{Hosts: []string{}}
	for _, p := range run.Procs {
		if !p.Forked {
			t.Programs++
		}
		t.CPU += p.CPU
		t.Peak = max(t.Peak, p.MaxRSS)
	}
	for _, f := range run.Files {
		if f.Dir {
			continue
		}
		switch f.Kind {
		case model.Created:
			t.Created++
			t.Bytes += f.Size
		case model.Modified:
			t.Modified++
			t.Bytes += f.Size
		case model.Deleted:
			t.Deleted++
		case model.Temp:
			t.Temp++
		}
	}
	for _, c := range run.Conns {
		if !c.Local && !slices.Contains(t.Hosts, c.Name()) {
			t.Hosts = append(t.Hosts, c.Name())
		}
	}
	sort.Strings(t.Hosts)
	last := 0.0
	for _, s := range run.Samples {
		t.Peak = max(t.Peak, s.RSS)
		if s.Cores < 0.08 {
			t.Idle += s.T - last
		}
		last = s.T
	}
	if run.Duration > 0 {
		t.Cores = t.CPU / run.Duration
	}
	return t
}

// Insights says in plain words where the time went. Nothing is said about short runs.
func Insights(run *model.Run, uses []Use, t Totals) []string {
	out := []string{}
	if run.Duration < 500 || len(uses) == 0 {
		return out
	}
	d := run.Duration
	if t.Programs == 1 {
		out = append(out, "One program did all the work, "+uses[0].Name+".")
	} else if u := uses[0]; u.Time > 0.25*d {
		out = append(out, fmt.Sprintf("%s set the pace: the run waited for it %s, %.0f%% of the time.", u.Name, Ms(u.Time), 100*u.Time/d))
	}
	if t.Idle > 0.2*d && t.Idle > 400 {
		why := "sleeping or waiting"
		if len(t.Hosts) > 0 {
			why = "probably waiting for the network"
		}
		out = append(out, fmt.Sprintf("The CPU did nothing for %s (%.0f%%), %s.", Ms(t.Idle), 100*t.Idle/d, why))
	} else if run.CPUs > 1 && t.Cores < 1.15 && t.Cores > 0.6 && d > 5000 && t.Programs > 3 {
		out = append(out, fmt.Sprintf("Only about one of %d cores was busy. If the steps do not depend on each other, run them at the same time.", run.CPUs))
	}
	if long := longest(run, d); long != "" {
		out = append(out, long)
	}
	rep := slices.Clone(uses)
	sort.Slice(rep, func(i, j int) bool { return rep[i].Total > rep[j].Total })
	for _, u := range rep {
		if u.Runs >= 5 && u.Total > 0.3*d && u.Total/float64(u.Runs) > 20 {
			out = append(out, fmt.Sprintf("%s started %d times, %s each on average.", u.Name, u.Runs, Ms(u.Total/float64(u.Runs))))
			break
		}
	}
	return out
}

// Ms writes a duration for people.
func Ms(ms float64) string {
	sec := int(ms/1000 + 0.5)
	switch {
	case ms < 1:
		return "<1 ms"
	case ms < 999.5:
		return fmt.Sprintf("%.0f ms", ms)
	case ms < 59950:
		return fmt.Sprintf("%.1f s", ms/1000)
	case ms < 3599500:
		return fmt.Sprintf("%d min %02d s", sec/60, sec%60)
	}
	return fmt.Sprintf("%d h %02d min", sec/3600, sec/60%60)
}

// Bytes writes a size for people.
func Bytes(n int64) string {
	f, units := float64(n), []string{"B", "KB", "MB", "GB", "TB"}
	i := 0
	for f >= 999.5 && i < len(units)-1 {
		f, i = f/1000, i+1
	}
	if i == 0 || f >= 100 {
		return fmt.Sprintf("%.0f %s", f, units[i])
	}
	return fmt.Sprintf("%.1f %s", f, units[i])
}

// Count writes 1 file, 2 files.
func Count(n int, one, many string) string {
	if n == 1 {
		return "1 " + one
	}
	s := fmt.Sprint(n)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s + " " + many
}

// longest names the single step that kept the run waiting most, when it can be told apart from others of its kind.
func longest(run *model.Run, d float64) string {
	var best Step
	for _, s := range CriticalPath(run) {
		if s.To-s.From > best.To-best.From && Detail(run.Procs[s.Proc]) != "" && s.Proc != 0 {
			best = s
		}
	}
	if t := best.To - best.From; t > 0.1*d && t > 200 {
		p := run.Procs[best.Proc]
		return fmt.Sprintf("The longest single step was %s %s, %s.", Program(p), Detail(p), Ms(t))
	}
	return ""
}
