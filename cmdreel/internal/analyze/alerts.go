package analyze

import (
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

type rule struct {
	re    *regexp.Regexp // of the path, with ~ for the home directory
	what  string
	usual string // programs that are expected to do this
	level string
}

func r(re, what, usual string) rule {
	return rule{regexp.MustCompile("^" + re + "$"), what, usual, "high"}
}

var secretRules = []rule{
	r(`~/\.ssh/id_[^.]*`, "an SSH private key", "ssh ssh-add ssh-agent ssh-keygen scp sftp"),
	r(`~/\.ssh/.*\.(pem|key)`, "an SSH private key", "ssh ssh-add ssh-agent ssh-keygen"),
	r(`~/\.aws/(credentials|sso/.*|cli/cache/.*)`, "AWS credentials", "aws terraform sam cdk pulumi"),
	r(`~/\.npmrc`, "the npm settings, which can hold a token", "npm npx yarn pnpm bun corepack"),
	r(`~/\.netrc`, "saved logins (.netrc)", "curl git git-remote-https wget ftp pip go"),
	r(`~/\.git-credentials`, "saved Git passwords", "git git-credential-store"),
	r(`~/\.docker/config\.json`, "Docker logins", "docker docker-buildx docker-compose buildctl podman skopeo"),
	r(`~/\.kube/config`, "Kubernetes credentials", "kubectl helm k9s kustomize flux argocd"),
	r(`~/\.config/gh/hosts\.yml`, "the GitHub CLI login", "gh"),
	r(`~/\.config/gcloud/(credentials\.db|access_tokens\.db|application_default_credentials\.json|legacy_credentials/.*)`, "Google Cloud credentials", "gcloud gsutil bq terraform"),
	r(`~/\.azure/(msal_token_cache.*|accessTokens\.json)`, "Azure credentials", "az terraform"),
	r(`~/\.gnupg/private-keys.*/.+`, "a GPG private key", "gpg gpg-agent gpg2"),
	r(`~/\.(pypirc|cargo/credentials(\.toml)?|gem/credentials)`, "a package registry token", "twine cargo gem uv poetry"),
	r(`~/(\.config/(google-chrome|chromium|BraveSoftware|microsoft-edge)|\.mozilla/firefox)/.*(Cookies|Login Data|key4\.db|logins\.json|cookies\.sqlite)`, "browser passwords or cookies", "chrome chromium firefox brave msedge"),
	r(`~/(\.config/solana/id\.json|\.bitcoin/wallet\.dat|\.electrum/wallets/.*|\.ethereum/keystore/.*|\.config/Exodus/.*)`, "a crypto wallet", "solana bitcoind electrum geth"),
	r(`~/\.(bash|zsh|python|node_repl|psql|mysql)_history`, "command history", "bash zsh python python3 node psql mysql fish"),
	r(`/etc/shadow`, "the system password hashes", "sudo su login passwd unix_chkpwd useradd usermod groupadd chpasswd chage adduser dpkg apt-get"),
	{regexp.MustCompile(`(^|/)\.env(\.(local|production|development|prod|dev))?$`), "a .env file", "", "note"},
}

var otherMemory = regexp.MustCompile(`^/proc/(\d+)/(mem|environ)$`)

var startRules = []rule{
	r(`~/\.(bashrc|bash_profile|bash_login|profile|zshrc|zprofile|zshenv|config/fish/.*\.fish)`, "a shell start-up file", ""),
	r(`~/\.ssh/(authorized_keys|config)`, "who can log in over SSH", "ssh-copy-id"),
	r(`~/\.config/(autostart|systemd/user)/.+`, "programs that start with the session", "systemctl"),
	r(`(/etc/cron[^/]*|/var/spool/cron)(/.+)?`, "scheduled tasks", "dpkg crontab"),
	r(`/(etc|usr/lib|lib)/systemd/system/.+`, "system services", "dpkg systemctl deb-systemd-helper"),
	r(`/etc/(ld\.so\.preload|sudoers|sudoers\.d/.+|passwd|rc\.local)`, "a system security file", "dpkg useradd usermod groupadd passwd adduser visudo"),
	r(`~/\.(claude|cursor|codex|gemini)/.*(settings|hooks|mcp|config).*`, "the settings of an AI agent", "claude cursor codex gemini"),
	{regexp.MustCompile(`/\.git/hooks/[^.]+$`), "a Git hook, which runs on later Git commands", "git husky lefthook pre-commit", "note"},
	{regexp.MustCompile(`/\.github/workflows/.+\.ya?ml$`), "a GitHub workflow", "git", "note"},
	{regexp.MustCompile(`/\.vscode/(tasks|settings)\.json$`), "editor settings that can run commands", "git code", "note"},
}

// inside installed packages, a hook or a workflow file is only a file
var thirdParty = regexp.MustCompile(`/(node_modules|site-packages|vendor|\.cargo/registry|pkg/mod)/`)

func tilde(p, home string) string {
	if home != "" && home != "/" {
		if rest, ok := strings.CutPrefix(p, home+"/"); ok {
			return "~/" + rest
		}
	}
	return p
}

// Secret returns the test the recorder uses to pick reads worth remembering.
func Secret(home string) func(path, exe string) bool {
	return func(p, _ string) bool {
		if strings.HasPrefix(p, "/usr/") || strings.HasPrefix(p, "/lib") {
			return false
		}
		if strings.HasPrefix(p, "/proc/") {
			return otherMemory.MatchString(p)
		}
		q := tilde(p, home)
		for _, r := range secretRules {
			if r.re.MatchString(q) {
				return true
			}
		}
		return false
	}
}

func usual(list string, p *model.Proc) bool {
	names := strings.Fields(list)
	return p != nil && (slices.Contains(names, Program(p)) || len(p.Args) > 0 && slices.Contains(names, path.Base(p.Args[0])) && !interpreters.MatchString(path.Base(p.Args[0])) ||
		len(p.Args) > 0 && Program(p) == path.Base(p.Args[0]) && slices.Contains(names, path.Base(p.Args[0])))
}

// Alerts replaces the raw observations of the recorder with findings for people. Call it before Clean.
func Alerts(run *model.Run) {
	raw := run.Alerts
	run.Alerts = []model.Alert{}
	seen := map[string]bool{}
	add := func(a model.Alert) {
		k := a.Kind + a.Path + a.Text
		if !seen[k] {
			seen[k] = true
			run.Alerts = append(run.Alerts, a)
		}
	}
	at := func(id int) *model.Proc {
		if id >= 0 && id < len(run.Procs) {
			return run.Procs[id]
		}
		return nil
	}
	for _, a := range raw {
		p := at(a.Proc)
		if m := otherMemory.FindStringSubmatch(a.Path); m != nil {
			if p != nil && m[1] == fmt.Sprint(p.PID) {
				continue
			}
			what := "the memory"
			a.Level = "high"
			if m[2] == "environ" {
				what, a.Level = "the environment variables", "note"
			}
			a.Kind, a.Text = "memory-read", fmt.Sprintf("%s read %s of another process", Program(p), what)
			add(a)
			continue
		}
		q := tilde(a.Path, run.Home)
		for _, r := range secretRules {
			if r.re.MatchString(q) {
				if !usual(r.usual, p) {
					a.Level, a.Text = r.level, fmt.Sprintf("%s read %s", Program(p), r.what)
					add(a)
				}
				break
			}
		}
	}
	for _, f := range run.Files {
		if thirdParty.MatchString(f.Path) || f.Dir || f.Kind == model.Temp || f.Kind == model.Deleted {
			continue
		}
		q := tilde(f.Path, run.Home)
		for _, r := range startRules {
			if r.re.MatchString(q) {
				if p := at(f.Proc); !usual(r.usual, p) {
					add(model.Alert{Level: r.level, Kind: "persistence", Text: fmt.Sprintf("%s changed %s", Program(p), r.what), Path: f.Path, Proc: f.Proc, T: f.T})
				}
				break
			}
		}
	}
	for _, c := range run.Conns {
		if c.Proto == "unix" && !usual("docker docker-buildx docker-compose dockerd compose podman", at(c.Proc)) {
			add(model.Alert{Level: "high", Kind: "docker", Text: Program(at(c.Proc)) + " talked to the Docker daemon, which controls this whole machine", Path: c.Addr, Proc: c.Proc, T: c.T})
		}
	}
	if run.Leftover > 0 {
		var names []string
		id, t := 0, run.Duration
		for _, p := range run.Procs {
			if p.Alive && !slices.Contains(names, Program(p)) {
				names, id = append(names, Program(p)), p.ID
			}
		}
		word := "is"
		if run.Leftover > 1 {
			word = "are"
		}
		add(model.Alert{Level: "note", Kind: "leftover", Text: strings.Join(names, ", ") + " " + word + " still running after the command ended", Proc: id, T: t})
	}
	run.Alerts = group(run.Alerts)
	slices.SortStableFunc(run.Alerts, func(a, b model.Alert) int { return strings.Compare(a.Level, b.Level) }) // high before note
}

// group keeps the first three findings that say the same thing and counts the rest.
func group(in []model.Alert) []model.Alert {
	const most = 3
	count := map[string]int{}
	out := []model.Alert{}
	last := map[string]int{}
	for _, a := range in {
		if count[a.Text]++; count[a.Text] <= most {
			last[a.Text] = len(out)
			out = append(out, a)
		}
	}
	for text, n := range count {
		if n > most {
			i := last[text]
			out[i].Text = fmt.Sprintf("%s, and %d more like it", text, n-most+1)
			out[i].Path = ""
		}
	}
	return out
}
