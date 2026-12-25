package render

import (
	"fmt"
	"io"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// Text writes the summary shown in the terminal after the command.
func Text(w io.Writer, run *model.Run, color bool, width int) {
	c := func(code, s string) string {
		if color {
			return "\x1b[" + code + "m" + s + "\x1b[0m"
		}
		return s
	}
	if width < 40 {
		width = 80
	}
	t := analyze.Sum(run)
	path := analyze.CriticalPath(run)
	uses := analyze.Uses(run, path)
	state := c("32", "ok")
	if run.Signal != "" {
		state = c("31", "stopped by "+run.Signal)
	} else if run.ExitCode != 0 {
		state = c("31", fmt.Sprintf("exit %d", run.ExitCode))
	}
	took := analyze.Ms(run.Duration)
	fmt.Fprintf(w, "\n%s %s  %s  %s\n", c("7;1", " cmdreel "), c("1", clip(commandLine(run), max(20, width-34))), took, state)
	row := func(k, v string) { fmt.Fprintf(w, "  %s %s\n", c("2", fmt.Sprintf("%-9s", k)), clip(v, width-13)) }
	row("files", fileLine(t))
	if out := Outside(run); len(out) > 0 {
		row("also in", strings.Join(out, "  "))
	}
	if len(t.Hosts) > 0 {
		row("network", some(t.Hosts, 4))
	} else {
		row("network", "none seen")
	}
	if t.Programs > 1 {
		var p []string
		for _, u := range uses {
			if u.Time < 0.05*run.Duration || len(p) == 4 {
				break
			}
			p = append(p, u.Name+" "+analyze.Ms(u.Time))
		}
		row("programs", analyze.Count(t.Programs, "", "")+"started")
		if len(p) > 0 {
			row("time", strings.Join(p, ", "))
		}
	}
	for _, s := range analyze.Insights(run, uses, t) {
		if !strings.Contains(s, "set the pace") {
			row("", s)
		}
	}
	for _, a := range run.Alerts {
		mark := c("33", "note")
		if a.Level == "high" {
			mark = c("1;31", "check")
		}
		line := a.Text
		if a.Path != "" {
			line += "  " + a.Path
		}
		fmt.Fprintf(w, "  %s%s %s\n", mark, strings.Repeat(" ", map[bool]int{true: 4, false: 5}[a.Level == "high"]), line)
	}
}

func some(s []string, n int) string {
	if len(s) > n+1 {
		return strings.Join(s[:n], ", ") + fmt.Sprintf(" and %d more", len(s)-n)
	}
	return strings.Join(s, ", ")
}

// Outside lists the places outside the working folder that the run changed.
func Outside(run *model.Run) []string {
	return analyze.Observe(run)["write"]
}

func md(s string) string {
	return strings.NewReplacer("|", `\|`, "\n", " ", "<", "&lt;", "`", "'").Replace(s)
}

// Markdown writes a summary for a CI job page or a pull request.
func Markdown(w io.Writer, run *model.Run) {
	t := analyze.Sum(run)
	path := analyze.CriticalPath(run)
	uses := analyze.Uses(run, path)
	state := "finished"
	if run.Signal != "" {
		state = "was stopped by " + run.Signal
	} else if run.ExitCode != 0 {
		state = fmt.Sprintf("failed with exit code %d", run.ExitCode)
	}
	fmt.Fprintf(w, "### `%s` %s after %s\n\n", md(clip(commandLine(run), 90)), state, analyze.Ms(run.Duration))
	for _, a := range run.Alerts {
		word := "Note"
		if a.Level == "high" {
			word = "Check this"
		}
		fmt.Fprintf(w, "> **%s:** %s", word, md(a.Text))
		if a.Path != "" {
			fmt.Fprintf(w, " (`%s`)", md(a.Path))
		}
		fmt.Fprint(w, "\n>\n")
	}
	if len(run.Alerts) > 0 {
		fmt.Fprintln(w)
	}
	hosts := "none seen"
	if len(t.Hosts) > 0 {
		hosts = "`" + strings.Join(t.Hosts, "` `") + "`"
	}
	fmt.Fprintf(w, "| | |\n|---|---|\n| Files | %s |\n", fileLine(t))
	if out := Outside(run); len(out) > 0 {
		fmt.Fprintf(w, "| Also wrote to | `%s` |\n", md(strings.Join(out, "` `")))
	}
	fmt.Fprintf(w, "| Servers | %s |\n| Programs | %d started, %.1f of %d cores used, %s peak memory |\n\n", hosts, t.Programs, t.Cores, run.CPUs, analyze.Bytes(t.Peak))
	if t.Programs > 1 {
		fmt.Fprint(w, "| The run waited for | Time | Share |\n|---|--:|--:|\n")
		for i, u := range uses {
			if i == 8 || u.Time < 0.02*run.Duration {
				break
			}
			fmt.Fprintf(w, "| %s | %s | %.0f%% |\n", md(u.Name), analyze.Ms(u.Time), 100*u.Time/run.Duration)
		}
		fmt.Fprintln(w)
	}
	for _, s := range analyze.Insights(run, uses, t) {
		fmt.Fprintf(w, "- %s\n", md(s))
	}
}

// Diff writes what is different between two recordings of the same command.
func Diff(w io.Writer, a, b *model.Run) {
	fmt.Fprintf(w, "time      %s -> %s (%+.0f%%)\n", analyze.Ms(a.Duration), analyze.Ms(b.Duration), 100*(b.Duration-a.Duration)/max(a.Duration, 1))
	ta, tb := analyze.Sum(a), analyze.Sum(b)
	fmt.Fprintf(w, "files     %s -> %s\n", fileLine(ta), fileLine(tb))
	fmt.Fprintf(w, "programs  %d -> %d\n", ta.Programs, tb.Programs)
	oa, ob := analyze.Observe(a), analyze.Observe(b)
	for _, s := range analyze.New(oa, ob) {
		fmt.Fprintln(w, "+", s)
	}
	for _, s := range analyze.New(ob, oa) {
		fmt.Fprintln(w, "-", s)
	}
	ua := map[string]float64{}
	for _, u := range analyze.Uses(a, analyze.CriticalPath(a)) {
		ua[u.Name] = u.Time
	}
	for _, u := range analyze.Uses(b, analyze.CriticalPath(b)) {
		if d := u.Time - ua[u.Name]; d > 0.05*a.Duration && d > 100 {
			fmt.Fprintf(w, "slower    %s %s -> %s\n", u.Name, analyze.Ms(ua[u.Name]), analyze.Ms(u.Time))
		}
	}
}
