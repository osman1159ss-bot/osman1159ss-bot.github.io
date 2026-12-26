// Package cal holds a year of contributions and the ways to get one.
package cal

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"math/rand/v2"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/stage"
)

// Day is one square of the graph.
type Day struct {
	Date  string `json:"date"` // 2026-12-31
	Count int    `json:"count"`
	Level int    `json:"level"` // 0 to 4
}

// Calendar is a year of days, oldest first, without gaps.
type Calendar struct {
	User string `json:"user"`
	Days []Day  `json:"days"`
	Made bool   `json:"made,omitempty"` // drawn by hand, so the numbers mean nothing
}

const layout = "2006-01-02"

// Time is the date as a time.
func (d Day) Time() time.Time { t, _ := time.Parse(layout, d.Date); return t }

// Total is the number of contributions.
func (c *Calendar) Total() (n int) {
	for _, d := range c.Days {
		n += d.Count
	}
	return
}

// Streak is the number of days in a row with a contribution up to the last day.
// A last day without one does not end the streak: it is not over yet.
func (c *Calendar) Streak() (n int) {
	for i := len(c.Days) - 1; i >= 0; i-- {
		if c.Days[i].Count == 0 {
			if i == len(c.Days)-1 {
				continue
			}
			break
		}
		n++
	}
	return
}

// Check puts the days in order, makes a whole year of them, and refuses what is not a calendar.
func (c *Calendar) Check() error {
	if len(c.Days) < 7 {
		return errors.New("the calendar has less than a week of days")
	}
	slices.SortFunc(c.Days, func(a, b Day) int {
		if a.Date < b.Date {
			return -1
		} else if a.Date > b.Date {
			return 1
		}
		return 0
	})
	for i, d := range c.Days {
		if _, err := time.Parse(layout, d.Date); err != nil {
			return fmt.Errorf("%q is not a date", d.Date)
		}
		if i > 0 && d.Time().Sub(c.Days[i-1].Time()) != 24*time.Hour {
			return fmt.Errorf("the calendar has a gap before %s", d.Date)
		}
		if d.Level < 0 || d.Level > 4 || d.Count < 0 {
			return fmt.Errorf("%s has level %d and count %d", d.Date, d.Level, d.Count)
		}
	}
	c.trim()
	first, last := c.Days[0].Time(), c.Days[len(c.Days)-1].Time()
	start := last.AddDate(0, 0, -52*7-int(last.Weekday()))
	var before []Day // a short calendar becomes a whole year, so that the graph always has its shape
	for d := start; d.Before(first); d = d.AddDate(0, 0, 1) {
		before = append(before, Day{Date: d.Format(layout)})
	}
	c.Days = append(before, c.Days...)
	return nil
}

// trim keeps at most 53 weeks, as the graph on GitHub does.
func (c *Calendar) trim() {
	for len(c.Days) > 0 {
		first, last := c.Days[0].Time(), c.Days[len(c.Days)-1].Time()
		weeks := int(last.AddDate(0, 0, -int(last.Weekday())).Sub(first.AddDate(0, 0, -int(first.Weekday()))).Hours()/24/7+0.5) + 1
		if weeks <= 53 {
			return
		}
		c.Days = c.Days[1:]
	}
}

// Levels gives every day its shade by comparing it with the other active days.
func (c *Calendar) Levels() {
	var active []int
	for _, d := range c.Days {
		if d.Count > 0 {
			active = append(active, d.Count)
		}
	}
	sort.Ints(active)
	for i, d := range c.Days {
		c.Days[i].Level = 0
		if d.Count > 0 {
			// how many active days have less than this one
			rank := float64(sort.SearchInts(active, d.Count)) / float64(len(active))
			c.Days[i].Level = 1 + min(3, int(rank*4))
		}
	}
}

// FromCounts makes a calendar that ends today from the counts of single days.
func FromCounts(user string, counts map[string]int, today time.Time) *Calendar {
	c := &Calendar{User: user}
	today = time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
	start := today.AddDate(0, 0, -364)
	start = start.AddDate(0, 0, -int(start.Weekday()))
	for d := start; !d.After(today); d = d.AddDate(0, 0, 1) {
		k := d.Format(layout)
		c.Days = append(c.Days, Day{Date: k, Count: counts[k]})
	}
	c.trim()
	c.Levels()
	return c
}

// Demo invents a year that looks like a real one: weekdays, holidays, sprints and quiet weeks.
func Demo(seed uint64, today time.Time) *Calendar {
	r := rand.New(rand.NewPCG(seed, 7))
	counts := map[string]int{}
	mood := 0.7
	for i := 0; i < 400; i++ {
		d := today.AddDate(0, 0, -i)
		mood += (r.Float64() - 0.47) * 0.3
		mood = math.Max(0.2, math.Min(1.15, mood))
		m := mood
		if wd := d.Weekday(); wd == time.Saturday || wd == time.Sunday {
			m *= 0.45
		}
		if r.Float64() < m {
			counts[d.Format(layout)] = 1 + int(r.ExpFloat64()*7*m)
		}
	}
	return FromCounts("demo", counts, today)
}

// Text makes a year that spells a word. There is room for 8 or 9 letters.
func Text(word string, today time.Time) (*Calendar, error) {
	word = strings.ToUpper(strings.TrimSpace(word))
	letters := []rune(word)
	if len(letters) == 0 || 6*len(letters)-1 > 53 {
		return nil, errors.New("the graph has room for 1 to 9 letters")
	}
	c := FromCounts(word, nil, today)
	c.Made = true
	left := (53 - (6*len(letters) - 1)) / 2
	for i, l := range letters {
		rows, ok := stage.Letter(l)
		if !ok {
			return nil, fmt.Errorf("there is no picture of %q", l)
		}
		for y, bits := range rows {
			for x := range 5 {
				if at := (left+6*i+x)*7 + y; bits>>(4-x)&1 == 1 && at < len(c.Days) {
					n := 4 - (x+y+i)%5/4 // a little texture
					c.Days[at].Level, c.Days[at].Count = n, n
				}
			}
		}
	}
	return c, nil
}

// ReadJSON reads a calendar written by this tool.
func ReadJSON(r io.Reader) (*Calendar, error) {
	c := &Calendar{}
	if err := json.NewDecoder(r).Decode(c); err != nil {
		return nil, err
	}
	return c, c.Check()
}
