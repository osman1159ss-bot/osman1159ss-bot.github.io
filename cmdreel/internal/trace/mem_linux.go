package trace

import (
	"bytes"
	"encoding/binary"
	"net/netip"
	"os"
	"path/filepath"
	"strconv"
	"unsafe"

	"golang.org/x/sys/unix"
)

const (
	atCwd   = 0xffffffffffffff9c // AT_FDCWD as the kernel sees it
	opEntry = 1
	opExit  = 2
	opStop  = 3
)

var commonCalls = []uint32{
	unix.SYS_RENAMEAT, unix.SYS_RENAMEAT2, unix.SYS_UNLINKAT, unix.SYS_MKDIRAT, unix.SYS_LINKAT, unix.SYS_SYMLINKAT,
	unix.SYS_TRUNCATE, unix.SYS_SOCKET, unix.SYS_CONNECT,
}

// syscallInfo mirrors struct ptrace_syscall_info (entry and seccomp form).
type syscallInfo struct {
	op   uint8
	_    [3]uint8
	arch uint32
	ip   uint64
	sp   uint64
	nr   uint64 // return value at a system call exit
	args [6]uint64
	_    uint64
}

func getSyscall(tid int) (syscallInfo, bool) {
	var s syscallInfo
	_, _, e := unix.Syscall6(unix.SYS_PTRACE, unix.PTRACE_GET_SYSCALL_INFO, uintptr(tid), unsafe.Sizeof(s), uintptr(unsafe.Pointer(&s)), 0, 0)
	return s, e == 0
}

func readMem(tid int, addr uint64, buf []byte) int {
	if addr == 0 || len(buf) == 0 {
		return 0
	}
	l := []unix.Iovec{{Base: &buf[0]}}
	l[0].SetLen(len(buf))
	n, err := unix.ProcessVMReadv(tid, l, []unix.RemoteIovec{{Base: uintptr(addr), Len: len(buf)}}, 0)
	if err != nil {
		return 0
	}
	return n
}

func readStr(tid int, addr uint64) string {
	var out []byte
	for len(out) < unix.PathMax {
		buf := make([]byte, min(256, 4096-int(addr&4095))) // never across a page: the next one may not exist
		n := readMem(tid, addr, buf)
		if n <= 0 {
			return ""
		}
		if i := bytes.IndexByte(buf[:n], 0); i >= 0 {
			return string(append(out, buf[:i]...))
		}
		out, addr = append(out, buf[:n]...), addr+uint64(n)
	}
	return ""
}

func readU64(tid int, addr uint64) uint64 {
	var b [8]byte
	if readMem(tid, addr, b[:]) != 8 {
		return 0
	}
	return binary.LittleEndian.Uint64(b[:])
}

// readData reads what a write-like call is about to send.
func readData(tid int, s *syscallInfo, max int) []byte {
	addr, n := s.args[1], s.args[2]
	switch s.nr {
	case unix.SYS_WRITEV:
		return readIov(tid, addr, n, max)
	case unix.SYS_SENDMSG, unix.SYS_SENDMMSG:
		return readIov(tid, readU64(tid, addr+16), readU64(tid, addr+24), max)
	}
	return readUpTo(tid, addr, n, max)
}

func readIov(tid int, iov, count uint64, max int) []byte {
	var out []byte
	for i := uint64(0); i < min(count, 8) && len(out) < max; i++ {
		out = append(out, readUpTo(tid, readU64(tid, iov+16*i), readU64(tid, iov+16*i+8), max-len(out))...)
	}
	return out
}

func readUpTo(tid int, addr, n uint64, max int) []byte {
	buf := make([]byte, min(n, uint64(max)))
	return buf[:readMem(tid, addr, buf)]
}

func readAddr(tid int, ptr, n uint64) (family uint16, addr netip.AddrPort, path string) {
	var b [128]byte
	if n < 2 || readMem(tid, ptr, b[:min(n, 128)]) < 2 {
		return 0, addr, ""
	}
	family = binary.LittleEndian.Uint16(b[:])
	port := binary.BigEndian.Uint16(b[2:])
	switch family {
	case unix.AF_INET:
		addr = netip.AddrPortFrom(netip.AddrFrom4([4]byte(b[4:8])), port)
	case unix.AF_INET6:
		addr = netip.AddrPortFrom(netip.AddrFrom16([16]byte(b[8:24])).Unmap(), port)
	case unix.AF_UNIX:
		p, _, _ := bytes.Cut(b[2:min(n, 128)], []byte{0})
		path = string(p)
	}
	return
}

func resolve(tid int, dirfd uint64, name string) string {
	if name == "" {
		return ""
	}
	if name[0] == '/' {
		return filepath.Clean(name)
	}
	link := "/proc/" + strconv.Itoa(tid) + "/cwd"
	if fd := int32(dirfd); fd != unix.AT_FDCWD {
		link = "/proc/" + strconv.Itoa(tid) + "/fd/" + strconv.Itoa(int(fd))
	}
	base, err := os.Readlink(link)
	if err != nil || base == "" || base[0] != '/' {
		return ""
	}
	return filepath.Join(base, name)
}

// cpuTime is the CPU time of a whole process, dead threads included, in ms.
func cpuTime(pid int) float64 {
	var ts unix.Timespec
	if unix.ClockGettime(int32(^pid<<3|2), &ts) != nil {
		return 0
	}
	return float64(ts.Nano()) / 1e6
}

func rss(pid int) int64 {
	b, err := os.ReadFile("/proc/" + strconv.Itoa(pid) + "/statm")
	if err != nil {
		return 0
	}
	f := bytes.Fields(b)
	if len(f) < 2 {
		return 0
	}
	n, _ := strconv.ParseInt(string(f[1]), 10, 64)
	return n * int64(os.Getpagesize())
}

func peakRSS(pid int) int64 {
	b, err := os.ReadFile("/proc/" + strconv.Itoa(pid) + "/status")
	if err != nil {
		return 0
	}
	_, rest, ok := bytes.Cut(b, []byte("VmHWM:"))
	if !ok {
		return 0
	}
	f := bytes.Fields(rest)
	n, _ := strconv.ParseInt(string(f[0]), 10, 64)
	return n << 10
}
