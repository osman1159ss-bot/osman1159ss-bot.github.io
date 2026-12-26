// Command gridshow lets a contribution graph perform. Every day it is a different show.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/osman1159ss-bot/gridshow/internal/cal"
	"github.com/osman1159ss-bot/gridshow/internal/shows"
	"github.com/osman1159ss-bot/gridshow/internal/stage"
	"golang.org/x/term"
)

var version = "dev"

const usage = `gridshow - your contribution graph puts on a different show every day

  gridshow                      play today's show for the git repository you are in
  gridshow USER                 play it for a GitHub user
  gridshow USER -o show.svg     write it to a file: .svg .gif .png .json
  gridshow --text HELLO         play it with a word
  gridshow demo                 play it for a year that is made up
  gridshow list                 all the shows
  gridshow init                 put it on your GitHub profile, new every morning

Options:
  -s, --show NAME      this show, or "random" (default: the show of the day)
  -t, --theme NAME     %s
  -o, --output FILE    write a file; can be repeated. NAME-dark.svg is drawn for dark pages
      --dark, --light  choose the background
      --author NAME    only the commits of this author (default: you; "" is everybody)
      --from FILE      take the year from a .json file
      --date DAY       pretend that it is this day, such as 2027-01-01
      --seed N         another run of the same show
      --size N         width of a .gif or .png in pixels (default 820)
      --fps N          frames per second of a .gif (default 20)
      --at SECONDS     the moment that a .png shows (default: in the middle)
      --once           play it one time and stop
`

type files []string

func (f *files) String() string     { return strings.Join(*f, " ") }
func (f *files) Set(v string) error { *f = append(*f, v); return nil }

type options struct {
	show, theme, author, from, date, text string
	dark, light, once                     bool
	out                                   files
	seed                                  uint64
	size                                  int
	fps, at                               float64
	user                                  string
}

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return
		}
		fmt.Fprintln(os.Stderr, "gridshow:", err)
		os.Exit(1)
	}
}

