//go:build linux

package main

import (
	"bytes"
	"encoding/json"
	"io/fs"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/osman1159ss-bot/cmdreel/internal/analyze"
	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

var bin string

func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "cmdreel-test")
	if err != nil {
		panic(err)
	}
	bin = filepath.Join(dir, "cmdreel")
	if out, err := exec.Command("go", "build", "-o", bin, ".").CombinedOutput(); err != nil {
		panic(string(out))
	}
	code := m.Run()
	os.RemoveAll(dir)
	os.Exit(code)
}

type result struct {
	run            *model.Run
	stdout, stderr string
	code           int
	dir, home      string
}

type opts struct {
	flags []string
	home  string
	dir   string
	env   []string
}

func record(t *testing.T, o opts, args ...string) result {
	t.Helper()
	r := result{dir: o.dir, home: o.home}
	if r.dir == "" {
		r.dir = t.TempDir()
	}
	if r.home == "" {
		r.home = t.TempDir()
	}
	out := filepath.Join(t.TempDir(), "run.json")
	c := exec.Command(bin, append(append([]string{"-o", out}, o.flags...), args...)...)
	var so, se bytes.Buffer
	c.Dir, c.Stdout, c.Stderr = r.dir, &so, &se
	c.Env = append(append(os.Environ(), "HOME="+r.home, "XDG_STATE_HOME="+r.home+"/.local/state"), o.env...)
	c.Run()
	r.stdout, r.stderr, r.code = so.String(), se.String(), c.ProcessState.ExitCode()
	b, err := os.ReadFile(out)
	if err != nil {
		t.Fatalf("no recording: %v\n%s", err, r.stderr)
	}
	r.run = &model.Run{}
	if err := json.Unmarshal(b, r.run); err != nil {
		t.Fatal(err)
	}
	return r
}

func files(r result) map[string]string {
	m := map[string]string{}
	for _, f := range r.run.Files {
		if rel, ok := strings.CutPrefix(f.Path, r.dir+"/"); ok {
			m[rel] = f.Kind
		}
	}
	return m
}

func names(r result) []string {
	var out []string
	for _, p := range r.run.Procs {
		if !p.Forked {
			out = append(out, analyze.Program(p))
		}
	}
	return out
}

func TestExitCodes(t *testing.T) {
	for script, want := range map[string]int{"exit 0": 0, "exit 7": 7, "kill -TERM $$": 143, "kill -SEGV $$": 139} {
		if r := record(t, opts{}, "bash", "-c", script); r.code != want || r.run.ExitCode != want {
			t.Errorf("%s: left with %d, recorded %d, want %d", script, r.code, r.run.ExitCode, want)
		}
	}
	c := exec.Command(bin, "no-such-command-here")
	if c.Run(); c.ProcessState.ExitCode() != 127 {
		t.Error("missing command:", c.ProcessState.ExitCode())
	}
}

func TestOutputIsUntouched(t *testing.T) {
	r := record(t, opts{}, "sh", "-c", "echo out; echo err >&2; ulimit -n")
	want, _ := exec.Command("sh", "-c", "ulimit -n").Output()
	if r.stdout != "out\n"+string(want) || !strings.HasPrefix(r.stderr, "err\n") {
		t.Errorf("stdout %q stderr %q", r.stdout, r.stderr)
	}
	if r := record(t, opts{flags: []string{"--quiet"}}, "sh", "-c", "echo err >&2"); r.stderr != "err\n" {
		t.Errorf("--quiet still prints: %q", r.stderr)
	}
	c := exec.Command(bin, "--quiet", "cat")
	c.Stdin = strings.NewReader("through")
	if b, _ := c.Output(); string(b) != "through" {
		t.Errorf("stdin: %q", b)
	}
}

func TestSignalsReachTheCommand(t *testing.T) {
	c := exec.Command(bin, "--quiet", "bash", "-c", `trap 'echo caught; exit 9' TERM; echo ready; while :; do sleep 0.05; done`)
	out, _ := c.StdoutPipe()
	c.Start()
	b := make([]byte, 64)
	n, _ := out.Read(b)
	if string(b[:n]) != "ready\n" {
		t.Fatalf("%q", b[:n])
	}
	c.Process.Signal(syscall.SIGTERM)
	n, _ = out.Read(b)
	c.Wait()
	if string(b[:n]) != "caught\n" || c.ProcessState.ExitCode() != 9 {
		t.Errorf("%q %d", b[:n], c.ProcessState.ExitCode())
	}
}

func TestStopAndContinue(t *testing.T) {
	start := time.Now()
	r := record(t, opts{}, "bash", "-c", `(sleep 0.3; echo $(ps -o stat= -p $$ | cut -c1); kill -CONT $$) & kill -STOP $$; wait; echo done`)
	if got := strings.Fields(r.stdout); r.code != 0 || len(got) != 2 || strings.ToUpper(got[0]) != "T" || got[1] != "done" {
		t.Errorf("%q code %d", r.stdout, r.code)
	}
	if time.Since(start) < 300*time.Millisecond {
		t.Error("the command did not stop")
	}
}

