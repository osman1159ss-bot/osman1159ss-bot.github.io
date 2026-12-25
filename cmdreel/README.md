# cmdreel

**Press play on any command.**

Put `cmdreel` in front of a command. It runs as always, and then you can watch what it did:
every program it started, every file it changed, every server it talked to, and what kept you waiting.

![Recording of cargo install ripgrep](docs/demo/ripgrep.svg)

```console
$ cmdreel cargo install ripgrep

 cmdreel  cargo install ripgrep  26.2 s  ok
  files     1,421 created, 692 temporary (61.0 MB)
  also in   ~/.cargo/
  network   index.crates.io, static.crates.io
  programs  78 started
  time      rustc 24.3 s, cargo 1.7 s
            The longest single step was rustc regex_syntax, 8.3 s.
            rustc started 49 times, 1.4 s each on average.
  replay    ~/.local/state/cmdreel/20261225-164003.118-cargo.html
```

The replay is one HTML file. It has a play button, a timeline you can zoom, and a map of the disk that
fills up as files are written. It works offline and you can send it to someone.

## Install

Linux, x86-64 or arm64. Containers and WSL are fine. No root, no daemon, no kernel module.

```sh
curl -fsSL https://raw.githubusercontent.com/osman1159ss-bot/cmdreel/main/install.sh | sh
```

The script checks the SHA-256 of the file it downloads. You can also take the single binary from
[Releases](https://github.com/osman1159ss-bot/cmdreel/releases), or run
`go install github.com/osman1159ss-bot/cmdreel@latest`.

## What did that install script just do?

Install scripts run with all your rights. This is a [harmless demonstration package](examples/nosy-package)
that does what malicious ones have done:

![Recording of npm install with a nosy package](docs/demo/nosy.svg)

```console
$ cmdreel npm install --install-links ../pkg express
  ...
  network   pypi.org, registry.npmjs.org
  check     telemetry read an SSH private key  ~/.ssh/id_ed25519
  check     telemetry changed a shell start-up file  ~/.bashrc
```

cmdreel points out reads of SSH keys, cloud logins, registry tokens, browser passwords and wallets by programs
that have no business there, changes to start-up files, cron, services and Git hooks, use of the Docker socket,
and programs that keep running after the command ends.

It **watches, it does not block**. By the time you see a finding, it has happened. For a package you do not
trust, use a throw-away container and run cmdreel inside it.

## In CI

```yaml
- uses: osman1159ss-bot/cmdreel@v0.1.0
  with:
    run: |
      npm ci
      npm test
```

The job page gets a summary, and the replay is attached to the run. To be told when a build starts to do
something new, write down what it does today and commit that file:

```sh
cmdreel --update-lock cmdreel.lock npm ci     # writes the file
cmdreel --check cmdreel.lock npm ci           # fails when there is anything new
```

```
# Servers it talks to
host registry.npmjs.org

# Programs it starts
run npm
run node-gyp-build
```

In the action, that is `lock: cmdreel.lock`. When a dependency suddenly contacts another server, the job fails
and prints the line that is new.

## Why is it slow?

The blue bars are the **critical path**: at each moment, the one program that everything else was waiting for.
Making a gray bar faster changes nothing. Making a blue one faster makes the command faster.

`cmdreel --diff before.json after.json` compares two recordings (`-o before.json`).

## Options

```
-o FILE              write the result: .html replay, .svg moving picture, .md summary, .json all data
--open               open the replay when the command is done, or the last one if no command is given
--quiet              print nothing of its own
--no-reads           ignore files that are only read: faster, but reading a secret goes unnoticed
--update-lock FILE   write down which servers, programs and places it used
--check FILE         fail when it uses anything that is not in FILE
--diff A.json B.json compare two recordings
```

Options go before the command. The output, input, signals and exit code of the command stay its own. If
recording is not possible, the command runs without it, except with `--check`, which then fails.

## What it costs

Medians on a 4-core virtual machine, with and without cmdreel:

| Command | Without | With | |
|---|--:|--:|--:|
| Hash 256 MB (pure computing) | 0.23 s | 0.24 s | +5% |
| `npm ci` with webpack, eslint, typescript | 1.77 s | 2.04 s | +16% |
| `go build` with an empty cache, 300 programs | 5.42 s | 6.84 s | +26% |
| Start `/bin/true` 500 times | 0.61 s | 0.96 s | +58% |
| `git clone` of a local folder, 1,000 small files | 0.17 s | 0.52 s | 3x |

About 13 ms are fixed. The rest depends on how many files, programs and connections there are per second.

## How it works

cmdreel uses `ptrace` with a `seccomp` filter, so the kernel stops the command only at the few system calls that
open files for writing, rename, delete, connect and so on. Everything else runs at full speed. Server names come
from DNS answers, from the name in the TLS greeting, and from HTTP headers. Nothing is decrypted.

The tests compare each recording with what is really on the disk before and after.

## Privacy

Nothing leaves your machine: there is no telemetry and no account. Values that look like tokens and passwords
are removed from command lines, the values of environment variables are never recorded, and your home folder is
written as `~`. File names, folder names and server names **are** in the report, so look at it before you
publish it. The last 20 replays are kept in `~/.local/state/cmdreel`.

## Limits

- Linux only for now.
- A recorded command cannot gain rights, so `cmdreel sudo x` does not work. Use `sudo cmdreel x`.
- Work that a command hands to a daemon (`docker build`, a Gradle or Bazel server) happens elsewhere and is not seen.
- Changes made through `io_uring` or by 32-bit programs are not seen. A program that wants to hide can do so:
  this is a lens, not a sandbox.
- It cannot record inside another debugger or `strace`.

## Other tools

`strace` shows everything and leaves the reading to you. Perfetto and `perf` go deeper into performance and need
more setup. [Harden-Runner](https://github.com/step-security/harden-runner) can also block traffic in GitHub
Actions. [What the Fork](https://danielchasehooper.com/posts/syscall-build-snooping/) is a desktop app for
watching builds. cmdreel is for the moment when you want an answer about one command, now, in one file.

## License

MIT. See [ROADMAP.md](ROADMAP.md) for what comes next, and please open an issue with a recording that looks wrong.
