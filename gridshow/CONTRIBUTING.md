# Write a show

A show is a function that tells actors where to be and when. You do not think about SVG, GIF or terminals.

1. Make `internal/shows/show_NAME.go` with `func NAME(p *Play)`. Start from
   [`show_ripple.go`](internal/shows/show_ripple.go).
2. Add a line to [`all.go`](internal/shows/all.go).
3. Watch it: `go run . demo -s NAME`, or `go run . demo -s NAME -o show.svg` and open the file.
4. `go test ./...`

## What you have

The stage is 820 wide and 220 high. `p.Active` has the days with contributions, and each one stands on its square:

```go
for _, c := range p.Active {
	c.X, c.Y       // its home
	c.Col, c.Row   // week and day of the week
	c.Day.Count    // contributions
	c.Day.Level    // 1 to 4
}
```

`p.Cols` has all days by week, `p.Best(10)` the ten busiest days, and `p.Add(shape, color, x, y)` brings somebody new
on stage. Every actor understands these, always forward in time:

```go
a.To(t, x, y)            // be here at second t, on a straight line from the last place
a.Stay(t)                // stay until t
a.Jump(t, x, y)          // be somewhere else at once
a.Turn(t, degrees)       // StayTurned(t)
a.Size(t, 1.2, 1.2)      // StaySize(t)
a.Fade(t, 0.5)           // StayFaded(t), Show(t), Hide(t)
a.Paint(t, stage.Gold)
```

Useful: `glide` (with an easing), `arc` (a throw), `pop`, `p.City` (weeks fall down into towers) and `p.Rise`,
`p.Curtain` (everybody comes home in a wave), `p.Away` (hides the empty graph for a while), `stage.Pixels` (a picture
made of letters), `stage.Text`.

## What makes a good one

- The graph matters. Somebody with one busy month should see another show than somebody with a steady year.
- It has a beginning, a surprise and an end, in 10 to 30 seconds.
- **At the end every day is back on its square.** A test checks this for empty, sparse and full years.
- Use `p.Between`, `p.IntN` and `p.Shuffle` for chance, never `math/rand` or the order of a map. The same day has to
  give the same show.
- Name colors by their role (`stage.Red`, `stage.Dim`) so that every theme and dark pages work.
- No brands, no characters from games or films, nothing that could hurt somebody who sees it on a profile.
