package analyze

import (
	"bytes"
	"math"
	"reflect"
	"strings"
	"testing"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

func proc(id, parent int, from, to float64, args ...string) *model.Proc {
	return &model.Proc{ID: id, PID: 100 + id, Parent: parent, Start: from, End: to, Args: args}
}

func TestProgram(t *testing.T) {
	for args, want := range map[string]string{
		"/usr/bin/gcc -c a.c":                                              "gcc",
		"node /opt/node/bin/npm ci":                                        "npm",
		"node /usr/lib/node_modules/npm/bin/npm-cli.js i":                  "npm",
		"node /x/node_modules/.bin/tsc -p .":                               "tsc",
		"node /x/node_modules/@scope/tool/cli.js":                          "@scope/tool",
		"node --max-old-space-size=4096 /x/node_modules/vite/bin/index.js": "vite",
		"node -r dotenv/config server.js":                                  "server",
		"node -e x":                                                        "node",
		"python3 -m pytest -q":                                             "pytest",
		"python3 -c print(1)":                                              "python3",
		"python3.12 -Ic x":                                                 "python3.12",
		"/bin/sh ./configure --prefix=/x":                                  "configure",
		"bash --noprofile --norc -eo pipefail -c x":                        "bash",
		"bash -eo pipefail ./deploy.sh":                                    "deploy",
		"sh -c make":                                                       "sh",
		"java -jar /x/app.jar":                                             "app",
		"java -cp /x org.gradle.GradleMain":                                "GradleMain",
		"-bash":                                                            "bash",
		"node index.js":                                                    "node index.js",
	} {
		if got := Program(&model.Proc{Args: strings.Fields(args)}); got != want {
			t.Errorf("%s: got %q, want %q", args, got, want)
		}
	}
	for _, p := range []*model.Proc{nil, {}, {Args: []string{""}}} {
		if got := Program(p); got != "?" {
			t.Errorf("%v: %q", p, got)
		}
	}
	if got := Program(&model.Proc{Args: []string{"npm ci"}}); got != "npm" {
		t.Error(got)
	}
}

func TestDetail(t *testing.T) {
	for args, want := range map[string]string{
		"/go/compile -o x -p net/http -lang=go1.27": "net/http",
		"rustc --crate-name serde src/lib.rs":       "serde",
		"cc1 -quiet src/deep/main.c -o x":           "main.c",
		"git -C /x fetch origin":                    "fetch",
		"node /usr/bin/npm run build":               "run build",
		"npm ci":                                    "ci",
		"ls -la":                                    "",
	} {
		if got := Detail(&model.Proc{Args: strings.Fields(args)}); got != want {
			t.Errorf("%s: got %q, want %q", args, got, want)
		}
	}
}

func TestRedact(t *testing.T) {
	const s = "S3cretValue99"
	for _, c := range [][]string{
		{"x", "--token=" + s}, {"x", "--token", s}, {"x", "--api-key", s}, {"x", "-password:" + s},
		{"curl", "-H", "Authorization: Bearer " + s}, {"git", "clone", "https://me:" + s + "@github.com/a/b"},
		{"sh", "-c", "DB_PASSWORD=" + s + " run"}, {"sh", "-c", `API_KEY="` + s + `" run`},
		{"x", "ghp_" + s + s}, {"x", "npm_" + s + s}, {"x", "https://h/?access_token=" + s + "&b=1"},
	} {
		if got := strings.Join(Redact(c), " "); strings.Contains(got, s) {
			t.Errorf("leaked: %s", got)
		}
	}
	keep := []string{"npm", "run", "build", "--author", "me", "https://github.com/a/b", "a@b.c", "--token-file", "x"}
	if got := Redact(keep[:7]); !reflect.DeepEqual(got, keep[:7]) {
		t.Errorf("changed: %v", got)
	}
}

func TestCriticalPath(t *testing.T) {
	r := &model.Run{Duration: 100, Procs: []*model.Proc{
		proc(0, -1, 0, 100, "make"), proc(1, 0, 10, 40, "a"), proc(2, 0, 10, 60, "b"), proc(3, 0, 65, 95, "sh"), proc(4, 3, 70, 90, "c"),
	}}
	got := CriticalPath(r)
	want := []Step{{0, 0, 10}, {2, 10, 60}, {0, 60, 65}, {3, 65, 70}, {4, 70, 90}, {3, 90, 95}, {0, 95, 100}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
	sum := 0.0
	for _, u := range Uses(r, got) {
		sum += u.Time
	}
	if math.Abs(sum-100) > 1e-9 {
		t.Errorf("the path does not cover the run: %v", sum)
	}
	if CriticalPath(&model.Run{}) != nil {
		t.Error("empty run")
	}
}

func TestAlerts(t *testing.T) {
	r := &model.Run{Home: "/home/u", Dir: "/w", Duration: 10, Procs: []*model.Proc{
		proc(0, -1, 0, 10, "npm"), proc(1, 0, 1, 2, "node", "setup.js"), proc(2, 0, 1, 2, "ssh", "x"),
	}, Alerts: []model.Alert{
		{Kind: "secret-read", Path: "/home/u/.npmrc", Proc: 0}, {Kind: "secret-read", Path: "/home/u/.npmrc", Proc: 1},
		{Kind: "secret-read", Path: "/home/u/.ssh/id_ed25519", Proc: 1}, {Kind: "secret-read", Path: "/home/u/.ssh/id_ed25519", Proc: 2},
		{Kind: "secret-read", Path: "/proc/101/environ", Proc: 1}, {Kind: "secret-read", Path: "/proc/100/environ", Proc: 1},
	}, Files: []*model.File{
		{Path: "/home/u/.bashrc", Kind: model.Modified, Proc: 1}, {Path: "/w/node_modules/x/.github/workflows/a.yml", Kind: model.Created, Proc: 0},
		{Path: "/w/.git/hooks/pre-commit.sample", Kind: model.Created, Proc: 0},
	}}
	Alerts(r)
	var got []string
	for _, a := range r.Alerts {
		got = append(got, a.Level+" "+a.Text)
	}
	want := []string{"high setup read the npm settings, which can hold a token", "high setup read an SSH private key", "high setup changed a shell start-up file", "note setup read the environment variables of another process"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %q\nwant %q", got, want)
	}
	secret := Secret("/home/u")
	for p, want := range map[string]bool{"/home/u/.ssh/id_rsa": true, "/home/u/.ssh/id_rsa.pub": false, "/home/u/.ssh/known_hosts": false, "/w/.env": true, "/w/.env.example": false, "/w/.environment": false, "/proc/1/mem": true, "/proc/self/environ": false, "/usr/lib/x/.env": false} {
		if secret(p, "") != want {
			t.Errorf("%s: want %v", p, want)
		}
	}
}

func TestLock(t *testing.T) {
	r := &model.Run{Home: "/home/u", Dir: "/home/u/w", Procs: []*model.Proc{proc(0, -1, 0, 1, "npm")}, Files: []*model.File{
		{Path: "/home/u/w/a", Kind: model.Created}, {Path: "/home/u/.npm/_cacache/x/y", Kind: model.Created}, {Path: "/home/u/.cache/pip/z/q", Kind: model.Created},
		{Path: "/tmp/x", Kind: model.Created}, {Path: "/etc/hosts", Kind: model.Modified}, {Path: "/opt/t/a/b", Kind: model.Temp},
	}, Conns: []*model.Conn{{Host: "b.com"}, {Addr: "127.0.0.1", Local: true}, {Host: "a.com"}}}
	Clean(r)
	b := Observe(r)
	want := Behaviour{"host": {"a.com", "b.com"}, "run": {"npm"}, "write": {"/etc/hosts", "~/.cache/pip/", "~/.npm/"}}
	if !reflect.DeepEqual(b, want) {
		t.Fatalf("got %v", b)
	}
	var buf bytes.Buffer
	if err := WriteLock(&buf, []string{"npm", "ci"}, b); err != nil {
		t.Fatal(err)
	}
	back, err := ReadLock(&buf)
	if err != nil || !reflect.DeepEqual(back, want) {
		t.Fatalf("%v %v", back, err)
	}
	now := Behaviour{"host": {"a.com", "evil.net", "x.cdn.org"}, "run": {"npm", "curl"}}
	if got := New(Behaviour{"host": {"a.com", "*.cdn.org"}, "run": {"n*"}}, now); !reflect.DeepEqual(got, []string{"host evil.net", "run curl"}) {
		t.Errorf("got %v", got)
	}
	if _, err := ReadLock(strings.NewReader("hots a.com\n")); err == nil {
		t.Error("a typo in a lock file must not pass")
	}
}

func TestWords(t *testing.T) {
	for got, want := range map[string]string{Ms(0.2): "<1 ms", Ms(999.7): "1.0 s", Ms(59970): "1 min 00 s", Ms(61000): "1 min 01 s", Ms(3.7e6): "1 h 01 min", Bytes(999): "999 B", Bytes(1500): "1.5 KB", Bytes(999999): "1.0 MB", Count(1, "file", "files"): "1 file", Count(1234567, "f", "files"): "1,234,567 files", Count(100, "f", "files"): "100 files"} {
		if got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}

func TestTitle(t *testing.T) {
	for _, c := range []struct {
		in   []string
		want string
	}{{[]string{"npm", "run", "a b"}, "npm run 'a b'"}, {[]string{"bash", "-c", "x; y"}, "bash -c 'x; y'"}, {[]string{"bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", "npm ci\nnpm test\n"}, "npm ci; npm test"}} {
		if got := Title(c.in); got != c.want {
			t.Errorf("got %q, want %q", got, c.want)
		}
	}
}
