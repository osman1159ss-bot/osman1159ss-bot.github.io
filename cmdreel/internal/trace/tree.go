package trace

import (
	"os"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// tree remembers, for every path the command changed, what was there before.
// Comparing that with what is there at the end gives the net effect.
type tree struct{ root *node }

type node struct {
	kids map[string]*node
	st   *state
}

type state struct {
	before  bool // existed when first touched
	dir     bool
	size    int64
	mtime   int64
	existed bool // existed at some moment during the run
	proc    int
	t       float64
}

func newTree() *tree { return &tree{root: &node{}} }

func split(path string) []string {
	return strings.Split(strings.Trim(path, "/"), "/")
}

func (tr *tree) at(path string, create bool) *node {
	n := tr.root
	for _, part := range split(path) {
		k := n.kids[part]
		if k == nil {
			if !create {
				return nil
			}
			k = &node{}
			if n.kids == nil {
				n.kids = map[string]*node{}
			}
			n.kids[part] = k
		}
		n = k
	}
	return n
}

// touch must be called before the change happens.
func (tr *tree) touch(path string) *state {
	n := tr.at(path, true)
	if n.st == nil {
		n.st = &state{proc: -1}
		if fi, err := os.Lstat(path); err == nil {
			n.st.before, n.st.existed = true, true
			n.st.dir, n.st.size, n.st.mtime = fi.IsDir(), fi.Size(), fi.ModTime().UnixNano()
		}
	}
	return n.st
}

// rename moves what is known about from (and everything below it) to to.
func (tr *tree) rename(from, to string, proc int, t float64) {
	if from == to {
		return
	}
	src, dst := tr.at(from, false), tr.at(to, true)
	if src == nil || dst.st == nil {
		return
	}
	moved := &node{kids: src.kids, st: &state{existed: true, proc: proc, t: t, dir: src.st != nil && src.st.dir}}
	src.kids = tombstones(moved)
	if moved.kids != nil {
		if dst.kids == nil {
			dst.kids = map[string]*node{}
		}
		for k, v := range moved.kids {
			if old := dst.kids[k]; old != nil && old.st != nil && v.st != nil {
				v.st.before, v.st.size, v.st.mtime = old.st.before, old.st.size, old.st.mtime
			}
			dst.kids[k] = v
		}
	}
	dst.st.existed, dst.st.proc, dst.st.t = true, proc, t
	dst.st.dir = dst.st.dir || moved.st.dir
}

// tombstones empties the "before" of a moved subtree and returns a copy that keeps it at the old place.
func tombstones(n *node) map[string]*node {
	var out map[string]*node
	for k, v := range n.kids {
		c := &node{kids: tombstones(v)}
		if v.st != nil && v.st.before {
			s := *v.st
			c.st = &s
		}
		if v.st != nil {
			v.st.before, v.st.existed = false, true
		}
		if c.st != nil || c.kids != nil {
			if out == nil {
				out = map[string]*node{}
			}
			out[k] = c
		}
	}
	return out
}

// result compares before and after for every touched path.
func (tr *tree) result() []*model.File {
	var out []*model.File
	var walk func(n *node, path string)
	walk = func(n *node, path string) {
		if n.st != nil && path != "" {
			if f := n.st.outcome(path); f != nil {
				out = append(out, f)
			}
		}
		for k, v := range n.kids {
			walk(v, path+"/"+k)
		}
	}
	walk(tr.root, "")
	return out
}

func (s *state) outcome(path string) *model.File {
	f := &model.File{Path: path, Dir: s.dir, Proc: s.proc, T: s.t}
	fi, err := os.Lstat(path)
	now := err == nil
	if now {
		f.Dir, f.Size = fi.IsDir(), fi.Size()
		if f.Dir {
			f.Size = 0
		}
	}
	switch {
	case !s.before && now && s.existed:
		f.Kind = model.Created
	case !s.before && s.existed:
		f.Kind = model.Temp
	case s.before && !now:
		f.Kind, f.Was = model.Deleted, s.size
	case s.before && now && !f.Dir && (s.size != fi.Size() || s.mtime != fi.ModTime().UnixNano()):
		f.Kind, f.Was = model.Modified, s.size
	default:
		return nil
	}
	if f.Dir {
		f.Was = 0
	}
	return f
}
