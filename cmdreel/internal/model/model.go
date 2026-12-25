// Package model holds the recording of one command: what every output is made from.
package model

// Version of the recording format.
const Version = 1

// Run is everything cmdreel learned about one command.
type Run struct {
	Format   int       `json:"format"`
	Tool     string    `json:"tool"`
	Command  []string  `json:"command"`
	Dir      string    `json:"dir"`
	Home     string    `json:"home,omitempty"`
	Started  int64     `json:"started"`  // unix ms
	Duration float64   `json:"duration"` // ms
	ExitCode int       `json:"exitCode"`
	Signal   string    `json:"signal,omitempty"`
	CPUs     int       `json:"cpus"`
	OS       string    `json:"os"`
	Procs    []*Proc   `json:"procs"`
	Files    []*File   `json:"files"`
	Conns    []*Conn   `json:"conns"`
	Samples  []Sample  `json:"samples"`
	Reads    ReadStats `json:"reads"`
	Alerts   []Alert   `json:"alerts"`
	Leftover int       `json:"leftover,omitempty"` // processes still running when the command ended
	Notes    []string  `json:"notes,omitempty"`
}

// Proc is one process. Times are ms since the start of the run.
type Proc struct {
	ID     int      `json:"id"`
	PID    int      `json:"pid"`
	Parent int      `json:"parent"` // ID, -1 for the command itself
	Start  float64  `json:"start"`
	End    float64  `json:"end"`
	Args   []string `json:"args"`
	Exe    string   `json:"exe,omitempty"`
	Dir    string   `json:"dir,omitempty"`
	Forked bool     `json:"forked,omitempty"` // never ran a program of its own
	Exit   int      `json:"exit"`
	Signal string   `json:"signal,omitempty"`
	CPU    float64  `json:"cpu"`    // ms, user + system
	MaxRSS int64    `json:"maxRss"` // bytes
	Alive  bool     `json:"alive,omitempty"`
}

// File kinds.
const (
	Created  = "created"
	Modified = "modified"
	Deleted  = "deleted"
	Temp     = "temporary" // created and gone again before the end
)

// File is one path whose state the command changed.
type File struct {
	Path string  `json:"path"`
	Kind string  `json:"kind"`
	Dir  bool    `json:"dir,omitempty"`
	Size int64   `json:"size"`
	Was  int64   `json:"was,omitempty"`
	Proc int     `json:"proc"`
	T    float64 `json:"t"`
}

// Conn is all traffic of one process to one place.
type Conn struct {
	Proc  int     `json:"proc"`
	Host  string  `json:"host,omitempty"`
	Addr  string  `json:"addr"`
	Port  int     `json:"port"`
	Proto string  `json:"proto"`           // tcp, udp, unix
	Via   string  `json:"via,omitempty"`   // proxy address
	Local bool    `json:"local,omitempty"` // this machine
	T     float64 `json:"t"`
	N     int     `json:"n"`
	Err   string  `json:"err,omitempty"`
}

// Name is the best name known for the other side.
func (c *Conn) Name() string {
	if c.Host != "" {
		return c.Host
	}
	return c.Addr
}

// Sample is the load of the whole process tree at one moment.
type Sample struct {
	T     float64 `json:"t"`
	Cores float64 `json:"cores"`
	RSS   int64   `json:"rss"`
	Procs int     `json:"procs"`
}

// ReadStats counts the files opened for reading.
type ReadStats struct {
	Files  int `json:"files"`
	System int `json:"system"`
	Dir    int `json:"dir"` // under the working directory
	Home   int `json:"home"`
}

// Alert is something a careful person would want to know.
type Alert struct {
	Level string  `json:"level"` // high, note
	Kind  string  `json:"kind"`  // secret-read, persistence, memory-read, docker, leftover, outside-write
	Text  string  `json:"text"`
	Path  string  `json:"path,omitempty"`
	Proc  int     `json:"proc"`
	T     float64 `json:"t"`
}
