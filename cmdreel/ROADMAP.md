# Roadmap

**Goal: 300,000 downloads** of the release files, as GitHub counts them. Real ones only: no scripts that
download in a loop, no paid stars.

## How that can happen

One person installs a tool once. A CI job installs it on every run. About 200 active repositories that run the
action 10 times a day are 2,000 downloads a day, which is 300,000 in five months. So the order of work is:
make one look at a replay convincing, then make the action worth keeping.

| Step | Downloads | What has to be true |
|---|--:|---|
| 1 | 1,000 | People try it on their own command and it just works |
| 2 | 10,000 | macOS works, and `npx cmdreel npm install` works without an install |
| 3 | 50,000 | The first well-known projects keep the action in their CI |
| 4 | 300,000 | A few hundred repositories use the lock file on every run |

If step 1 or 2 stalls, the tool is not useful enough yet, and that gets fixed before anything is promoted.

## Next

- [ ] **0.2** A comment on the pull request when a build starts to do something new or gets slower
- [ ] **0.2** Signed releases with build provenance
- [ ] **0.3** macOS: programs, time and critical path first, then files and network
- [ ] **0.3** Packages: npm, PyPI, Homebrew, AUR, Nix
- [ ] **0.4** Compare two replays side by side in the page
- [ ] **0.4** `io_uring`, and work done by `docker build`
- [ ] **0.5** Windows

## Not planned

- Blocking. A half-good sandbox is worse than none.
- Accounts, telemetry, or a server that recordings are sent to.