func run(args []string, w io.Writer) error {
	var o options
	fs := flag.NewFlagSet("gridshow", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	help := func() { fmt.Fprintf(w, usage, strings.Join(stage.Themes(), ", ")) }
	fs.Usage = func() {}
	for _, n := range []string{"s", "show"} {
		fs.StringVar(&o.show, n, "", "")
	}
	for _, n := range []string{"t", "theme"} {
		fs.StringVar(&o.theme, n, "github", "")
	}
	for _, n := range []string{"o", "output"} {
		fs.Var(&o.out, n, "")
	}
	fs.StringVar(&o.author, "author", "\x00", "")
	fs.StringVar(&o.from, "from", "", "")
	fs.StringVar(&o.date, "date", "", "")
	fs.StringVar(&o.text, "text", "", "")
	fs.BoolVar(&o.dark, "dark", false, "")
	fs.BoolVar(&o.light, "light", false, "")
	fs.BoolVar(&o.once, "once", false, "")
	fs.Uint64Var(&o.seed, "seed", 0, "")
	fs.IntVar(&o.size, "size", 820, "")
	fs.Float64Var(&o.fps, "fps", 20, "")
	fs.Float64Var(&o.at, "at", -1, "")
	ver := fs.Bool("version", false, "")
	readme := fs.Bool("readme", false, "")
	var words []string
	for rest := args; ; { // options may also come after the name
		if err := fs.Parse(rest); err != nil {
			if errors.Is(err, flag.ErrHelp) {
				help()
				return nil
			}
			return fmt.Errorf("%w (gridshow --help lists the options)", err)
		}
		if fs.NArg() == 0 {
			break
		}
		words = append(words, fs.Arg(0))
		rest = fs.Args()[1:]
	}
	if *ver {
		fmt.Fprintln(w, "gridshow", version)
		return nil
	}
	if len(words) > 1 {
		return fmt.Errorf("one name at a time, please: %s", strings.Join(words, " "))
	}
	if len(words) == 1 {
		o.user = strings.TrimPrefix(words[0], "@")
	}
	switch o.user {
	case "help":
		help()
		return nil
	case "list":
		for _, s := range shows.All {
			fmt.Fprintf(w, "  %-11s %s\n", s.Name, s.About)
		}
		return nil
	case "init":
		return setup(w, ".", *readme)
	}
	return play(o, w)
}

func play(o options, w io.Writer) error {
	th, ok := stage.FindTheme(o.theme, false)
	if !ok {
		return fmt.Errorf("there is no theme %q; there is %s", o.theme, strings.Join(stage.Themes(), ", "))
	}
	if o.size < 100 || o.size > 4000 {
		return errors.New("--size goes from 100 to 4000")
	}
	if o.fps < 1 || o.fps > 50 {
		return errors.New("--fps goes from 1 to 50")
	}
	for _, f := range o.out {
		switch filepath.Ext(f) {
		case ".svg", ".gif", ".png", ".json":
		default:
			return fmt.Errorf("%s: only .svg, .gif, .png and .json can be written", f)
		}
	}
	today := time.Now()
	if o.date != "" {
		var err error
		if today, err = time.Parse("2006-01-02", o.date); err != nil {
			return fmt.Errorf("%q is not a day; write it like 2027-01-01", o.date)
		}
	}
	c, err := year(o, today)
	if err != nil {
		return err
	}
	who := c.User
	if who == "" {
		who = "everybody"
	}
	sh, seed := shows.Today(who, today)
	title := "Today: " + sh.Title
	switch o.show {
	case "", "today":
	case "random":
		sh = shows.All[int(time.Now().UnixNano()/1000)%len(shows.All)]
		seed = uint64(time.Now().UnixNano())
		title = sh.Title
	default:
		if sh = shows.Find(o.show); sh == nil {
			return fmt.Errorf("there is no show %q; gridshow list has them all", o.show)
		}
		title = sh.Title
	}
	seed += o.seed
	s := shows.Perform(sh, c, seed, title, shows.Caption(c))
	for _, f := range o.out {
		dark := !o.light && (o.dark || strings.Contains(strings.ToLower(filepath.Base(f)), "dark"))
		th, _ = stage.FindTheme(o.theme, dark)
		if err := save(f, s, c, th, sh, o); err != nil {
			return err
		}
	}
	if len(o.out) > 0 {
		fmt.Fprintf(w, "%s: %s\n", sh.Title, strings.Join(o.out, " "))
		return nil
	}
	th, _ = stage.FindTheme(o.theme, !o.light)
	f, isFile := w.(*os.File)
	if !isFile || !term.IsTerminal(int(f.Fd())) {
		return errors.New("this is not a terminal; write a file with -o show.svg")
	}
	return perform(f, s, th, strings.TrimSpace(title+"   "+strings.ToLower(shows.Caption(c))), o.once)
}

// year finds the calendar that was asked for.
func year(o options, today time.Time) (*cal.Calendar, error) {
	switch {
	case o.text != "":
		return cal.Text(o.text, today)
	case o.from != "":
		f, err := os.Open(o.from)
		if err != nil {
			return nil, err
		}
		defer f.Close()
		c, err := cal.ReadJSON(f)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", o.from, err)
		}
		if o.user != "" {
			c.User = o.user
		}
		return c, nil
	case o.user == "demo":
		return cal.Demo(3, today), nil
	case o.user != "":
		token := os.Getenv("GITHUB_TOKEN")
		if token == "" {
			token = os.Getenv("GH_TOKEN")
		}
		return cal.GitHub{Token: token, API: os.Getenv("GITHUB_GRAPHQL_URL"), Site: os.Getenv("GITHUB_SERVER_URL")}.Get(context.Background(), o.user)
	}
	author := o.author
	if author == "\x00" {
		out, _ := exec.Command("git", "config", "user.email").Output()
		author = strings.TrimSpace(string(out))
	}
	c, err := cal.Git(".", author, today)
	if err != nil {
		return nil, fmt.Errorf("%w\nName a GitHub user (gridshow torvalds), or try gridshow demo", err)
	}
	if c.Total() == 0 && o.author == "\x00" { // a repository of others
		c, err = cal.Git(".", "", today)
	}
	return c, err
}

func save(name string, s *stage.Stage, c *cal.Calendar, th stage.Theme, sh *shows.Show, o options) error {
	f, err := os.Create(name)
	if err != nil {
		return err
	}
	zoom := float64(o.size) / s.W
	switch filepath.Ext(name) {
	case ".svg":
		label := strings.TrimSpace(fmt.Sprintf("%s. %s %s", sh.Title, sh.About, strings.ToLower(shows.Caption(c))))
		_, err = io.WriteString(f, s.SVG(th, label))
	case ".gif":
		err = s.GIF(f, zoom, o.fps, th)
	case ".png":
		at := o.at
		if at < 0 {
			at = s.Dur * 0.45
		}
		err = s.PNG(f, at, zoom, th)
	case ".json":
		e := json.NewEncoder(f)
		e.SetIndent("", " ")
		err = e.Encode(c)
	}
	return errors.Join(err, f.Close())
}

