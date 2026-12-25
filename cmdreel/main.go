// Command cmdreel runs any command and shows what it did.
package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"slices"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
	"github.com/osman1159ss-bot/cmdreel/internal/render"
	"github.com/osman1159ss-bot/cmdreel/internal/trace"
)

var version = "dev"

const usage = `cmdreel: press play on any command

  cmdreel npm install          run it, then see what it did
  cmdreel --open make -j8      and open the replay in the browser
  cmdreel --open               open the last replay again

Put cmdreel in front of any command. The command runs as always, with its own
output and exit code. Options go before the command.

  -o FILE         write the result to FILE; the name picks the kind:
                  .html replay, .svg moving picture, .md summary, .json all data
                  (can be given more than once)
  --open          open the replay when the command is done
  --quiet         print nothing of its own
  --no-reads      ignore files that are only read: faster, but reading a
                  secret goes unnoticed

  --update-lock FILE   write down which servers, programs and places it used
  --check FILE         fail when it uses anything that is not in FILE

  --diff A.json B.json compare two recordings
  --help, --version
`

type options struct {
	out          []string
	open, quiet  bool
	noReads      bool
	check, write string
	args         []string
}

func main() {
	if b, ok := debug.ReadBuildInfo(); ok && version == "dev" && strings.HasPrefix(b.Main.Version, "v") { // go install
		version = b.Main.Version[1:]
	}
	a := os.Args[1:]
	if len(a) > 3 && a[0] == "__exec" {
		fail(126, trace.Exec(a[1] == "1", a[2], a[3:]))
	}
	if len(a) > 1 && a[0] == "__trace" {
		traceMain(a[1:])
		return
	}
	opt, err := parse(a)
	if err != nil {
		fail(2, err)
	}
	if len(opt.args) == 0 {
		if !opt.open {
			fmt.Print(usage)
			os.Exit(2)
		}
		last, err := lastReport()
		if err != nil {
			fail(1, err)
		}
		openFile(last)
		return
	}
	if opt.noReads && opt.check+opt.write != "" {
		fail(2, errors.New("--no-reads would miss secrets being read, so it cannot be used with a lock file"))
	}
	if opt.check != "" {
		if _, err := readLock(opt.check); err != nil {
			fail(2, fmt.Errorf("%w\nCreate it with: cmdreel --update-lock %s %s", err, opt.check, strings.Join(opt.args, " ")))
		}
	}
	os.Exit(front(a, opt))
}

func fail(code int, err error) {
	fmt.Fprintln(os.Stderr, "cmdreel:", err)
	os.Exit(code)
}

func parse(a []string) (o options, err error) {
	value := func(i *int, name string) (string, error) {
		if _, v, ok := strings.Cut(a[*i], "="); ok && strings.HasPrefix(name, "--") {
			return v, nil
		}
		*i++
		if *i >= len(a) || a[*i] == "" {
			return "", fmt.Errorf("%s needs a file name", name)
		}
		return a[*i], nil
	}
	for i := 0; i < len(a); i++ {
		name, _, _ := strings.Cut(a[i], "=")
		switch name {
		case "--":
			o.args = a[i+1:]
			return
		case "-h", "--help":
			fmt.Print(usage)
			os.Exit(0)
		case "-v", "--version":
			fmt.Println("cmdreel", version)
			os.Exit(0)
		case "--open":
			o.open = true
		case "--quiet", "-q":
			o.quiet = true
		case "--no-reads":
			o.noReads = true
		case "-o":
			var f string
			if f, err = value(&i, name); err != nil {
				return
			}
			if !slices.Contains([]string{".html", ".svg", ".md", ".json"}, filepath.Ext(f)) {
				return o, fmt.Errorf("%s: the name must end in .html, .svg, .md or .json", f)
			}
			o.out = append(o.out, f)
		case "--check":
			if o.check, err = value(&i, name); err != nil {
				return
			}
		case "--update-lock":
			if o.write, err = value(&i, name); err != nil {
				return
			}
		case "--diff":
			if len(a) != i+3 {
				return o, errors.New("--diff needs two .json recordings")
			}
			x, err := load(a[i+1])
			if err != nil {
				return o, err
			}
			y, err := load(a[i+2])
			if err != nil {
				return o, err
			}
			render.Diff(os.Stdout, x, y)
			os.Exit(0)
		default:
			if strings.HasPrefix(a[i], "-") {
				return o, fmt.Errorf("unknown option %s (see cmdreel --help)", a[i])
			}
			o.args = a[i:]
			return
		}
	}
	return
}

