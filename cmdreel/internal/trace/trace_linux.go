// Package trace runs a command and records what it does, without root.
//
// The command runs under ptrace. A seccomp filter makes the kernel stop it
// only at the few system calls that matter, so most programs barely notice.
package trace

import (
	"errors"
	"fmt"
	"net/netip"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"golang.org/x/sys/unix"

	"github.com/osman1159ss-bot/cmdreel/internal/model"
)

// Options for Run.
type Options struct {
	Args  []string
	Reads bool // record which files are opened for reading
	// Secret says whether opening path for reading should be reported.
	Secret func(path string, exe string) bool
	// Report receives the finished recording. It is called as soon as the command ends;
	// processes it left behind keep running, and Run returns when they are gone too.
	Report func(*model.Run)
	// Released is called after Report when nothing but leftover processes remain.
	Released func()
}

type proc struct {
	*model.Proc
	parent  *proc
	threads map[int]*thread
	socks   map[int]int // fd -> socket type
	watch   map[int]*conn
	budget  int // system call stops left for watching
	cpu0    float64
	ended   bool
}

type thread struct {
	tid  int
	p    *proc
	call *call // waiting for this one to return
}

type call struct {
	nr   uint64
	args [6]uint64
	from string
	to   string
	conn *conn
	dns  bool
}

type conn struct {
	model.Conn
	fd     int
	dns    bool
	sent   bool
	failed bool
}

type tracer struct {
	opt     Options
	run     *model.Run
	t0      time.Time
	on      bool // recording
	root    *proc
	procs   map[int]*proc // by process id, running
	threads map[int]*thread
	early   map[int]unix.WaitStatus // stopped before the parent told about them
	files   *tree
	reads   map[string]bool
	conns   []*conn
	names   map[string]string // address -> name, from DNS

	mu     sync.Mutex // guards live and doneCPU, shared with the sampler
	live   map[int]float64
	doneMS float64
}

const watchBudget = 600

// ErrNotFound is returned when the program does not exist.
var ErrNotFound = errors.New("command not found")

// Exec is the first thing that runs in the new process: it installs the filter and becomes the command.
func Exec(reads bool, path string, args []string) error {
	if err := installFilter(reads); err != nil {
		return fmt.Errorf("cannot install the recording filter: %w", err)
	}
	err := syscall.Exec(path, args, os.Environ())
	if err == syscall.ENOEXEC { // a script without #!, which a shell would run
		err = syscall.Exec("/bin/sh", append([]string{"sh", path}, args[1:]...), os.Environ())
	}
	return err
}

