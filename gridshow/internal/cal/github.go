//go:build !js

package cal

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// GitHub gets calendars from github.com.
type GitHub struct {
	Token string // optional
	API   string // for tests and GitHub Enterprise
	Site  string
}

var login = regexp.MustCompile(`^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$`)

// ErrNoUser means that there is nobody with that name.
var ErrNoUser = errors.New("there is no GitHub user with this name")

// Get returns the last year of a user. With a token it asks the API, otherwise it reads the public profile.
func (g GitHub) Get(ctx context.Context, user string) (*Calendar, error) {
	if !login.MatchString(user) {
		return nil, fmt.Errorf("%q cannot be a GitHub user name", user)
	}
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	var errs []error
	for try := 0; try < 3; try++ {
		if try > 0 {
			select {
			case <-ctx.Done():
				return nil, errors.Join(errs...)
			case <-time.After(time.Duration(try*try) * time.Second):
			}
		}
		if g.Token != "" {
			c, err := g.api(ctx, user)
			if err == nil || errors.Is(err, ErrNoUser) {
				return c, err
			}
			errs = append(errs, err)
		}
		c, err := g.page(ctx, user)
		if err == nil || errors.Is(err, ErrNoUser) {
			return c, err
		}
		errs = append(errs, err)
	}
	return nil, errs[len(errs)-1]
}

const query = `query($login:String!){user(login:$login){login contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}}}}`

func (g GitHub) do(req *http.Request) ([]byte, error) {
	req.Header.Set("User-Agent", "gridshow")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 8<<20))
	if res.StatusCode == http.StatusNotFound {
		return nil, ErrNoUser
	}
	if err == nil && res.StatusCode != http.StatusOK {
		err = fmt.Errorf("%s answered %s", req.URL.Host, res.Status)
	}
	return b, err
}

func (g GitHub) api(ctx context.Context, user string) (*Calendar, error) {
	base := g.API
	if base == "" {
		base = "https://api.github.com/graphql"
	}
	body, _ := json.Marshal(map[string]any{"query": query, "variables": map[string]string{"login": user}})
	req, err := http.NewRequestWithContext(ctx, "POST", base, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+g.Token)
	b, err := g.do(req)
	if err != nil {
		return nil, err
	}
	var out struct {
		Errors []struct{ Type, Message string }
		Data   struct {
			User *struct {
				Login                   string
				ContributionsCollection struct {
					ContributionCalendar struct {
						Weeks []struct {
							ContributionDays []struct {
								Date              string
								ContributionCount int
								ContributionLevel string
							}
						}
					}
				}
			}
		}
	}
	if err := json.Unmarshal(b, &out); err != nil {
		return nil, fmt.Errorf("the GitHub API sent something unexpected: %w", err)
	}
	if out.Data.User == nil {
		if len(out.Errors) > 0 && out.Errors[0].Type != "NOT_FOUND" {
			return nil, errors.New("the GitHub API says: " + out.Errors[0].Message)
		}
		return nil, ErrNoUser
	}
	levels := map[string]int{"NONE": 0, "FIRST_QUARTILE": 1, "SECOND_QUARTILE": 2, "THIRD_QUARTILE": 3, "FOURTH_QUARTILE": 4}
	c := &Calendar{User: out.Data.User.Login}
	for _, w := range out.Data.User.ContributionsCollection.ContributionCalendar.Weeks {
		for _, d := range w.ContributionDays {
			c.Days = append(c.Days, Day{d.Date, d.ContributionCount, levels[d.ContributionLevel]})
		}
	}
	return c, c.Check()
}

func (g GitHub) page(ctx context.Context, user string) (*Calendar, error) {
	base := g.Site
	if base == "" {
		base = "https://github.com"
	}
	req, err := http.NewRequestWithContext(ctx, "GET", base+"/users/"+url.PathEscape(user)+"/contributions", nil)
	if err != nil {
		return nil, err
	}
	b, err := g.do(req)
	if err != nil {
		return nil, err
	}
	return parsePage(user, string(b))
}

var (
	cellTag = regexp.MustCompile(`<td[^>]*data-date="[^>]*>`)
	tipTag  = regexp.MustCompile(`(?s)<tool-tip[^>]*\bfor="([^"]+)"[^>]*>(.*?)</tool-tip>`)
	attr    = regexp.MustCompile(`([a-z-]+)="([^"]*)"`)
	leading = regexp.MustCompile(`^\s*([\d,]+) contribution`)
)

func parsePage(user, page string) (*Calendar, error) {
	counts := map[string]int{}
	for _, m := range tipTag.FindAllStringSubmatch(page, -1) {
		if n := leading.FindStringSubmatch(html.UnescapeString(m[2])); n != nil {
			counts[m[1]], _ = strconv.Atoi(strings.ReplaceAll(n[1], ",", ""))
		}
	}
	c := &Calendar{User: user}
	for _, tag := range cellTag.FindAllString(page, -1) {
		a := map[string]string{}
		for _, m := range attr.FindAllStringSubmatch(tag, -1) {
			a[m[1]] = m[2]
		}
		level, _ := strconv.Atoi(a["data-level"])
		n := counts[a["id"]]
		if n == 0 && level > 0 { // no tooltip: the shade still says that there was something
			n = level
		}
		c.Days = append(c.Days, Day{a["data-date"], n, level})
	}
	if len(c.Days) == 0 {
		return nil, errors.New("the profile page has no contribution graph")
	}
	return c, c.Check()
}