func TestFiles(t *testing.T) {
	dir := t.TempDir()
	for _, n := range []string{"keep", "edit", "gone", "old", "over", "target", "same"} {
		os.WriteFile(filepath.Join(dir, n), []byte("before"), 0o644)
	}
	r := record(t, opts{dir: dir}, "bash", "-c", `
		cat keep; echo more >> edit; rm gone; mv old new; echo x > tmp; rm tmp
		echo n > part; mv part target; mkdir -p a/b; echo 1 > a/b/c; mv a z; ln -s keep link; ln keep hard
		cp keep over; mkdir e; rmdir e; echo no > /nonexistent/x; cat missing; cd z; echo 2 > ../rel`)
	want := map[string]string{"edit": "modified", "gone": "deleted", "old": "deleted", "new": "created", "tmp": "temporary", "part": "temporary",
		"target": "modified", "z": "created", "z/b": "created", "z/b/c": "created", "link": "created", "hard": "created", "over": "modified", "rel": "created"}
	got := files(r)
	for k, v := range got { // folders that came and went
		if v == model.Temp && (k == "a" || strings.HasPrefix(k, "a/") || k == "e") {
			delete(got, k)
		}
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %v\nwant %v", got, want)
	}
}

type entry struct {
	size int64
	mod  time.Time
	dir  bool
}

func snapshot(dir string) map[string]entry {
	m := map[string]entry{}
	filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if i, e := os.Lstat(p); e == nil && p != dir {
			m[strings.TrimPrefix(p, dir+"/")] = entry{i.Size(), i.ModTime(), i.IsDir()}
		}
		return nil
	})
	return m
}

// The recording must agree with what a before-and-after look at the disk shows.
func TestAgainstTheDisk(t *testing.T) {
	src, _ := os.Getwd()
	for name, script := range map[string]string{
		"git":    `git init -q r && cd r && git config user.email a@b.c && git config user.name n && for i in 1 2 3; do echo $i > f$i; git add .; git commit -qm c$i; done; git checkout -q -b x HEAD~1; echo z > f1; git stash -q; git gc -q; git checkout -q -`,
		"tar":    `tar cf a.tar -C "$SRC" internal go.mod && mkdir x && tar xf a.tar -C x && rm -r x/internal/render && cp -r x y && mv y/internal y/int && gzip a.tar`,
		"python": `python3 -c "import shutil,os,zipfile,pathlib,threading; shutil.copytree(os.environ['SRC']+'/internal','t'); z=zipfile.ZipFile('z.zip','w'); [z.write(p) for p in pathlib.Path('t').rglob('*')]; z.close(); shutil.rmtree('t/trace'); os.replace('t/model','m'); ts=[threading.Thread(target=lambda i=i: open(f'th{i}','w').write('x')) for i in range(20)]; [x.start() for x in ts]; [x.join() for x in ts]"`,
		"go":     `cp -r "$SRC" w && cd w && go build -trimpath -o ../out . && rm -r internal/trace`,
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			before := snapshot(dir)
			r := record(t, opts{dir: dir, env: []string{"SRC=" + src}}, "bash", "-ec", script)
			if r.code != 0 {
				t.Fatal(r.code, r.stderr)
			}
			after, got := snapshot(dir), files(r)
			bad := 0
			for p := range after {
				if _, old := before[p]; !old && got[p] != model.Created {
					if bad++; bad < 6 {
						t.Errorf("%s is new, but recorded as %q", p, got[p])
					}
				}
			}
			for p, kind := range got {
				if _, ok := after[p]; ok == (kind == model.Deleted || kind == model.Temp) {
					if bad++; bad < 6 {
						t.Errorf("%s recorded as %s, on disk: %v", p, kind, ok)
					}
				}
			}
			t.Logf("%d paths, %d programs", len(got), len(r.run.Procs))
		})
	}
}

func TestProcesses(t *testing.T) {
	r := record(t, opts{}, "bash", "-c", `ls / >/dev/null; (cd / && env true); for i in 1 2 3; do echo $i | cat >/dev/null; done; exec sleep 0.01`)
	got := strings.Join(names(r), " ")
	if got != "sleep ls true cat cat cat" { // bash became sleep, and env became true
		t.Error(got)
	}
	for _, p := range r.run.Procs {
		if p.End < p.Start || p.Parent >= p.ID || p.End > r.run.Duration+200 {
			t.Errorf("%+v", p)
		}
	}
}

func TestManyShortProcesses(t *testing.T) {
	t.Parallel()
	r := record(t, opts{}, "bash", "-c", `for i in $(seq 400); do /bin/true & done; wait`)
	if n := strings.Count(strings.Join(names(r), " "), "true"); n != 400 || r.code != 0 {
		t.Errorf("%d of 400, code %d", n, r.code)
	}
}

