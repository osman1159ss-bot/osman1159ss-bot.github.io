//go:build js && wasm

// The same shows, in a browser. See index.html.
package main

import (
	"encoding/json"
	"strings"
	"syscall/js"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/cal"
	"github.com/osman1159ss-bot/gridshow/internal/shows"
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

func text(v any) string { b, _ := json.Marshal(v); return string(b) }

func fail(err error) any { return text(map[string]string{"error": err.Error()}) }

// call turns a Go function into one for JavaScript that takes and returns JSON.
func call(f func(in input) (any, error)) js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) (out any) {
		var in input
		if err := json.Unmarshal([]byte(args[0].String()), &in); err != nil {
			return fail(err)
		}
		v, err := f(in)
		if err != nil {
			return fail(err)
		}
		return text(v)
	})
}

type input struct {
	Year  *cal.Calendar
	Show  string
	Theme string
	Dark  bool
	Seed  uint64
	Word  string
	Zoom  float64
}

func (in input) perform() (*stage.Stage, *shows.Show, stage.Theme, error) {
	th, _ := stage.FindTheme(in.Theme, in.Dark)
	if err := in.Year.Check(); err != nil {
		return nil, nil, th, err
	}
	sh := shows.Find(in.Show)
	return shows.Perform(sh, in.Year, in.Seed, sh.Title, shows.Caption(in.Year)), sh, th, nil
}

func main() {
	now := time.Now()
	type item struct{ Name, Title, About string }
	var list []item
	for _, s := range shows.All {
		list = append(list, item{s.Name, s.Title, s.About})
	}
	today, _ := shows.Today("demo", now)
	api := map[string]any{
		"about": text(map[string]any{"shows": list, "themes": stage.Themes(), "today": today.Name}),
		"demo":  call(func(in input) (any, error) { return cal.Demo(in.Seed, now), nil }),
		"word":  call(func(in input) (any, error) { return cal.Text(in.Word, now) }),
		"svg": call(func(in input) (any, error) {
			s, sh, th, err := in.perform()
			if err != nil {
				return nil, err
			}
			return map[string]any{"svg": s.SVG(th, strings.TrimSpace(sh.Title+". "+sh.About)), "seconds": s.Dur}, nil
		}),
		// a still picture, as an array of bytes for a canvas
		"still": js.FuncOf(func(_ js.Value, args []js.Value) any {
			var in input
			if json.Unmarshal([]byte(args[0].String()), &in) != nil {
				return nil
			}
			s, _, th, err := in.perform()
			if err != nil {
				return nil
			}
			im := s.Frame(s.Dur*0.45, in.Zoom, th)
			out := js.Global().Get("Uint8ClampedArray").New(len(im.Pix))
			js.CopyBytesToJS(out, im.Pix)
			return out
		}),
	}
	js.Global().Set("gridshow", js.ValueOf(api))
	select {}
}
