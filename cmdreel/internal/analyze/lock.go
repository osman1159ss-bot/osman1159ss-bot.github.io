package analyze

import (
	"bufio"
	"fmt"
	"io"
	"slices"
	"sort"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// Behaviour is what a command is allowed to do: the content of a lock file.
type Behaviour map[string][]string

var lockKinds = []struct{ kind, title string }{
	{"host", "Servers it talks to"},
	{"run", "Programs it starts"},
	{"write", "Places it writes to, outside its own folder"},
	{"alert", "Findings that are known and accepted"},
}

// Observe lists what the run did, in the terms of a lock file. The run must be clean (see Clean).
func Observe(run *model.Run) Behaviour {
	b := Behaviour{}
	add := func(kind, v string) {
		if v != "" && !slices.Contains(b[kind], v) {
			b[kind] = append(b[kind], v)
		}
	}
	for _, c := range run.Conns {
		if !c.Local {
			add("host", c.Name())
		}
	}
	for _, p := range run.Procs {
		if !p.Forked {
			add("run", Program(p))
		}
	}
	for _, f := range run.Files {
		if f.Kind != model.Temp {
			add("write", Place(run.Dir, f.Path, f.Dir))
		}
	}
	for _, a := range run.Alerts {
		if a.Kind != "leftover" {
			text, _, _ := strings.Cut(a.Text, ", and ")
			add("alert", a.Kind+": "+text)
		}
	}
	for k := range b {
		sort.Strings(b[k])
	}
	return b
}

// Place shortens a path outside dir to the folder a person would name, and is empty for paths inside dir or in /tmp.
func Place(dir, p string, isDir bool) string {
	if p == dir || strings.HasPrefix(p, dir+"/") || strings.HasPrefix(p, "/tmp/") || strings.HasPrefix(p, "/var/tmp/") {
		return ""
	}
	parts := strings.Split(strings.TrimPrefix(p, "/"), "/")
	keep := 2
	if parts[0] == "~" && len(parts) > 2 && slices.Contains([]string{".cache", ".config", ".local", "Library"}, parts[1]) {
		keep = 3
	}
	if len(parts) > keep || isDir && len(parts) == keep {
		p = strings.Join(parts[:keep], "/") + "/"
		if parts[0] != "~" {
			p = "/" + p
		}
	}
	return p
}

// WriteLock writes b as text that reads well in a review.
func WriteLock(w io.Writer, command []string, b Behaviour) error {
	var s strings.Builder
	fmt.Fprintf(&s, "# cmdreel.lock: what this command is expected to do. Commit this file.\n# %s\n", strings.Join(command, " "))
	for _, k := range lockKinds {
		if len(b[k.kind]) == 0 {
			continue
		}
		fmt.Fprintf(&s, "\n# %s\n", k.title)
		for _, v := range b[k.kind] {
			fmt.Fprintf(&s, "%s %s\n", k.kind, v)
		}
	}
	_, err := io.WriteString(w, s.String())
	return err
}

// ReadLock reads what WriteLock wrote. A value may end in * to allow everything that starts the same.
func ReadLock(rd io.Reader) (Behaviour, error) {
	b := Behaviour{}
	sc := bufio.NewScanner(rd)
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSpace(sc.Text())
		if line == "" || line[0] == '#' {
			continue
		}
		kind, v, ok := strings.Cut(line, " ")
		if !ok || !slices.ContainsFunc(lockKinds, func(k struct{ kind, title string }) bool { return k.kind == kind }) {
			return nil, fmt.Errorf("line %d is not understood: %q", n, line)
		}
		b[kind] = append(b[kind], strings.TrimSpace(v))
	}
	return b, sc.Err()
}

// New lists what is in now but not allowed by lock, as "host example.com".
func New(lock, now Behaviour) []string {
	out := []string{}
	for _, k := range lockKinds {
		for _, v := range now[k.kind] {
			if !slices.ContainsFunc(lock[k.kind], func(a string) bool {
				pre, wild := strings.CutSuffix(a, "*")
				post, wildHost := strings.CutPrefix(a, "*.")
				return a == v || wild && strings.HasPrefix(v, pre) || wildHost && strings.HasSuffix(v, "."+post)
			}) {
				out = append(out, k.kind+" "+v)
			}
		}
	}
	return out
}