// front starts the recorder and leaves with the exit code of the command. The recorder is a process of its
// own because it has to stay for as long as anything the command started in the background is alive.
func front(raw []string, opt options) int {
	path, err := exec.LookPath(opt.args[0])
	if err != nil && !errors.Is(err, exec.ErrDot) {
		fmt.Fprintf(os.Stderr, "cmdreel: %s: command not found\n", opt.args[0])
		return 127
	}
	if name := filepath.Base(path); (name == "sudo" || name == "doas" || name == "su") && os.Getuid() != 0 {
		fmt.Fprintf(os.Stderr, "cmdreel: a recorded command cannot gain rights. Turn it around: sudo cmdreel %s\n", strings.Join(opt.args[1:], " "))
		return 2
	}
	self, err := os.Executable()
	if err != nil {
		return plain(path, opt, err)
	}
	r, w, err := os.Pipe()
	if err != nil {
		return plain(path, opt, err)
	}
	child, err := os.StartProcess(self, append([]string{"cmdreel", "__trace"}, raw...), &os.ProcAttr{Files: []*os.File{os.Stdin, os.Stdout, os.Stderr, w}})
	if err != nil {
		return plain(path, opt, err)
	}
	w.Close()
	sigs := make(chan os.Signal, 8)
	signal.Notify(sigs, syscall.SIGINT, syscall.SIGQUIT, syscall.SIGTERM, syscall.SIGHUP)
	go func() {
		for s := range sigs {
			if s == syscall.SIGTERM || s == syscall.SIGHUP {
				child.Signal(s) // which passes it on to the command
			}
		}
	}()
	b, _ := io.ReadAll(r)
	msg := string(b)
	if why, ok := strings.CutPrefix(msg, "plain "); ok {
		child.Wait()
		signal.Reset()
		return plain(path, opt, errors.New(why))
	}
	code, err := strconv.Atoi(msg)
	if err != nil {
		fmt.Fprintln(os.Stderr, "cmdreel: the recorder stopped too early")
		return 125
	}
	return code
}

// plain runs the command without recording. A tool that watches must not be the reason a build fails.
func plain(path string, opt options, why error) int {
	if opt.check != "" {
		fmt.Fprintln(os.Stderr, "cmdreel: cannot record, so --check cannot be done:", why)
		return 125
	}
	fmt.Fprintf(os.Stderr, "cmdreel: running without recording: %v\n", why)
	c := exec.Command(path, opt.args[1:]...)
	c.Args[0] = opt.args[0]
	c.Stdin, c.Stdout, c.Stderr = os.Stdin, os.Stdout, os.Stderr
	signal.Notify(make(chan os.Signal, 1), syscall.SIGINT, syscall.SIGQUIT)
	err := c.Run()
	var ee *exec.ExitError
	if errors.As(err, &ee) {
		if ws, ok := ee.Sys().(syscall.WaitStatus); ok && ws.Signaled() {
			return 128 + int(ws.Signal())
		}
		return ee.ExitCode()
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "cmdreel:", err)
		return 126
	}
	return 0
}

func traceMain(a []string) {
	syscall.CloseOnExec(3)
	answer := os.NewFile(3, "answer")
	opt, err := parse(a)
	if err != nil {
		fail(2, err)
	}
	home, _ := os.UserHomeDir()
	code := 0
	err = trace.Run(trace.Options{
		Args: opt.args, Reads: !opt.noReads, Secret: analyze.Secret(home),
		Report: func(r *model.Run) { code = report(r, opt) },
		Released: func() {
			fmt.Fprint(answer, code)
			answer.Close()
			detach()
		},
	})
	if err != nil {
		fmt.Fprint(answer, "plain ", err)
	}
}

