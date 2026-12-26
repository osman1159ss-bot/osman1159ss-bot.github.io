package cal

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"
)

var today = time.Date(2026, 12, 23, 15, 0, 0, 0, time.UTC) // a Wednesday

func TestFromCounts(t *testing.T) {
	c := FromCounts("x", map[string]int{"2026-12-23": 1, "2026-12-22": 2, "2026-12-21": 3, "2026-12-20": 40, "2020-01-01": 9}, today)
	if err := c.Check(); err != nil {
		t.Fatal(err)
	}
	if n := len(c.Days); n != 52*7+4 || c.Days[0].Time().Weekday() != time.Sunday || c.Days[n-1].Date != "2026-12-23" {
		t.Errorf("%d days from %s to %s", n, c.Days[0].Date, c.Days[n-1].Date)
	}
	n := len(c.Days)
	for i, want := range []int{4, 3, 2, 1} {
		if c.Days[n-4+i].Level != want {
			t.Errorf("%+v should have level %d", c.Days[n-4+i], want)
		}
	}
	if c.Total() != 46 || c.Streak() != 4 {
		t.Error(c.Total(), c.Streak())
	}
	for i := 0; i < 800; i++ { // any day of the week, leap days too
		d := time.Date(2027, 6, 1, 0, 0, 0, 0, time.UTC).AddDate(0, 0, i)
		c := Demo(1, d)
		if err := c.Check(); err != nil || len(c.Days) != 52*7+1+int(d.Weekday()) {
			t.Fatal(d, len(c.Days), err)
		}
	}
}

func TestStreak(t *testing.T) {
	c := FromCounts("x", map[string]int{"2026-12-22": 1, "2026-12-21": 1, "2026-12-19": 1}, today)
	if c.Streak() != 2 { // today is not over
		t.Error(c.Streak())
	}
	if n := FromCounts("x", nil, today).Streak(); n != 0 {
		t.Error(n)
	}
}

func TestCheck(t *testing.T) {
	for name, text := range map[string]string{
		"gap":   `{"days":[{"date":"2026-01-01"},{"date":"2026-01-02"},{"date":"2026-01-03"},{"date":"2026-01-04"},{"date":"2026-01-06"},{"date":"2026-01-07"},{"date":"2026-01-08"}]}`,
		"short": `{"days":[{"date":"2026-01-01"}]}`,
		"date":  `{"days":[{"date":"a"},{"date":"b"},{"date":"c"},{"date":"d"},{"date":"e"},{"date":"f"},{"date":"g"}]}`,
		"text":  `hello`,
	} {
		if _, err := ReadJSON(strings.NewReader(text)); err == nil {
			t.Error(name, "was accepted")
		}
	}
	c := Demo(5, today)
	b, _ := json.Marshal(c)
	b = []byte(strings.Replace(string(b), `"level":0`, `"level":9`, 1))
	if _, err := ReadJSON(strings.NewReader(string(b))); err == nil {
		t.Error("level 9 was accepted")
	}
}

// page is what github.com/users/NAME/contributions looks like.
func page(c *Calendar) string {
	var cells, tips strings.Builder
	for i, d := range c.Days {
		id := fmt.Sprintf("contribution-day-component-%d-%d", i%7, i/7)
		fmt.Fprintf(&cells, `<td tabindex="0" data-ix="%d" aria-selected="false" aria-describedby="g" style="width: 10px" data-date="%s" id="%s" data-level="%d" role="gridcell" data-view-component="true" class="ContributionCalendar-day"></td>`+"\n", i/7, d.Date, id, d.Level)
		n := "No contributions"
		if d.Count == 1 {
			n = "1 contribution"
		} else if d.Count > 1 {
			n = fmt.Sprintf("%d,%03d contributions", d.Count/1000, d.Count%1000)
			if d.Count < 1000 {
				n = fmt.Sprint(d.Count, " contributions")
			}
		}
		fmt.Fprintf(&tips, `<tool-tip id="tooltip-%d" for="%s" popover="manual" data-direction="n" class="sr-only position-absolute">%s on %s.</tool-tip>`+"\n", i, id, n, d.Date)
	}
	return `<table><tr><td class="ContributionCalendar-label"><span>Mon</span></td>` + cells.String() + "</tr></table>" + tips.String()
}

