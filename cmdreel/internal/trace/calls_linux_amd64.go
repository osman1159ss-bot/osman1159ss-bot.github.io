package trace

import "golang.org/x/sys/unix"

type openCall struct {
	nr    uint32
	flags int // argument that holds the flags, -1 when it must be read from memory
}

var openCalls = []openCall{{unix.SYS_OPENAT, 2}, {unix.SYS_OPEN, 1}, {unix.SYS_OPENAT2, -1}, {unix.SYS_CREAT, -1}}

var plainCalls = append([]uint32{
	unix.SYS_RENAME, unix.SYS_UNLINK, unix.SYS_RMDIR, unix.SYS_MKDIR, unix.SYS_LINK, unix.SYS_SYMLINK,
}, commonCalls...)

// legacy maps the old calls to their "at" form.
func legacy(nr uint64, a [6]uint64) (uint64, [6]uint64) {
	cwd := uint64(atCwd)
	switch nr {
	case unix.SYS_OPEN:
		return unix.SYS_OPENAT, [6]uint64{cwd, a[0], a[1]}
	case unix.SYS_CREAT:
		return unix.SYS_OPENAT, [6]uint64{cwd, a[0], unix.O_CREAT | unix.O_WRONLY | unix.O_TRUNC}
	case unix.SYS_RENAME:
		return unix.SYS_RENAMEAT2, [6]uint64{cwd, a[0], cwd, a[1]}
	case unix.SYS_RENAMEAT:
		return unix.SYS_RENAMEAT2, [6]uint64{a[0], a[1], a[2], a[3]}
	case unix.SYS_UNLINK:
		return unix.SYS_UNLINKAT, [6]uint64{cwd, a[0]}
	case unix.SYS_RMDIR:
		return unix.SYS_UNLINKAT, [6]uint64{cwd, a[0], unix.AT_REMOVEDIR}
	case unix.SYS_MKDIR:
		return unix.SYS_MKDIRAT, [6]uint64{cwd, a[0]}
	case unix.SYS_LINK:
		return unix.SYS_LINKAT, [6]uint64{cwd, a[0], cwd, a[1]}
	case unix.SYS_SYMLINK:
		return unix.SYS_SYMLINKAT, [6]uint64{a[0], cwd, a[1]}
	}
	return nr, a
}
