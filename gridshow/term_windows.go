package main

import (
	"os"

	"golang.org/x/sys/windows"
)

// prepare lets an older Windows console understand colors. It returns how to undo that.
func prepare(f *os.File) func() {
	h := windows.Handle(f.Fd())
	var mode uint32
	if windows.GetConsoleMode(h, &mode) != nil {
		return func() {}
	}
	windows.SetConsoleMode(h, mode|windows.ENABLE_PROCESSED_OUTPUT|windows.ENABLE_VIRTUAL_TERMINAL_PROCESSING)
	cp, _ := windows.GetConsoleOutputCP()
	windows.SetConsoleOutputCP(65001)
	return func() {
		windows.SetConsoleOutputCP(cp)
		windows.SetConsoleMode(h, mode)
	}
}