func TestGitHub(t *testing.T) {
	want := Demo(8, today)
	want.Days[200].Count = 1234
	want.Days[200].Level = 4
	calls := 0
	var apiAnswer func(w http.ResponseWriter)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if strings.Contains(r.Header.Get("User-Agent"), "@") {
			t.Error("the user agent has an address")
		}
		switch r.URL.Path {
		case "/graphql":
			if r.Header.Get("Authorization") != "Bearer secret" {
				t.Error("no token")
			}
			apiAnswer(w)
		case "/users/Someone/contributions":
			if r.Header.Get("Authorization") != "" {
				t.Error("the token went to the page")
			}
			fmt.Fprint(w, page(want))
		case "/users/empty/contributions":
			fmt.Fprint(w, "<html>")
		case "/users/busy/contributions":
			if calls < 2 {
				w.WriteHeader(502)
				return
			}
			fmt.Fprint(w, page(want))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	levels := []string{"NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"}
	good := func(w http.ResponseWriter) {
		type m = map[string]any
		var weeks []any
		var days []any
		for i, d := range want.Days {
			days = append(days, m{"date": d.Date, "contributionCount": d.Count, "contributionLevel": levels[d.Level]})
			if i%7 == 6 || i == len(want.Days)-1 {
				weeks = append(weeks, m{"contributionDays": days})
				days = nil
			}
		}
		json.NewEncoder(w).Encode(m{"data": m{"user": m{"login": "Someone", "contributionsCollection": m{"contributionCalendar": m{"weeks": weeks}}}}})
	}
	same := func(c *Calendar, err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
		if fmt.Sprint(c.Days) != fmt.Sprint(want.Days) {
			t.Error("the days are not the same")
		}
	}
	ctx := context.Background()
	same(GitHub{Site: srv.URL}.Get(ctx, "Someone"))
	apiAnswer = good
	same(GitHub{Site: "http://127.0.0.1:1", API: srv.URL + "/graphql", Token: "secret"}.Get(ctx, "someone"))
	apiAnswer = func(w http.ResponseWriter) { w.WriteHeader(403) } // then the page is asked
	same(GitHub{Site: srv.URL, API: srv.URL + "/graphql", Token: "secret"}.Get(ctx, "Someone"))
	calls = 0
	same(GitHub{Site: srv.URL}.Get(ctx, "busy"))
	apiAnswer = func(w http.ResponseWriter) {
		fmt.Fprint(w, `{"data":{"user":null},"errors":[{"type":"NOT_FOUND","message":"Could not resolve to a User"}]}`)
	}
	if _, err := (GitHub{Site: srv.URL, API: srv.URL + "/graphql", Token: "secret"}).Get(ctx, "nobody"); !errors.Is(err, ErrNoUser) {
		t.Error(err)
	}
	if _, err := (GitHub{Site: srv.URL}).Get(ctx, "nobody"); !errors.Is(err, ErrNoUser) {
		t.Error(err)
	}
	for _, bad := range []string{"", "a/b", "../x", "-x", "a b", strings.Repeat("a", 40)} {
		calls = 0
		if _, err := (GitHub{Site: srv.URL}).Get(ctx, bad); err == nil || calls > 0 {
			t.Errorf("%q was asked for", bad)
		}
	}
	if _, err := parsePage("x", "<html>"); err == nil {
		t.Error("a page without a graph was accepted")
	}
}

func TestGit(t *testing.T) {
	dir := t.TempDir()
	git := func(date, author string, args ...string) {
		t.Helper()
		c := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=" + author, "-c", "user.email=" + author + "@example.com", "-c", "commit.gpgsign=false"}, args...)...)
		c.Env = append(os.Environ(), "GIT_AUTHOR_DATE="+date, "GIT_COMMITTER_DATE="+date)
		if out, err := c.CombinedOutput(); err != nil {
			t.Fatal(err, string(out))
		}
	}
	git("", "a", "init", "-q")
	for i, d := range []string{"2026-12-01T23:30:00+0900", "2026-12-01T10:00:00+0000", "2026-12-05T10:00:00+0000"} {
		git(d, []string{"ann", "ann", "bob"}[i], "commit", "-q", "--allow-empty", "-m", "x")
	}
	all, err := Git(dir, "", today)
	if err != nil {
		t.Fatal(err)
	}
	ann, _ := Git(dir, "ann@example.com", today)
	if all.Total() != 3 || ann.Total() != 2 {
		t.Error(all.Total(), ann.Total())
	}
	for _, d := range ann.Days {
		if d.Date == "2026-12-01" && d.Count != 2 {
			t.Error(d)
		}
	}
	if ann.User != "" {
		t.Error("the address is in the data")
	}
	if _, err := Git(t.TempDir(), "", today); err == nil {
		t.Error("a folder without a repository was accepted")
	}
}

func TestText(t *testing.T) {
	for i := range 7 {
		c, err := Text("hi there", today.AddDate(0, 0, i))
		if err != nil || c.Check() != nil {
			t.Fatal(err, c.Check())
		}
		var rows [7]string
		for k, d := range c.Days {
			rows[k%7] += string(" .."[min(2, d.Level)])
		}
		if want := "   .   .  ...        ..... .   . ..... ....  ....."; !strings.HasPrefix(rows[0], want) {
			t.Errorf("%q", rows[0])
		}
	}
	for _, bad := range []string{"", "  ", "0123456789", "\u0639"} {
		if _, err := Text(bad, today); err == nil {
			t.Errorf("%q was accepted", bad)
		}
	}
}