func report(r *model.Run, opt options) int {
	r.Tool = version
	analyze.Alerts(r)
	analyze.Clean(r)
	if out := render.Outside(r); len(out) > 0 {
		r.Notes = append(r.Notes, "Outside its own folder it changed something in "+strings.Join(out, ", ")+".")
	}
	code := r.ExitCode
	say := func(f string, a ...any) {
		if !opt.quiet {
			fmt.Fprintf(os.Stderr, f, a...)
		}
	}
	tty, width := terminal()
	if !opt.quiet {
		render.Text(os.Stderr, r, tty && os.Getenv("NO_COLOR") == "", width)
	}
	replay := ""
	for _, f := range opt.out {
		if err := save(f, r); err != nil {
			fmt.Fprintln(os.Stderr, "cmdreel:", err)
			if code == 0 {
				code = 1
			}
			continue
		}
		if filepath.Ext(f) == ".html" {
			replay = f
		}
		say("  %-9s %s\n", "wrote", f)
	}
	if replay == "" && (!opt.quiet || opt.open) && len(opt.out) == 0 || opt.open && replay == "" {
		if f, err := keep(r); err == nil {
			replay = f
			say("  %-9s %s\n", "replay", f)
		}
	}
	if opt.open && replay != "" {
		openFile(replay)
	}
	now := analyze.Observe(r)
	if opt.write != "" {
		if err := writeLock(opt.write, r.Command, now); err != nil {
			fmt.Fprintln(os.Stderr, "cmdreel:", err)
			code = max(code, 1)
		} else {
			say("  %-9s %s\n", "lock", opt.write)
		}
	}
	if opt.check != "" {
		lock, err := readLock(opt.check)
		if err != nil {
			fmt.Fprintln(os.Stderr, "cmdreel:", err)
			return max(code, 1)
		}
		if extra := analyze.New(lock, now); len(extra) > 0 {
			fmt.Fprintf(os.Stderr, "\ncmdreel: this is not in %s:\n", opt.check)
			for _, x := range extra {
				fmt.Fprintln(os.Stderr, "  +", x)
			}
			fmt.Fprintln(os.Stderr, "If it is expected, add these lines or run again with --update-lock.")
			return max(code, 1)
		}
		say("  %-9s nothing new\n", "check")
	}
	return code
}

func save(name string, r *model.Run) error {
	f, err := os.Create(name)
	if err != nil {
		return err
	}
	defer f.Close()
	switch filepath.Ext(name) {
	case ".html":
		err = render.HTML(f, r)
	case ".svg":
		err = render.SVG(f, r)
	case ".md":
		render.Markdown(f, r)
	default:
		err = render.JSON(f, r)
	}
	if err != nil {
		return err
	}
	return f.Close()
}

func load(name string) (*model.Run, error) {
	f, err := os.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	r, err := render.ReadJSON(f)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", name, err)
	}
	return r, nil
}

func readLock(name string) (analyze.Behaviour, error) {
	f, err := os.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	b, err := analyze.ReadLock(f)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", name, err)
	}
	return b, nil
}

func writeLock(name string, command []string, b analyze.Behaviour) error {
	f, err := os.Create(name)
	if err != nil {
		return err
	}
	defer f.Close()
	return analyze.WriteLock(f, command, b)
}

const keepRuns = 20

func stateDir() (string, error) {
	d := os.Getenv("XDG_STATE_HOME")
	if d == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		d = filepath.Join(home, ".local", "state")
	}
	d = filepath.Join(d, "cmdreel")
	return d, os.MkdirAll(d, 0o700)
}

func reports() (string, []string, error) {
	d, err := stateDir()
	if err != nil {
		return "", nil, err
	}
	all, err := filepath.Glob(filepath.Join(d, "20*-*.html")) // only names that keep writes
	sort.Strings(all)
	return d, all, err
}

// keep saves the replay and forgets all but the newest ones.
func keep(r *model.Run) (string, error) {
	d, all, err := reports()
	if err != nil {
		return "", err
	}
	for ; len(all) >= keepRuns; all = all[1:] {
		os.Remove(all[0])
	}
	name := "run"
	if len(r.Procs) > 0 {
		name = strings.Map(func(c rune) rune {
			if c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_' {
				return c
			}
			return '-'
		}, filepath.Base(r.Command[0]))
	}
	f := filepath.Join(d, time.Now().Format("20060102-150405.000")+"-"+name+".html")
	return f, save(f, r)
}

func lastReport() (string, error) {
	_, all, err := reports()
	if err != nil {
		return "", err
	}
	if len(all) == 0 {
		return "", errors.New("there is no replay yet; try: cmdreel ls")
	}
	return all[len(all)-1], nil
}

func openFile(name string) {
	tool := "xdg-open"
	if runtime.GOOS == "darwin" {
		tool = "open"
	} else if os.Getenv("WSL_DISTRO_NAME") != "" {
		tool = "wslview"
	}
	abs, _ := filepath.Abs(name)
	if err := exec.Command(tool, abs).Start(); err != nil {
		fmt.Fprintln(os.Stderr, "cmdreel: open this file in a browser:", abs)
	}
}
