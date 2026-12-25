// Package render writes a recording for people: a page, a terminal summary, a picture, or Markdown.
package render

import (
	"bytes"
	"compress/gzip"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"io"
	"math"
	"sort"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

//go:embed report.html
var page string

const maxFiles = 40000

type pageProc struct {
	*model.Proc
	Name   string `json:"name"`
	Detail string `json:"detail,omitempty"`
}

type pageData struct {
	*model.Run
	Procs    []pageProc     `json:"procs"`
	Files    [][]any        `json:"files"`
	Hidden   int            `json:"hiddenFiles,omitempty"`
	Title    string         `json:"title"`
	Path     []analyze.Step `json:"path"`
	Uses     []analyze.Use  `json:"uses"`
	Totals   analyze.Totals `json:"totals"`
	Insights []string       `json:"insights"`
}

// HTML writes the interactive report as one file that needs nothing else.
func HTML(w io.Writer, run *model.Run) error {
	d := pageData{Run: run, Title: commandLine(run), Path: analyze.CriticalPath(run), Totals: analyze.Sum(run), Procs: []pageProc{}, Files: [][]any{}}
	if d.Path == nil {
		d.Path = []analyze.Step{}
	}
	d.Uses = analyze.Uses(run, d.Path)
	d.Insights = analyze.Insights(run, d.Uses, d.Totals)
	for _, p := range run.Procs {
		d.Procs = append(d.Procs, pageProc{p, analyze.Program(p), analyze.Detail(p)})
	}
	files := append([]*model.File{}, run.Files...)
	if len(files) > maxFiles {
		sort.Slice(files, func(i, j int) bool { return files[i].Size > files[j].Size })
		d.Hidden, files = len(files)-maxFiles, files[:maxFiles]
	}
	sort.Slice(files, func(i, j int) bool { return files[i].Path < files[j].Path })
	kinds := map[string]int{model.Created: 0, model.Modified: 1, model.Deleted: 2, model.Temp: 3}
	prev := []uint16(nil)
	for _, f := range files {
		// the page counts in UTF-16, so the shared prefix is measured that way too
		cur := utf16s(f.Path)
		n := 0
		for n < len(prev) && n < len(cur) && prev[n] == cur[n] {
			n++
		}
		if n > 0 && cur[n-1] >= 0xD800 && cur[n-1] < 0xDC00 {
			n--
		}
		dir := 0
		if f.Dir {
			dir = 1
		}
		d.Files = append(d.Files, []any{n, fromUTF16(cur[n:]), kinds[f.Kind], f.Size, f.Was, f.Proc, math.Round(f.T*10) / 10, dir})
		prev = cur
	}
	var buf bytes.Buffer
	b64 := base64.NewEncoder(base64.StdEncoding, &buf)
	gz, _ := gzip.NewWriterLevel(b64, 6)
	if err := json.NewEncoder(gz).Encode(d); err != nil {
		return err
	}
	gz.Close()
	b64.Close()
	a, b, _ := strings.Cut(page, "{{DATA}}")
	for _, part := range []string{a, buf.String(), b} {
		if _, err := io.WriteString(w, part); err != nil {
			return err
		}
	}
	return nil
}
