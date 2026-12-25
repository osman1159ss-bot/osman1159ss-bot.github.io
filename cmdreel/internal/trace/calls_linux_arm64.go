package trace

import "golang.org/x/sys/unix"

type openCall struct {
	nr    uint32
	flags int
}

var openCalls = []openCall{{unix.SYS_OPENAT, 2}, {unix.SYS_OPENAT2, -1}}

var plainCalls = commonCalls

func legacy(nr uint64, a [6]uint64) (uint64, [6]uint64) {
	if nr == unix.SYS_RENAMEAT {
		return unix.SYS_RENAMEAT2, [6]uint64{a[0], a[1], a[2], a[3]}
	}
	return nr, a
}
