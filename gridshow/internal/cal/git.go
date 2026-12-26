//go:build !js

package cal

import (
	"fmt"
	"os/exec"
	"strings"
	"time"
)

// Git counts the commits in a local repository. An empty author means everybody.
func Git(dir, author string, today time.Time) (*Calendar, error) {
	args := []string{"-C", dir, "log", "--all", "--no-merges", "--date=format:%Y-%m-%d", "--format=%ad", "--since=" + today.AddDate(0, 0, -380).Format(layout)}
	if author != "" {
		args = append(args, "--fixed-strings", "--author="+author)
	}
	out, err := exec.Command("git", args...).Output()
	if err != nil {
		if ee, ok := err.(*exec.ExitError); ok && len(ee.Stderr) > 0 {
			return nil, fmt.Errorf("git: %s", strings.TrimSpace(strings.SplitN(string(ee.Stderr), "\n", 2)[0]))
		}
		return nil, err
	}
	counts := map[string]int{}
	for _, l := range strings.Fields(string(out)) {
		counts[l]++
	}
	return FromCounts("", counts, today), nil // no address in the data: it may be written to a file
}
