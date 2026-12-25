// Package analyze turns a recording into answers: what took the time, what is
// worth a second look, and what changed since last time.
package analyze

import (
	"path"
	"regexp"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

var interpreters = regexp.MustCompile(`^(node|nodejs|bun|deno|ruby|perl|php|bash|sh|dash|zsh|python[\d.]*|pypy[\d.]*|java|tsx|ts-node)$`)
var shells = regexp.MustCompile(`^(ba|da|z|k)?sh$`)
var inlineFlag = regexp.MustCompile(`^-[a-z]*c$`)

// inline is the script in: sh -c 'script'
func inline(args []string) string {
	for i, a := range args[1:] {
		if inlineFlag.MatchString(a) && i+2 < len(args) {
			return args[i+2]
		}
	}
	return ""
}

// Title is the command as a person would write it down. A script that CI wrapped in a shell stands for itself.
func Title(command []string) string {
	if len(command) > 3 && command[0] == "bash" && command[1] == "--noprofile" {
		if s := inline(command); s != "" {
			return strings.Join(strings.FieldsFunc(s, func(r rune) bool { return r == '\n' }), "; ")
		}
	}
	out := make([]string, len(command))
	for i, a := range command {
		if a == "" || strings.ContainsAny(a, " \t\n'\"$&|;<>()*?`\\") {
			a = "'" + strings.ReplaceAll(a, "'", `'\''`) + "'"
		}
		out[i] = strings.ReplaceAll(a, "\n", " ")
	}
	return strings.Join(out, " ")
}

var dullScript = regexp.MustCompile(`^(index|cli|main|bin|run|start|__main__|cmd|app)$`)
var renamed = map[string]string{"npm-cli": "npm", "npx-cli": "npx", "yarn-berry": "yarn"}

// Program is the name a person would use for a process: "tsc", not "node".
func Program(p *model.Proc) string {
	if p == nil || len(p.Args) == 0 || p.Args[0] == "" {
		return "?"
	}
	name := strings.TrimPrefix(path.Base(p.Args[0]), "-")
	if !interpreters.MatchString(name) {
		if i := strings.IndexByte(name, ' '); i > 0 { // a process that renamed itself: "npm ci"
			name = name[:i]
		}
		return strings.TrimSuffix(name, ":")
	}
	if shells.MatchString(name) {
		if inline(p.Args) != "" {
			return name
		}
	}
	for i := 1; i < len(p.Args); i++ {
		a := p.Args[i]
		switch {
		case shells.MatchString(name) && strings.HasPrefix(a, "-") && strings.HasSuffix(a, "o"):
			i++ // -o pipefail
		case a == "-c" || a == "-e" || a == "-p" || a == "--eval" || strings.HasPrefix(name, "python") && strings.HasPrefix(a, "-") && strings.HasSuffix(a, "c"):
			return name
		case (a == "-m" || a == "-jar") && i+1 < len(p.Args):
			return strings.TrimSuffix(path.Base(p.Args[i+1]), ".jar")
		case a == "-r" || a == "--require" || a == "--import" || a == "--loader" || a == "-cp" || a == "-classpath":
			i++
		case strings.HasPrefix(a, "-") || a == "":
		case name == "java":
			return a[strings.LastIndexByte(a, '.')+1:]
		default:
			return script(a, name)
		}
	}
	return name
}

func script(file, interp string) string {
	base := path.Base(file)
	if ext := path.Ext(base); ext != base {
		base = strings.TrimSuffix(base, ext)
	}
	if n := renamed[base]; n != "" {
		return n
	}
	if i := strings.LastIndex(file, "node_modules/"); i >= 0 {
		parts := strings.Split(file[i+len("node_modules/"):], "/")
		switch {
		case parts[0] == ".bin" && len(parts) > 1:
			return base
		case strings.HasPrefix(parts[0], "@") && len(parts) > 1:
			return parts[0] + "/" + parts[1]
		case dullScript.MatchString(base):
			return parts[0]
		}
	}
	if dullScript.MatchString(base) {
		return interp + " " + path.Base(file)
	}
	return base
}

var source = regexp.MustCompile(`\.(c|cc|cpp|cxx|m|mm|s|S|rs|zig|swift|java|ts|tsx|js|mjs|py)$`)

// Detail says what this one run of a program worked on: a package, a source file, a subcommand.
func Detail(p *model.Proc) string {
	if p == nil || len(p.Args) < 2 {
		return ""
	}
	after := func(flags ...string) string {
		for i, a := range p.Args[1:] {
			for _, f := range flags {
				if a == f && i+2 < len(p.Args) {
					return p.Args[i+2]
				}
			}
		}
		return ""
	}
	word := func() string {
		for _, a := range p.Args[1:] {
			if !strings.HasPrefix(a, "-") && !strings.ContainsAny(a, " /=") {
				return a
			}
		}
		return ""
	}
	switch name := Program(p); name {
	case "compile", "asm", "vet", "cover":
		return after("-p")
	case "rustc", "clippy-driver":
		return after("--crate-name")
	case "gcc", "g++", "cc", "c++", "clang", "clang++", "cc1", "cc1plus", "as", "tsc", "javac", "swiftc":
		for _, a := range p.Args[1:] {
			if source.MatchString(a) && !strings.HasPrefix(a, "-") {
				return path.Base(a)
			}
		}
	case "git", "go", "cargo", "docker", "kubectl", "apt-get", "apt", "pip", "pip3", "make", "ninja", "gh", "brew", "dpkg", "uv", "poetry", "bundle", "gem", "terraform", "helm":
		return word()
	case "npm", "yarn", "pnpm", "bun", "npx":
		var words []string
		seen := name != Program(&model.Proc{Args: p.Args[:1]}) // started through node: skip the script itself
		for _, a := range p.Args[1:] {
			if seen {
				seen = false
				continue
			}
			if strings.HasPrefix(a, "-") {
				continue
			}
			if words = append(words, a); len(words) == 2 {
				break
			}
		}
		return clip(strings.Join(words, " "), 40)
	case "sh", "bash", "dash", "zsh", "node", "python", "python3", "perl", "ruby":
		if s := inline(p.Args); s != "" {
			return clip(s, 60)
		}
		return clip(after("-e", "--eval"), 60)
	}
	return ""
}

func clip(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return s
}

var secretArg = regexp.MustCompile(`(?i)^(--?[\w-]*(?:token|password|passwd|secret|api-?key|access-?key|credentials?|auth)[\w-]*)(=|:)(.+)$`)
var secretFlag = regexp.MustCompile(`(?i)^--?[\w-]*(?:token|password|passwd|secret|api-?key|access-?key|auth)$`)
var secretText = []*regexp.Regexp{
	regexp.MustCompile(`(?i)((?:token|password|passwd|secret|api[-_]?key|access[-_]?key|authtoken)["']?\s*[=:]\s*["']?)([^\s"'&;]+)`),
	regexp.MustCompile(`(?i)(authorization["']?\s*[:=]\s*["']?(?:bearer|basic|token)?\s*)([^\s"']+)`),
	regexp.MustCompile(`(://[^/\s:@]*:)([^/\s@]+)(@)`),
	regexp.MustCompile(`()\b((?:gh[pousr]_|github_pat_|glpat-|npm_|sk-|xox[abpr]-|AKIA|ASIA|AIza|pypi-|hf_)[A-Za-z0-9_-]{12,})`),
	regexp.MustCompile(`()\b(eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*)`),
}

const hidden = "•••"

// Redact hides tokens and passwords in a command line.
func Redact(args []string) []string {
	out := make([]string, len(args))
	hide := false
	for i, a := range args {
		switch {
		case hide && !strings.HasPrefix(a, "-"):
			a = hidden
		case secretArg.MatchString(a):
			a = secretArg.ReplaceAllString(a, "${1}${2}"+hidden)
		default:
			for _, re := range secretText {
				tail := ""
				if re.NumSubexp() == 3 {
					tail = "${3}"
				}
				a = re.ReplaceAllString(a, "${1}"+hidden+tail)
			}
		}
		hide = secretFlag.MatchString(args[i])
		out[i] = a
	}
	return out
}

// Clean makes a recording safe to keep and share: no tokens, and the home directory becomes "~".
func Clean(r *model.Run) {
	home := r.Home
	short := func(s string) string {
		if home == "" || home == "/" {
			return s
		}
		if s == home {
			return "~"
		}
		if rest, ok := strings.CutPrefix(s, home+"/"); ok {
			return "~/" + rest
		}
		return s
	}
	args := func(a []string) []string {
		a = Redact(a)
		if home != "" && home != "/" {
			for i := range a {
				a[i] = strings.ReplaceAll(a[i], home+"/", "~/")
			}
		}
		return a
	}
	r.Command, r.Dir = args(r.Command), short(r.Dir)
	for _, p := range r.Procs {
		p.Args, p.Exe, p.Dir = args(p.Args), short(p.Exe), short(p.Dir)
	}
	for _, f := range r.Files {
		f.Path = short(f.Path)
	}
	for i := range r.Alerts {
		r.Alerts[i].Path = short(r.Alerts[i].Path)
	}
	r.Home = ""
}
