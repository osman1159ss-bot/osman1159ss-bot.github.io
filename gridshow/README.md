# gridshow

**Your GitHub contribution graph puts on a different show every day.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dragon-dark.svg">
  <img alt="A dragon flies through a contribution graph, eats it, and breathes it back" src="docs/dragon.svg" width="100%">
</picture>

Yesterday a dragon ate your year. Today it is a rocket, tomorrow a cat on the rooftops of your best weeks. Every
square is an actor, and every show is a small simulation that runs on *your* graph, so no two people see the same one.

[**Try every show in your browser**](https://osman1159ss-bot.github.io/gridshow/), with your own name on the graph.

## Put it on your profile

In a clone of your profile repository (the one with the same name as you):

```sh
curl -fsSL https://github.com/osman1159ss-bot/gridshow/raw/main/install.sh | sh
gridshow init --readme
```

Commit, push, and start the workflow once under **Actions**. From then on there is a new show every morning, and
shows that are added here later reach you without doing anything.

<details>
<summary>By hand, without installing anything</summary>

Save this as `.github/workflows/gridshow.yml`:

```yaml
name: gridshow
on:
  schedule: [{ cron: "17 4 * * *" }]
  workflow_dispatch:
permissions: { contents: write }
jobs:
  show:
    runs-on: ubuntu-latest
    steps:
      - uses: osman1159ss-bot/gridshow@v0
```

And this in `README.md`, with your name in place of `YOU`:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YOU/YOU/gridshow/gridshow-dark.svg">
  <img alt="My contribution graph puts on a different show every day" src="https://raw.githubusercontent.com/YOU/YOU/gridshow/gridshow.svg" width="100%">
</picture>
```

</details>

## On the programme

**Liftoff.** The best days build a rocket. It leaves. They come home as shooting stars.
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/rocket-dark.svg"><img alt="Liftoff" src="docs/rocket.svg" width="100%"></picture>

**Wrecking ball.** The weeks become towers. A crane arrives with other plans.
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/wrecking-dark.svg"><img alt="Wrecking ball" src="docs/wrecking.svg" width="100%"></picture>

**Aquarium.** The water rises and every day swims off as a fish. Something big passes by.
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/aquarium-dark.svg"><img alt="Aquarium" src="docs/aquarium.svg" width="100%"></picture>

<details>
<summary><b>Four more</b>: Rooftops, Garden, Stargazing, Abduction</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/rooftops-dark.svg"><img alt="Rooftops" src="docs/rooftops.svg" width="100%"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/garden-dark.svg"><img alt="Garden" src="docs/garden.svg" width="100%"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/stars-dark.svg"><img alt="Stargazing" src="docs/stars.svg" width="100%"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/abduction-dark.svg"><img alt="Abduction" src="docs/abduction.svg" width="100%"></picture>

</details>

And also: Black hole, Murmuration, Breaker, Blocks, Sand, Night train, Fireworks, Game of life, Music box, Ants,
Tornado, Downpour, Dragon and Ripples. Everybody has an order of their own and sees every show once before one comes
back. At New Year there are fireworks for all.

## In your terminal

```sh
gridshow                    # play today's show for the git repository you are in
gridshow torvalds           # play it for somebody on GitHub
gridshow --text HELLO       # play it with a word
gridshow demo -s dragon     # this show, with a year that is made up
gridshow list               # all of them
gridshow torvalds -o show.svg -o show.gif -o show.png
```

It is one file without dependencies, for Linux, macOS and Windows. Take it from the
[releases](https://github.com/osman1159ss-bot/gridshow/releases), use `install.sh` as above, or
`go install github.com/osman1159ss-bot/gridshow@latest`.

Themes: `github`, `ocean`, `sunset`, `candy`, `autumn`, `violet`, `mono`. A file with `dark` in its name is drawn for
dark pages.

## The action

| Input | Default | |
|---|---|---|
| `user` | owner of the repository | Whose graph it is |
| `show` | `today` | Always this show instead of a new one each day |
| `theme` | `github` | One of the themes above |
| `output` | `gridshow.svg` and `gridshow-dark.svg` | Files to write, one on each line: `.svg`, `.gif`, `.png` |
| `branch` | `gridshow` | Where the files go. Empty: only into the workspace |
| `version` | `latest` | Pin it, such as `0.1.0`, if you do not want new shows by themselves |

## Questions

**What does it do to my repository?** It puts two pictures on a branch called `gridshow` that has no history, and
replaces that branch each day. It never touches a branch that it did not make, and it adds nothing to your graph.

**What does it read?** The public contribution graph, from GitHub, with the token that the workflow already has. There
is no server and no tracking.

**Does the picture need JavaScript?** No. It is an SVG with CSS animations, about 100 KB on its way to the browser. For
visitors who ask their system for less motion it stands still.

**It stopped after two months.** GitHub switches off scheduled workflows in public repositories without any activity
for 60 days. It sends a mail first, and one click under Actions turns it on again.

**Private contributions?** They are counted if you show them on your profile
(Settings, Public profile, "Include private contributions").

## Write a show

A show is one Go function, and [the shortest one](internal/shows/show_ripple.go) has 30 lines. See
[CONTRIBUTING.md](CONTRIBUTING.md). Your show plays on every profile that uses gridshow. Ideas without code are
welcome [as an issue](https://github.com/osman1159ss-bot/gridshow/issues/new/choose) too.

[Roadmap](ROADMAP.md) · [MIT license](LICENSE) · Not made by GitHub
