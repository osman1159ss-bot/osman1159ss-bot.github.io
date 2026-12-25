package main

import (
	"os"

	"golang.org/x/sys/unix"
)

func terminal() (bool, int) {
	ws, err := unix.IoctlGetWinsize(2, unix.TIOCGWINSZ)
	if err != nil {
		return false, 100
	}
	return true, int(ws.Col)
}

// detach lets go of the terminal and of any pipe, so that nobody waits for the recorder.
func detach() {
	unix.Setsid()
	os.Chdir("/")
	if null, err := os.OpenFile("/dev/null", os.O_RDWR, 0); err == nil {
		for fd := 0; fd < 3; fd++ {
			unix.Dup3(int(null.Fd()), fd, 0)
		}
	}
}
