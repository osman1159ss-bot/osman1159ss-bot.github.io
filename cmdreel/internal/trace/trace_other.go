//go:build !linux

package trace

import (
	"errors"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// Options for Run.
type Options struct {
	Args     []string
	Reads    bool
	Secret   func(path, exe string) bool
	Report   func(*model.Run)
	Released func()
}

var errOS = errors.New("recording works on Linux only for now")

// ErrNotFound is returned when the program does not exist.
var ErrNotFound = errors.New("command not found")

// Exec is only used on Linux.
func Exec(bool, string, []string) error { return errOS }

// Run is only available on Linux.
func Run(Options) error { return errOS }