// Run runs the command and records it.
func Run(opt Options) error {
	path, err := exec.LookPath(opt.Args[0])
	if err != nil && !errors.Is(err, exec.ErrDot) {
		return fmt.Errorf("%w: %s", ErrNotFound, opt.Args[0])
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	dir, _ := os.Getwd()
	home, _ := os.UserHomeDir()
	tr := &tracer{
		opt:   opt,
		run:   &model.Run{Procs: []*model.Proc{}, Files: []*model.File{}, Conns: []*model.Conn{}, Samples: []model.Sample{}, Alerts: []model.Alert{}, Format: model.Version, Command: opt.Args, Dir: dir, Home: home, CPUs: runtime.NumCPU(), OS: runtime.GOOS + "/" + runtime.GOARCH},
		procs: map[int]*proc{}, threads: map[int]*thread{}, early: map[int]unix.WaitStatus{},
		files: newTree(), reads: map[string]bool{}, names: map[string]string{}, live: map[int]float64{},
	}
	reads := "0"
	if opt.Reads {
		reads = "1"
	}
	child, err := os.StartProcess("/proc/self/exe", append([]string{"cmdreel", "__exec", reads, path}, opt.Args...), &os.ProcAttr{
		Files: []*os.File{os.Stdin, os.Stdout, os.Stderr},
		Sys:   &syscall.SysProcAttr{Ptrace: true},
	})
	if err != nil {
		return fmt.Errorf("cannot start under ptrace: %w", err)
	}
	pid := child.Pid
	if err := tr.seize(pid); err != nil {
		child.Kill()
		return err
	}
	// the terminal sends ^C to the command itself; other signals are passed on
	signal.Notify(make(chan os.Signal, 1), unix.SIGINT, unix.SIGQUIT)
	signal.Ignore(unix.SIGTTOU)
	sigs := make(chan os.Signal, 4)
	signal.Notify(sigs, unix.SIGTERM, unix.SIGHUP)
	go func() {
		for s := range sigs {
			unix.Kill(pid, s.(syscall.Signal))
		}
	}()
	return tr.loop(pid)
}

const seizeOptions = unix.PTRACE_O_TRACESYSGOOD | unix.PTRACE_O_TRACEFORK | unix.PTRACE_O_TRACEVFORK | unix.PTRACE_O_TRACECLONE |
	unix.PTRACE_O_TRACEEXEC | unix.PTRACE_O_TRACEEXIT | unix.PTRACE_O_TRACESECCOMP | unix.PTRACE_O_EXITKILL

// seize swaps the attachment made at start for a modern one, which keeps ^Z and other stops working.
func (tr *tracer) seize(pid int) error {
	var ws unix.WaitStatus
	if _, err := wait(pid, &ws, unix.WALL); err != nil || !ws.Stopped() {
		return fmt.Errorf("the command did not start: %v", err)
	}
	if _, _, e := unix.Syscall6(unix.SYS_PTRACE, unix.PTRACE_DETACH, uintptr(pid), 0, uintptr(unix.SIGSTOP), 0, 0); e != 0 {
		return e
	}
	if _, err := wait(pid, &ws, unix.WUNTRACED); err != nil {
		return err
	}
	if _, _, e := unix.Syscall6(unix.SYS_PTRACE, unix.PTRACE_SEIZE, uintptr(pid), 0, seizeOptions, 0, 0); e != 0 {
		return fmt.Errorf("ptrace is not allowed here: %w", e)
	}
	tr.root = tr.newProc(pid, nil)
	return unix.Kill(pid, unix.SIGCONT)
}

func wait(pid int, ws *unix.WaitStatus, opts int) (int, error) {
	for {
		n, err := unix.Wait4(pid, ws, opts, nil)
		if err != unix.EINTR {
			return n, err
		}
	}
}

func (tr *tracer) now() float64 {
	if !tr.on {
		return 0
	}
	return float64(time.Since(tr.t0).Microseconds()) / 1000
}

func (tr *tracer) newProc(pid int, parent *proc) *proc {
	p := &proc{Proc: &model.Proc{ID: len(tr.run.Procs), PID: pid, Parent: -1, Start: tr.now(), Forked: true}, parent: parent, threads: map[int]*thread{}, socks: map[int]int{}}
	if parent != nil {
		p.Parent, p.Args, p.Exe, p.Dir = parent.ID, parent.Args, parent.Exe, parent.Dir
	}
	tr.run.Procs = append(tr.run.Procs, p.Proc)
	tr.procs[pid] = p
	tr.newThread(pid, p)
	tr.mu.Lock()
	tr.live[pid] = 0
	tr.mu.Unlock()
	return p
}

func (tr *tracer) newThread(tid int, p *proc) *thread {
	t := &thread{tid: tid, p: p}
	tr.threads[tid], p.threads[tid] = t, t
	return t
}

func (tr *tracer) loop(root int) error {
	stopSampler := make(chan struct{})
	var sampler sync.WaitGroup
	var finished bool
	finish := func(leftover int) {
		if finished {
			return
		}
		finished = true
		close(stopSampler)
		sampler.Wait()
		tr.finish(leftover)
		tr.on = false
		tr.opt.Report(tr.run)
		if tr.opt.Released != nil {
			tr.opt.Released()
		}
	}
	var deadline time.Time // for processes that end just after the command
	for {
		var ws unix.WaitStatus
		opts := unix.WALL
		if !deadline.IsZero() && !finished {
			opts |= unix.WNOHANG
		}
		tid, err := wait(-1, &ws, opts)
		if err == unix.ECHILD {
			finish(0)
			return nil
		}
		if err != nil {
			return err
		}
		if tid == 0 {
			if time.Now().After(deadline) {
				finish(len(tr.procs))
			} else {
				time.Sleep(2 * time.Millisecond)
			}
			continue
		}
		wasOn := tr.on
		tr.handle(tid, ws)
		if tr.on && !wasOn {
			sampler.Add(1)
			go func() { defer sampler.Done(); tr.sample(stopSampler) }()
		}
		if tr.root.ended && deadline.IsZero() {
			tr.run.Duration, tr.run.ExitCode, tr.run.Signal = tr.root.End, tr.root.Exit, tr.root.Signal
			deadline = time.Now().Add(120 * time.Millisecond)
		}
	}
}

func (tr *tracer) handle(tid int, ws unix.WaitStatus) {
	t := tr.threads[tid]
	if ws.Exited() || ws.Signaled() {
		if t != nil {
			tr.gone(t, ws)
		}
		delete(tr.early, tid)
		return
	}
	if !ws.Stopped() {
		return
	}
	if t == nil { // a new process or thread we have not been told about yet: hold it
		tr.early[tid] = ws
		return
	}
	sig, event := ws.StopSignal(), int(ws>>16)
	switch {
	case event == unix.PTRACE_EVENT_STOP:
		if sig == unix.SIGSTOP || sig == unix.SIGTSTP || sig == unix.SIGTTIN || sig == unix.SIGTTOU {
			unix.Syscall6(unix.SYS_PTRACE, unix.PTRACE_LISTEN, uintptr(tid), 0, 0, 0, 0)
			return
		}
		tr.resume(t, 0)
	case event == unix.PTRACE_EVENT_SECCOMP:
		if tr.on && t.call == nil {
			if s, ok := getSyscall(tid); ok {
				tr.enter(t, &s)
			}
		}
		tr.resume(t, 0)
	case sig == unix.SIGTRAP|0x80:
		tr.syscallStop(t)
		tr.resume(t, 0)
	case event == unix.PTRACE_EVENT_FORK, event == unix.PTRACE_EVENT_VFORK, event == unix.PTRACE_EVENT_CLONE:
		if msg, err := unix.PtraceGetEventMsg(tid); err == nil {
			tr.born(t, int(msg))
		}
		tr.resume(t, 0)
	case event == unix.PTRACE_EVENT_EXEC:
		tr.exec(t.p)
		tr.resume(tr.threads[tid], 0)
	case event == unix.PTRACE_EVENT_EXIT:
		tr.leaving(t)
		tr.resume(t, 0)
	case event != 0:
		tr.resume(t, 0)
	default:
		tr.resume(t, int(sig))
	}
}

func (tr *tracer) resume(t *thread, sig int) {
	if t.call != nil || len(t.p.watch) > 0 && tr.on {
		unix.PtraceSyscall(t.tid, sig)
	} else {
		unix.PtraceCont(t.tid, sig)
	}
}

func (tr *tracer) born(t *thread, id int) {
	var child *thread
	if _, err := os.Lstat("/proc/" + strconv.Itoa(t.p.PID) + "/task/" + strconv.Itoa(id)); err == nil {
		child = tr.newThread(id, t.p)
	} else {
		child = tr.newProc(id, t.p).threads[id]
	}
	if ws, ok := tr.early[id]; ok {
		delete(tr.early, id)
		tr.handle(child.tid, ws)
	}
}

func (tr *tracer) exec(p *proc) {
	for tid := range p.threads { // the others are gone, and the caller now has the id of the process
		delete(tr.threads, tid)
	}
	p.threads = map[int]*thread{}
	tr.newThread(p.PID, p)
	p.watch = nil
	if !tr.on && p == tr.root {
		tr.on, tr.t0 = true, time.Now()
		tr.run.Started = tr.t0.UnixMilli()
		p.Start, p.cpu0 = 0, cpuTime(p.PID)
		tr.mu.Lock()
		tr.live[p.PID] = p.cpu0
		tr.mu.Unlock()
	}
	base := "/proc/" + strconv.Itoa(p.PID)
	if b, err := os.ReadFile(base + "/cmdline"); err == nil {
		p.Args = strings.Split(strings.TrimSuffix(string(b), "\x00"), "\x00")
	}
	p.Exe, _ = os.Readlink(base + "/exe")
	p.Dir, _ = os.Readlink(base + "/cwd")
	p.Forked = false
}

// leaving runs while a thread is about to exit, with its memory still there.
func (tr *tracer) leaving(t *thread) {
	p := t.p
	p.CPU = max(p.CPU, cpuTime(p.PID)-p.cpu0)
	if len(p.threads) == 1 || t.tid == p.PID {
		p.MaxRSS = max(p.MaxRSS, peakRSS(p.PID))
	}
}

func (tr *tracer) gone(t *thread, ws unix.WaitStatus) {
	delete(tr.threads, t.tid)
	delete(t.p.threads, t.tid)
	p := t.p
	if t.tid != p.PID {
		return
	}
	p.End, p.ended = tr.now(), true
	if ws.Signaled() {
		p.Signal, p.Exit = unix.SignalName(ws.Signal()), 128+int(ws.Signal())
	} else {
		p.Exit = ws.ExitStatus()
	}
	delete(tr.procs, p.PID)
	tr.mu.Lock()
	delete(tr.live, p.PID)
	tr.doneMS += p.CPU
	tr.mu.Unlock()
}

// sample records the load of all processes until stopped.
func (tr *tracer) sample(stop chan struct{}) {
	const every = 50 * time.Millisecond
	tick := time.NewTicker(every)
	defer tick.Stop()
	last, lastT, high := 0.0, 0.0, 0.0
	take := func(always bool) {
		tr.mu.Lock()
		pids := make([]int, 0, len(tr.live))
		total := tr.doneMS
		for pid, base := range tr.live {
			pids = append(pids, pid)
			total += max(0, cpuTime(pid)-base)
		}
		tr.mu.Unlock()
		t := float64(time.Since(tr.t0).Microseconds()) / 1000
		if t-lastT < 5 && !always {
			return
		}
		high = max(high, total)
		var mem int64
		for _, pid := range pids {
			mem += rss(pid)
		}
		if t > lastT {
			tr.run.Samples = append(tr.run.Samples, model.Sample{T: t, Cores: max(0, high-last) / (t - lastT), RSS: mem, Procs: len(pids)})
		}
		last, lastT = high, t
	}
	for {
		select {
		case <-stop:
			take(false)
			return
		case <-tick.C:
			take(true)
		}
	}
}

/* ---------------------------------------------------------------- system calls */

func (tr *tracer) syscallStop(t *thread) {
	s, ok := getSyscall(t.tid)
	if !ok {
		return
	}
	if len(t.p.watch) > 0 {
		if t.p.budget--; t.p.budget <= 0 {
			t.p.watch = nil
		}
	}
	switch s.op {
	case opExit:
		if c := t.call; c != nil {
			t.call = nil
			if tr.on {
				tr.leave(t, c, int64(s.nr))
			}
		}
	case opEntry:
		if tr.on && t.call == nil && len(t.p.watch) > 0 {
			tr.watched(t, &s)
		}
	}
}

func (tr *tracer) enter(t *thread, s *syscallInfo) {
	nr, a := legacy(s.nr, s.args)
	switch nr {
	case unix.SYS_OPENAT, unix.SYS_OPENAT2:
		flags := a[2]
		if nr == unix.SYS_OPENAT2 {
			flags = readU64(t.tid, a[2])
		}
		path := resolve(t.tid, a[0], readStr(t.tid, a[1]))
		if path == "" || flags&unix.O_TMPFILE == unix.O_TMPFILE {
			return
		}
		if flags&writeFlags == 0 {
			tr.read(t, path)
			return
		}
		if virtual(path) {
			return
		}
		tr.files.touch(path)
		t.call = &call{nr: unix.SYS_OPENAT, to: path}
	case unix.SYS_MKDIRAT, unix.SYS_UNLINKAT:
		if path := resolve(t.tid, a[0], readStr(t.tid, a[1])); path != "" && !virtual(path) {
			var st unix.Stat_t
			if there := unix.Lstat(path, &st) == nil; there == (nr == unix.SYS_MKDIRAT) {
				return // it will fail: many programs "delete" files that do not exist, or make folders that do
			}
			tr.files.touch(path)
			t.call = &call{nr: nr, to: path}
		}
	case unix.SYS_TRUNCATE:
		if path := resolve(t.tid, atCwd, readStr(t.tid, a[0])); path != "" && !virtual(path) {
			tr.files.touch(path)
			t.call = &call{nr: unix.SYS_OPENAT, to: path}
		}
	case unix.SYS_SYMLINKAT:
		if path := resolve(t.tid, a[1], readStr(t.tid, a[2])); path != "" && !virtual(path) {
			tr.files.touch(path)
			t.call = &call{nr: unix.SYS_OPENAT, to: path}
		}
	case unix.SYS_RENAMEAT2, unix.SYS_LINKAT:
		from, to := resolve(t.tid, a[0], readStr(t.tid, a[1])), resolve(t.tid, a[2], readStr(t.tid, a[3]))
		if from == "" || to == "" || virtual(to) {
			return
		}
		tr.files.touch(to)
		if nr == unix.SYS_RENAMEAT2 {
			tr.files.touch(from)
		}
		t.call = &call{nr: nr, from: from, to: to}
	case unix.SYS_SOCKET:
		if f := int32(a[0]); f == unix.AF_INET || f == unix.AF_INET6 {
			t.call = &call{nr: nr, args: a}
		}
	case unix.SYS_CONNECT:
		tr.connect(t, int(int32(a[0])), a[1], a[2], true)
	case unix.SYS_SENDTO: // the filter lets it through only with an address
		tr.connect(t, int(int32(a[0])), a[4], a[5], false)
		tr.outgoing(t, s)
	}
}

func (tr *tracer) leave(t *thread, c *call, ret int64) {
	switch c.nr {
	case unix.SYS_OPENAT, unix.SYS_MKDIRAT, unix.SYS_LINKAT:
		if ret >= 0 {
			if c.nr == unix.SYS_OPENAT && c.from != "" { // a sensitive file was opened for reading
				tr.run.Alerts = append(tr.run.Alerts, model.Alert{Kind: "secret-read", Path: c.from, Proc: t.p.ID, T: tr.now()})
				return
			}
			tr.changed(t, c.to, c.nr == unix.SYS_MKDIRAT)
		}
	case unix.SYS_UNLINKAT:
		if ret >= 0 {
			tr.changed(t, c.to, false)
		}
	case unix.SYS_RENAMEAT2:
		if ret >= 0 {
			tr.changed(t, c.from, false)
			tr.files.rename(c.from, c.to, t.p.ID, tr.now())
		}
	case unix.SYS_SOCKET:
		if ret >= 0 {
			t.p.socks[int(ret)] = int(c.args[1] & 0xf)
		}
	case unix.SYS_CONNECT:
		if e := unix.Errno(-ret); ret < 0 && e != unix.EINPROGRESS && e != unix.EINTR {
			c.conn.failed = true
			c.conn.Err = e.Error()
			delete(t.p.watch, c.conn.fd)
		}
	case unix.SYS_READ, unix.SYS_RECVFROM, unix.SYS_RECVMSG:
		if ret > 0 {
			s := syscallInfo{nr: c.nr, args: c.args}
			var b []byte
			if c.nr == unix.SYS_RECVMSG {
				b = readIov(t.tid, readU64(t.tid, s.args[1]+16), readU64(t.tid, s.args[1]+24), int(ret))
			} else {
				b = readUpTo(t.tid, s.args[1], uint64(ret), 4096)
			}
			if name, ips := dnsAnswers(b); name != "" {
				for _, ip := range ips {
					tr.names[ip] = name
				}
				if c.conn.N++; c.conn.N >= 2 { // the A and the AAAA answer
					delete(t.p.watch, c.conn.fd)
				}
			}
		}
	}
}

func (tr *tracer) changed(t *thread, path string, dir bool) {
	st := tr.files.touch(path)
	st.existed, st.proc, st.t = true, t.p.ID, tr.now()
	st.dir = st.dir || dir
}

func virtual(path string) bool {
	return strings.HasPrefix(path, "/proc/") || strings.HasPrefix(path, "/sys/") || strings.HasPrefix(path, "/dev/")
}

func (tr *tracer) read(t *thread, path string) {
	if tr.opt.Secret != nil && tr.opt.Secret(path, t.p.Exe) {
		t.call = &call{nr: unix.SYS_OPENAT, from: path}
	}
	if virtual(path) {
		return
	}
	if _, seen := tr.reads[path]; seen || len(tr.reads) > 500000 {
		return
	}
	var st unix.Stat_t
	tr.reads[path] = unix.Lstat(path, &st) == nil && st.Mode&unix.S_IFMT != unix.S_IFDIR
}

func (tr *tracer) sockType(p *proc, fd int) int {
	for q := p; q != nil; q = q.parent { // a child inherits the sockets of its parent
		if ty, ok := q.socks[fd]; ok {
			return ty
		}
	}
	return unix.SOCK_STREAM
}

func (tr *tracer) connect(t *thread, fd int, ptr, n uint64, wait bool) {
	family, ap, path := readAddr(t.tid, ptr, n)
	p := t.p
	if family == unix.AF_UNIX {
		if strings.HasSuffix(path, "/docker.sock") || strings.HasSuffix(path, "/containerd.sock") {
			c := &conn{Conn: model.Conn{Proc: p.ID, Host: path, Addr: path, Proto: "unix", Local: true, T: tr.now()}, fd: fd, sent: true}
			tr.conns = append(tr.conns, c)
			if wait {
				t.call = &call{nr: unix.SYS_CONNECT, conn: c}
			}
		}
		return
	}
	if family != unix.AF_INET && family != unix.AF_INET6 || ap.Port() == 0 {
		return
	}
	udp := tr.sockType(p, fd) == unix.SOCK_DGRAM
	c := &conn{Conn: model.Conn{Proc: p.ID, Addr: ap.Addr().String(), Port: int(ap.Port()), Proto: "tcp", Local: local(ap.Addr()), T: tr.now()}, fd: fd}
	if c.dns = ap.Port() == 53; c.dns {
		c.N = 0
	}
	if udp {
		c.Proto = "udp"
	} else {
		c.sent = true
	}
	if !wait { // sendto: may repeat for the same place
		if w := p.watch[fd]; w != nil && w.Addr == c.Addr && w.Port == c.Port {
			return
		}
		for i := len(tr.conns) - 1; i >= 0 && i > len(tr.conns)-20; i-- {
			if o := tr.conns[i]; o.Proc == c.Proc && o.Addr == c.Addr && o.Port == c.Port && !c.dns {
				return
			}
		}
	}
	tr.conns = append(tr.conns, c)
	if p.watch == nil {
		p.watch = map[int]*conn{}
	}
	p.watch[fd], p.budget = c, watchBudget
	for tid := range p.threads { // another thread may be the one that sends: make it stop at system calls too
		if tid != t.tid {
			unix.PtraceInterrupt(tid)
		}
	}
	if wait {
		t.call = &call{nr: unix.SYS_CONNECT, conn: c}
	}
}

func local(a netip.Addr) bool { return a.IsLoopback() || a.IsUnspecified() }

// watched looks at the first traffic of a new connection to learn the name of the other side.
func (tr *tracer) watched(t *thread, s *syscallInfo) {
	c := t.p.watch[int(int32(s.args[0]))]
	if c == nil {
		return
	}
	switch s.nr {
	case unix.SYS_CLOSE:
		delete(t.p.watch, c.fd)
	case unix.SYS_WRITE, unix.SYS_WRITEV, unix.SYS_SENDTO, unix.SYS_SENDMSG, unix.SYS_SENDMMSG:
		tr.outgoing(t, s)
	case unix.SYS_READ, unix.SYS_RECVFROM, unix.SYS_RECVMSG:
		if c.dns {
			t.call = &call{nr: s.nr, args: s.args, conn: c}
		}
	}
}

func (tr *tracer) outgoing(t *thread, s *syscallInfo) {
	c := t.p.watch[int(int32(s.args[0]))]
	if c == nil {
		return
	}
	c.sent = true
	if c.dns {
		return
	}
	if c.Proto == "udp" {
		delete(t.p.watch, c.fd)
		return
	}
	b := readData(t.tid, s, 8192)
	if len(b) == 0 {
		return
	}
	delete(t.p.watch, c.fd)
	if c.Host = sniName(b); c.Host != "" {
		return
	}
	host, port, proxied := httpName(b)
	c.Host = host
	if proxied && host != "" {
		c.Via = netip.AddrPortFrom(netip.MustParseAddr(c.Addr), uint16(c.Port)).String()
		c.Port, c.Local = port, host == "localhost"
	}
}

/* ---------------------------------------------------------------- the end */

func (tr *tracer) finish(leftover int) {
	r := tr.run
	if r.Duration == 0 {
		r.Duration = tr.now()
	}
	r.Leftover = leftover
	for _, p := range tr.procs {
		p.Alive, p.End = true, r.Duration
		p.CPU = max(p.CPU, cpuTime(p.PID)-p.cpu0)
		p.MaxRSS = max(p.MaxRSS, peakRSS(p.PID))
	}
	r.Files = append(r.Files, tr.files.result()...)
	for path, ok := range tr.reads {
		if !ok {
			continue
		}
		r.Reads.Files++
		switch {
		case under(path, r.Dir):
			r.Reads.Dir++
		case under(path, r.Home):
			r.Reads.Home++
		default:
			r.Reads.System++
		}
	}
	type key struct {
		proc  int
		name  string
		port  int
		proto string
	}
	merged := map[key]*model.Conn{}
	for _, c := range tr.conns {
		if !c.sent || c.dns {
			continue
		}
		if c.Host == "" {
			c.Host = tr.names[c.Addr]
		}
		k := key{c.Proc, c.Name(), c.Port, c.Proto}
		if m := merged[k]; m != nil {
			m.N++
			if !c.failed {
				m.Err = ""
			}
			continue
		}
		c.N = 1
		merged[k] = &c.Conn
		r.Conns = append(r.Conns, &c.Conn)
	}
}

func under(path, dir string) bool {
	return dir != "" && dir != "/" && (path == dir || strings.HasPrefix(path, dir+"/"))
}