func TestNetwork(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) }))
	defer srv.Close()
	_, port, _ := net.SplitHostPort(srv.Listener.Addr().String())
	r := record(t, opts{env: []string{"http_proxy="}}, "python3", "-c", `
import socket,sys,threading
def get(h):
    s=socket.create_connection(("127.0.0.1",`+port+`)); s.sendall(b"GET / HTTP/1.1\r\nHost: "+h+b"\r\nConnection: close\r\n\r\n"); s.recv(100)
get(b"one.test")
t=threading.Thread(target=get,args=(b"two.test:81",)); t.start(); t.join()
s=socket.create_connection(("127.0.0.1",`+port+`)); s.sendall(b"CONNECT three.test:443 HTTP/1.1\r\nHost: x\r\n\r\n"); s.recv(100)
u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); u.connect(("192.0.2.1",9)) # sends nothing
try: socket.create_connection(("127.0.0.1",1))
except OSError: pass
`)
	var got []string
	for _, c := range r.run.Conns {
		got = append(got, strings.TrimSpace(c.Name()+" "+c.Err))
	}
	if want := []string{"one.test", "two.test", "three.test", "127.0.0.1 connection refused"}; !reflect.DeepEqual(got, want) {
		t.Errorf("got %q", got)
	}
}

func TestFindings(t *testing.T) {
	home := t.TempDir()
	os.MkdirAll(home+"/.ssh", 0o700)
	os.WriteFile(home+"/.ssh/id_rsa", []byte("fake"), 0o600)
	r := record(t, opts{home: home}, "sh", "-c", `cat ~/.ssh/id_rsa ~/.aws/credentials 2>/dev/null; echo x >> ~/.bashrc; tool() { :; }; tool --token=abcdef123456`)
	var got []string
	for _, a := range r.run.Alerts {
		got = append(got, a.Text+" "+a.Path)
	}
	want := []string{"cat read an SSH private key ~/.ssh/id_rsa", "sh changed a shell start-up file ~/.bashrc"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %q", got)
	}
	b, _ := json.Marshal(r.run)
	if strings.Contains(string(b), "abcdef123456") || strings.Contains(string(b), home) {
		t.Error("the recording holds a token or the home folder")
	}
}

func TestLeftovers(t *testing.T) {
	mark := filepath.Join(t.TempDir(), "mark")
	start := time.Now()
	r := record(t, opts{env: []string{"MARK=" + mark}}, "bash", "-c", `(sleep 1; echo late > "$MARK"; rm "$MARK"; mkdir "$MARK") >/dev/null 2>&1 & exit 4`)
	if time.Since(start) > 900*time.Millisecond || r.code != 4 || r.run.Leftover == 0 {
		t.Errorf("took %v, code %d, leftover %d", time.Since(start), r.code, r.run.Leftover)
	}
	for i := 0; i < 40; i++ { // it goes on working after we are gone
		if fi, err := os.Stat(mark); err == nil && fi.IsDir() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Error("the process left behind was broken")
}

func TestLockFile(t *testing.T) {
	dir := t.TempDir()
	lock := filepath.Join(t.TempDir(), "cmdreel.lock")
	record(t, opts{dir: dir, flags: []string{"--update-lock", lock}}, "sh", "-c", "ls >/dev/null")
	if r := record(t, opts{dir: dir, flags: []string{"--check", lock}}, "sh", "-c", "ls >/dev/null"); r.code != 0 {
		t.Error(r.code, r.stderr)
	}
	r := record(t, opts{dir: dir, flags: []string{"--check", lock}}, "sh", "-c", "ls >/dev/null; id >/dev/null")
	if r.code != 1 || !strings.Contains(r.stderr, "+ run id") {
		t.Error(r.code, r.stderr)
	}
	c := exec.Command(bin, "--check", lock+"x", "touch", dir+"/ran")
	if c.Run(); c.ProcessState.ExitCode() != 2 {
		t.Error("a missing lock file must stop the run")
	}
	if _, err := os.Stat(dir + "/ran"); err == nil {
		t.Error("it ran anyway")
	}
}

func TestOutputs(t *testing.T) {
	d := t.TempDir()
	flags := []string{"-o", d + "/a.html", "-o", d + "/a.svg", "-o", d + "/a.md"}
	r := record(t, opts{flags: flags}, "sh", "-c", "echo '</script><b>&' > 'x<b>&y'")
	for _, n := range []string{"a.html", "a.svg", "a.md"} {
		b, err := os.ReadFile(d + "/" + n)
		if err != nil || len(b) < 200 {
			t.Error(n, err, len(b))
		}
		if n != "a.html" && strings.Contains(string(b), "</script>") {
			t.Error(n, "is not escaped")
		}
	}
	if !strings.Contains(r.stderr, "1 created") {
		t.Error(r.stderr)
	}
	for _, a := range [][]string{{"-o", "x.pdf", "ls"}, {"--nope", "ls"}, {"--no-reads", "--check", "main.go", "ls"}, {"-o"}, {}} {
		c := exec.Command(bin, a...)
		if c.Run(); c.ProcessState.ExitCode() != 2 {
			t.Errorf("%v: exit %d", a, c.ProcessState.ExitCode())
		}
	}
}

func TestInsideAnotherTracer(t *testing.T) {
	c := exec.Command(bin, "--quiet", bin, "--quiet", "echo", "still works")
	if b, _ := c.Output(); string(b) != "still works\n" || c.ProcessState.ExitCode() != 0 {
		t.Errorf("%q", b)
	}
}
