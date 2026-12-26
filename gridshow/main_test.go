package main

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func call(t *testing.T, args ...string) (string, error) {
	t.Helper()
	var b bytes.Buffer
	err := run(args, &b)
	return b.String(), err
}

func TestFiles(t *testing.T) {
	d := t.TempDir()
	at := func(n string) string { return filepath.Join(d, n) }
	if _, err := call(t, "demo", "-s", "sand", "-o", at("a.svg"), "-o", at("a-dark.svg"), "--output", at("a.json"), "--date", "2027-01-05", "-o", at("a.png"), "--size", "200"); err != nil {
		t.Fatal(err)
	}
	read := func(n string) string { b, _ := os.ReadFile(at(n)); return string(b) }
	if !strings.Contains(read("a.svg"), "#ebedf0") || !strings.Contains(read("a-dark.svg"), "#161b22") {
		t.Error("light and dark are mixed up")
	}
	if !strings.HasPrefix(read("a.png"), "\x89PNG") {
		t.Error("not a PNG")
	}
	if _, err := call(t, "--from", at("a.json"), "-s", "sand", "-o", at("b.svg"), "--date", "2027-01-05"); err != nil {
		t.Fatal(err)
	}
	if read("a.svg") != read("b.svg") {
		t.Error("the same year gave another picture")
	}
	// the show of the day says so
	call(t, "demo", "--date", "2027-01-01", "-o", at("n.svg"))
	if !strings.Contains(read("n.svg"), "Fireworks") {
		t.Error("no fireworks at New Year")
	}
}

func TestMistakes(t *testing.T) {
	for _, args := range [][]string{
		{"demo", "-s", "nope", "-o", "x.svg"}, {"demo", "-t", "nope"}, {"demo", "-o", "x.bmp"}, {"demo", "--date", "tomorrow"},
		{"a", "b"}, {"--nope"}, {"demo", "--size", "9"}, {"demo", "--fps", "0"}, {"demo"}, {"--from", "nope.json"}, {"bad/name", "-o", "x.svg"},
	} {
		if _, err := call(t, args...); err == nil {
			t.Error(args, "was accepted")
		}
	}
	if _, err := os.Stat("x.svg"); err == nil {
		t.Error("a file was written")
	}
	for _, args := range [][]string{{"--help"}, {"help"}, {"list"}, {"--version"}} {
		if out, err := call(t, args...); err != nil || out == "" {
			t.Error(args, err)
		}
	}
}

func TestInit(t *testing.T) {
	d := t.TempDir()
	var b bytes.Buffer
	if err := setup(&b, d, false); err == nil {
		t.Error("init worked without a repository")
	}
	for _, a := range [][]string{{"init", "-q"}, {"remote", "add", "origin", "git@github.com:Some-One/some-one.git"}} {
		if out, err := exec.Command("git", append([]string{"-C", d}, a...)...).CombinedOutput(); err != nil {
			t.Fatal(string(out))
		}
	}
	os.WriteFile(filepath.Join(d, "README.md"), []byte("# Hi"), 0o644)
	for range 2 { // the second time changes nothing
		if err := setup(&b, d, true); err != nil {
			t.Fatal(err)
		}
	}
	readme, _ := os.ReadFile(filepath.Join(d, "README.md"))
	if !strings.HasPrefix(string(readme), "# Hi\n\n<!-- gridshow -->") || strings.Count(string(readme), "gridshow-dark.svg") != 1 || !strings.Contains(string(readme), "githubusercontent.com/Some-One/some-one/gridshow/gridshow.svg") {
		t.Error(string(readme))
	}
	y, _ := os.ReadFile(filepath.Join(d, ".github", "workflows", "gridshow.yml"))
	if !strings.Contains(string(y), "gridshow@v0") || strings.Contains(string(y), "%!") {
		t.Error(string(y))
	}
	if strings.Contains(b.String(), "not your profile") {
		t.Error(b.String())
	}
	for in, want := range map[string]string{"https://github.com/a/b.c": "a b.c", "https://x@github.com/a/b.git": "a b", "ssh://git@github.com/a/b/": "a b", "https://gitlab.com/a/b": ""} {
		got := ""
		if m := remote.FindStringSubmatch(in); m != nil {
			got = m[1] + " " + m[2]
		}
		if got != want {
			t.Errorf("%s: %q", in, got)
		}
	}
}
