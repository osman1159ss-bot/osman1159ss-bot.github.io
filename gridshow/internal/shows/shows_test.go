package shows

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/cal"
	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

var day = time.Date(2026, 12, 23, 0, 0, 0, 0, time.UTC)

// years are the kinds of people there are.
func years() map[string]*cal.Calendar {
	full, one, few := map[string]int{}, map[string]int{}, map[string]int{}
	for i := 0; i < 400; i++ {
		full[day.AddDate(0, 0, -i).Format("2006-01-02")] = 1 + i*7919%40
	}
	one[day.AddDate(0, 0, -100).Format("2006-01-02")] = 1
	for _, i := range []int{0, 3, 4, 50, 200} {
		few[day.AddDate(0, 0, -i).Format("2006-01-02")] = i + 1
	}
	week := &cal.Calendar{User: "week", Days: cal.Demo(3, day).Days[360:]}
	week.Check()
	return map[string]*cal.Calendar{
		"usual": cal.Demo(3, day), "other": cal.Demo(99, day.AddDate(0, 0, 3)), "empty": cal.FromCounts("new", nil, day),
		"one": cal.FromCounts("one", one, day), "few": cal.FromCounts("few", few, day), "full": cal.FromCounts("full", full, day),
		"week": week,
	}
}

var percent = regexp.MustCompile(`(?:([\d.]+)%|(to))[,{]`)

func TestEveryShow(t *testing.T) {
	light, _ := stage.FindTheme("github", false)
	seeds := uint64(4)
	if testing.Short() {
		seeds = 1
	}
	for who, c := range years() {
		for _, sh := range All {
			t.Run(sh.Name+"/"+who, func(t *testing.T) {
				t.Parallel()
				for seed := uint64(0); seed < seeds; seed++ {
					s := Perform(sh, c, seed, sh.Title, Caption(c))
					if s.Dur < 5 || s.Dur > 36 {
						t.Errorf("seed %d takes %.1f s", seed, s.Dur)
					}
					svg := s.SVG(light, "a <label>")
					if again := Perform(sh, c, seed, sh.Title, Caption(c)).SVG(light, "a <label>"); again != svg {
						t.Fatal("the same seed gave another performance")
					}
					if len(svg) > 1300<<10 {
						t.Errorf("seed %d: %d KB", seed, len(svg)/1024)
					}
					if strings.Contains(svg, "NaN") || strings.Contains(svg, "Inf") {
						t.Fatal("not a number in the picture")
					}
					for d := xml.NewDecoder(strings.NewReader(svg)); ; {
						if _, err := d.Token(); err == io.EOF {
							break
						} else if err != nil {
							t.Fatal(err)
						}
					}
					for _, l := range strings.Split(svg, "\n") {
						if !strings.HasPrefix(l, "@keyframes") {
							continue
						}
						before := -1.0
						for _, m := range percent.FindAllStringSubmatch(l[strings.IndexByte(l, '{')+1:], -1) {
							v := 100.0
							if m[1] != "" {
								v, _ = strconv.ParseFloat(m[1], 64)
							}
							if v <= before {
								t.Fatalf("the moments are out of order: %.300s", l)
							}
							before = v
						}
						if before != 100 {
							t.Fatalf("no end: %.300s", l)
						}
					}
					// the graph is whole at the beginning and at the end, so nobody sees where it repeats
					a, z := s.Frame(0, 0.5, light), s.Frame(s.Dur, 0.5, light)
					if !bytes.Equal(a.Pix, z.Pix) {
						t.Errorf("seed %d does not end as it began", seed)
					}
					rest := s.Frame(s.Dur-1.2, 0.5, light)
					if !bytes.Equal(a.Pix, rest.Pix) {
						t.Errorf("seed %d leaves no moment to look at the graph", seed)
					}
				}
			})
		}
	}
}

func TestProgramme(t *testing.T) {
	names := map[string]bool{}
	for _, s := range All {
		if names[s.Name] || s.Title == "" || s.About == "" || s.Play == nil || Find(s.Name) != s {
			t.Errorf("something is wrong with %q", s.Name)
		}
		names[s.Name] = true
	}
	start := time.Unix(86400*int64(len(All))*1000, 0).UTC()
	different := map[string]bool{}
	for u := 0; u < 20; u++ {
		user, last, order := fmt.Sprint("user", u), "", ""
		seen := map[string]int{}
		for i := 0; i < 10*len(All); i++ {
			d := start.AddDate(0, 0, i)
			sh, _ := Today(user, d)
			if k := d.Format("01-02"); k == "12-31" || k == "01-01" {
				if sh.Name != "fireworks" {
					t.Error("no fireworks on", d)
				}
				last = ""
				seen = nil
				continue
			}
			if i%len(All) == 0 {
				if seen != nil && i > 0 && len(seen) != len(All) {
					t.Errorf("%s saw %d of %d shows in a round", user, len(seen), len(All))
				}
				seen = map[string]int{}
			}
			if seen != nil {
				seen[sh.Name]++
			}
			if sh.Name == last {
				t.Errorf("%s sees %s twice in a row", user, last)
			}
			last = sh.Name
			if i < len(All) {
				order += last + " "
			}
		}
		different[order] = true
		a, s1 := Today(user, start)
		b, s2 := Today(strings.ToUpper(user), start.Add(23*time.Hour))
		if a != b || s1 != s2 {
			t.Error("the show changes during the day, or with the case of the name")
		}
	}
	if len(different) != 20 {
		t.Error("people share an order")
	}
}

func TestCaption(t *testing.T) {
	c := cal.FromCounts("x", map[string]int{"2026-12-22": 1200, "2026-12-21": 34, "2026-12-20": 1}, day)
	if got := Caption(c); got != "1,235 CONTRIBUTIONS  -  3 DAYS IN A ROW" {
		t.Error(got)
	}
	if got := Caption(cal.FromCounts("x", map[string]int{"2026-12-22": 1}, day)); got != "1 CONTRIBUTION" {
		t.Error(got)
	}
}
