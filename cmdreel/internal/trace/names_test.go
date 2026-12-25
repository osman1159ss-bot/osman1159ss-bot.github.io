package trace

import (
	"encoding/binary"
	"testing"
)

func hello(name string) []byte {
	be := func(n int) []byte { return binary.BigEndian.AppendUint16(nil, uint16(n)) }
	cat := func(p ...[]byte) (o []byte) {
		for _, b := range p {
			o = append(o, b...)
		}
		return
	}
	sni := cat([]byte{0}, be(len(name)), []byte(name))
	sni = cat(be(len(sni)), sni)
	ext := cat(be(0x0a0a), be(0), be(0), be(len(sni)), sni)
	body := cat([]byte{3, 3}, make([]byte, 32), []byte{0}, be(2), be(0x1301), []byte{1, 0}, be(len(ext)), ext)
	msg := cat([]byte{1, 0}, be(len(body)), body)
	return cat([]byte{22, 3, 1}, be(len(msg)), msg)
}

func TestNames(t *testing.T) {
	h := hello("example.org")
	if got := sniName(h); got != "example.org" {
		t.Errorf("sni %q", got)
	}
	for i := range h { // cut anywhere: no panic, no wrong name
		if got := sniName(h[:i]); got != "" && got != "example.org" {
			t.Errorf("cut at %d: %q", i, got)
		}
	}
	for in, want := range map[string]struct {
		host string
		port int
		via  bool
	}{
		"GET / HTTP/1.1\r\nHost: a.org\r\n\r\n":              {"a.org", 0, false},
		"GET / HTTP/1.1\r\nX: y\r\nhost: A.org:81\r\n\r\n":   {"a.org", 0, false},
		"CONNECT b.org:8443 HTTP/1.1\r\nHost: z\r\n\r\n":     {"b.org", 8443, true},
		"GET http://c.org/x HTTP/1.1\r\nHost: c.org\r\n\r\n": {"c.org", 80, true},
		"hello there": {"", 0, false},
	} {
		if h, p, v := httpName([]byte(in)); h != want.host || p != want.port || v != want.via {
			t.Errorf("%q: %q %d %v", in, h, p, v)
		}
	}
}

func FuzzNames(f *testing.F) {
	f.Add(hello("example.org"))
	f.Add([]byte("CONNECT b.org:8443 HTTP/1.1\r\nHost: z\r\n\r\n"))
	f.Add([]byte("\x00\x01\x81\x80\x00\x01\x00\x01\x00\x00\x00\x00\x01a\x03org\x00\x00\x01\x00\x01\xc0\x0c\x00\x01\x00\x01\x00\x00\x00\x01\x00\x04\x01\x02\x03\x04"))
	f.Fuzz(func(t *testing.T, b []byte) {
		sniName(b)
		httpName(b)
		dnsAnswers(b)
	})
}