// perform plays in the terminal until a key is pressed.
func perform(f *os.File, s *stage.Stage, th stage.Theme, title string, once bool) error {
	restore := prepare(f)
	defer restore()
	full := strings.Contains(os.Getenv("COLORTERM"), "truecolor") || strings.Contains(os.Getenv("COLORTERM"), "24bit") || os.Getenv("WT_SESSION") != ""
	stop := make(chan struct{})
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	if in := int(os.Stdin.Fd()); term.IsTerminal(in) {
		if old, err := term.MakeRaw(in); err == nil {
			defer term.Restore(in, old)
			go func() {
				var b [1]byte
				os.Stdin.Read(b[:])
				close(stop)
			}()
		}
	}
	fmt.Fprint(f, "\x1b[?25l")
	defer fmt.Fprint(f, "\x1b[0m\x1b[?25h\r\n")
	const high = 200 // the rest of the stage has the captions
	begin := time.Now()
	lines, wide := 0, 0
	tick := time.NewTicker(time.Second / 24)
	defer tick.Stop()
	for {
		cols, rows, err := term.GetSize(int(f.Fd()))
		if err != nil || cols < 20 {
			cols, rows = 80, 24
		}
		cols = min(cols, int(2*float64(rows-3)/high*s.W), 240) // it has to fit in height, too
		t := time.Since(begin).Seconds()
		if once && t > s.Dur {
			return nil
		}
		for t > s.Dur {
			t -= s.Dur
		}
		pic := s.Blocks(t, cols, high, th, full)
		out := ""
		if lines > 0 {
			out = fmt.Sprintf("\r\x1b[%dA", lines)
			if cols != wide {
				out += "\x1b[J"
			}
		}
		line := []rune("  " + title)
		if len(line) > cols {
			line = line[:cols]
		}
		// written at once, so that nobody sees half a picture
		fmt.Fprint(f, "\x1b[?2026h"+out+strings.ReplaceAll(pic, "\n", "\r\n")+"\x1b[1m"+string(line)+"\x1b[0m\x1b[K\x1b[?2026l")
		lines, wide = strings.Count(pic, "\n"), cols
		select {
		case <-stop:
			return nil
		case <-ctx.Done():
			return nil
		case <-tick.C:
		}
	}
}

/* ------------------------------------------------------------- init */

var remote = regexp.MustCompile(`github\.com[:/]([A-Za-z0-9-]+)/([A-Za-z0-9._-]+?)(?:\.git)?/?$`)

const workflow = `# Draws a new show from the contribution graph every morning. https://github.com/osman1159ss-bot/gridshow
name: gridshow
on:
  schedule: [{ cron: "%d %d * * *" }]
  workflow_dispatch:
permissions: { contents: write }
jobs:
  show:
    runs-on: ubuntu-latest
    steps:
      - uses: osman1159ss-bot/gridshow@v0
`

func snippet(user, repo string) string {
	base := "https://raw.githubusercontent.com/" + user + "/" + repo + "/gridshow/gridshow"
	return `<!-- gridshow -->
<a href="https://github.com/osman1159ss-bot/gridshow">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="` + base + `-dark.svg">
    <img alt="My contribution graph puts on a different show every day" src="` + base + `.svg" width="100%">
  </picture>
</a>
<!-- /gridshow -->
`
}

func setup(w io.Writer, dir string, readme bool) error {
	out, err := exec.Command("git", "-C", dir, "remote", "get-url", "origin").Output()
	m := remote.FindStringSubmatch(strings.TrimSpace(string(out)))
	if err != nil || m == nil {
		return errors.New("init needs a git repository that is on GitHub. For your profile, that is the repository with the same name as you: github.com/new, then clone it")
	}
	top, err := exec.Command("git", "-C", dir, "rev-parse", "--show-toplevel").Output()
	if err != nil {
		return err
	}
	root, user, repo := strings.TrimSpace(string(top)), m[1], m[2]
	file := filepath.Join(root, ".github", "workflows", "gridshow.yml")
	if _, err := os.Stat(file); err == nil {
		fmt.Fprintln(w, "There is already a", ".github/workflows/gridshow.yml. It was not changed.")
	} else {
		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			return err
		}
		// everybody gets a minute of their own, away from the full hour when GitHub is busy
		n := 0
		for _, c := range user {
			n = n*31 + int(c)
			n %= 9973
		}
		if err := os.WriteFile(file, fmt.Appendf(nil, workflow, 3+n%54, n%6), 0o644); err != nil {
			return err
		}
		fmt.Fprintln(w, "Wrote .github/workflows/gridshow.yml")
	}
	text := snippet(user, repo)
	path := filepath.Join(root, "README.md")
	if readme {
		old, err := os.ReadFile(path)
		if err != nil && !os.IsNotExist(err) {
			return err
		}
		if strings.Contains(string(old), "<!-- gridshow -->") {
			fmt.Fprintln(w, "README.md already has the show.")
		} else {
			if len(old) > 0 {
				text = "\n" + text
			}
			if len(old) > 0 && !strings.HasSuffix(string(old), "\n") {
				text = "\n" + text
			}
			if err := os.WriteFile(path, append(old, text...), 0o644); err != nil {
				return err
			}
			fmt.Fprintln(w, "Added the show to the end of README.md")
		}
	} else {
		fmt.Fprintf(w, "\nPut this in README.md where you want the show (or run gridshow init --readme):\n\n%s", text)
	}
	fmt.Fprintf(w, "\nCommit and push. Then start the first show:\n  https://github.com/%s/%s/actions/workflows/gridshow.yml  ->  Run workflow\n", user, repo)
	if !strings.EqualFold(user, repo) {
		fmt.Fprintf(w, "\nThis is not your profile repository. That one is github.com/%s/%s.\n", user, user)
	}
	return nil
}
