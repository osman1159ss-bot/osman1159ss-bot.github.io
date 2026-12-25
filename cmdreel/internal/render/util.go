package render

import (
	"strings"
	"unicode/utf16"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

func utf16s(s string) []uint16    { return utf16.Encode([]rune(s)) }
func fromUTF16(u []uint16) string { return string(utf16.Decode(u)) }

func commandLine(run *model.Run) string { return analyze.Title(run.Command) }

func clip(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return s
}

func fileLine(t analyze.Totals) string {
	var p []string
	for _, x := range []struct {
		n int
		s string
	}{{t.Created, "created"}, {t.Modified, "changed"}, {t.Deleted, "deleted"}, {t.Temp, "temporary"}} {
		if x.n > 0 {
			p = append(p, analyze.Count(x.n, x.s, x.s))
		}
	}
	if len(p) == 0 {
		return "none changed"
	}
	s := strings.Join(p, ", ")
	if t.Bytes > 0 {
		s += " (" + analyze.Bytes(t.Bytes) + ")"
	}
	return s
}
