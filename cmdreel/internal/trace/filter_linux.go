package trace

import (
	"runtime"
	"unsafe"

	"golang.org/x/sys/unix"
)

// The filter makes the kernel stop a process only at the system calls that
// matter here. Everything else, reads and writes above all, runs at full speed.

const (
	offNr    = 0
	offArch  = 4
	offArgs  = 16
	auditX64 = 0xC000003E
	auditA64 = 0xC00000B7
)

func argLo(i int) uint32 { return uint32(offArgs + 8*i) }
func argHi(i int) uint32 { return uint32(offArgs + 8*i + 4) }

const writeFlags = unix.O_WRONLY | unix.O_RDWR | unix.O_CREAT | unix.O_TRUNC

func nativeArch() uint32 {
	if runtime.GOARCH == "arm64" {
		return auditA64
	}
	return auditX64
}

func buildFilter(reads bool) []unix.SockFilter {
	stmt := func(code uint16, k uint32) unix.SockFilter { return unix.SockFilter{Code: code, K: k} }
	jump := func(code uint16, k uint32, jt, jf uint8) unix.SockFilter {
		return unix.SockFilter{Code: code, Jt: jt, Jf: jf, K: k}
	}
	const (
		ld   = unix.BPF_LD | unix.BPF_W | unix.BPF_ABS
		jeq  = unix.BPF_JMP | unix.BPF_JEQ | unix.BPF_K
		jset = unix.BPF_JMP | unix.BPF_JSET | unix.BPF_K
		ret  = unix.BPF_RET | unix.BPF_K
	)
	allow := stmt(ret, unix.SECCOMP_RET_ALLOW)
	stop := stmt(ret, unix.SECCOMP_RET_TRACE)
	f := []unix.SockFilter{
		stmt(ld, offArch),
		jump(jeq, nativeArch(), 1, 0),
		allow, // 32-bit programs run, but are not recorded in detail
		stmt(ld, offNr),
	}
	// opens: stop for writes; for reads only when asked to
	for _, o := range openCalls {
		if reads || o.flags < 0 {
			f = append(f, jump(jeq, o.nr, 0, 1), stop)
			continue
		}
		f = append(f, jump(jeq, o.nr, 0, 4), stmt(ld, argLo(o.flags)), jump(jset, writeFlags, 0, 1), stop, allow)
	}
	// sendto counts only with an address: otherwise it is plain data on a known connection
	f = append(f, jump(jeq, unix.SYS_SENDTO, 0, 6),
		stmt(ld, argLo(4)), jump(jeq, 0, 0, 2), stmt(ld, argHi(4)), jump(jeq, 0, 1, 0), stop, allow)
	for _, nr := range plainCalls {
		f = append(f, jump(jeq, nr, 0, 1), stop)
	}
	return append(f, allow)
}

// installFilter applies the filter to every thread of this process.
func installFilter(reads bool) error {
	f := buildFilter(reads)
	prog := unix.SockFprog{Len: uint16(len(f)), Filter: &f[0]}
	const flags = unix.SECCOMP_FILTER_FLAG_TSYNC
	try := func() unix.Errno {
		_, _, e := unix.Syscall(unix.SYS_SECCOMP, unix.SECCOMP_SET_MODE_FILTER, flags, uintptr(unsafe.Pointer(&prog)))
		return e
	}
	e := try()
	if e == unix.EACCES || e == unix.EPERM { // not privileged: promise not to gain privileges
		if err := unix.Prctl(unix.PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0); err != nil {
			return err
		}
		e = try()
	}
	runtime.KeepAlive(f)
	if e != 0 {
		return e
	}
	return nil
}
