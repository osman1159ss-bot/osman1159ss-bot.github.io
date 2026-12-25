package trace

import (
	"bytes"
	"encoding/binary"
	"net"
	"strconv"
	"strings"
)

// Names of the other side, read from the first bytes a program sends.

// sniName returns the server name of a TLS ClientHello.
func sniName(b []byte) string {
	if len(b) < 43 || b[0] != 22 || b[5] != 1 {
		return ""
	}
	p := 43                       // record header, handshake header, version, random
	skip := func(size int) bool { // a length-prefixed block
		if p+size > len(b) {
			return false
		}
		n := 0
		for i := 0; i < size; i++ {
			n = n<<8 | int(b[p+i])
		}
		p += size + n
		return p <= len(b)
	}
	if !skip(1) || !skip(2) || !skip(1) || p+2 > len(b) {
		return ""
	}
	p += 2
	for p+4 <= len(b) {
		typ, n := binary.BigEndian.Uint16(b[p:]), int(binary.BigEndian.Uint16(b[p+2:]))
		p += 4
		if typ == 0 {
			if n < 5 || p+n > len(b) {
				return ""
			}
			l := int(binary.BigEndian.Uint16(b[p+3:]))
			if 5+l > n {
				return ""
			}
			return cleanHost(string(b[p+5 : p+5+l]))
		}
		p += n
	}
	return ""
}

// httpName returns the host a plain HTTP request asks for, and the port when it goes through a proxy.
func httpName(b []byte) (host string, port int, proxied bool) {
	i := bytes.IndexByte(b, '\n')
	if i < 0 {
		return "", 0, false
	}
	f := strings.Fields(string(b[:i]))
	if len(f) != 3 || !strings.HasPrefix(f[2], "HTTP/") {
		return "", 0, false
	}
	if f[0] == "CONNECT" {
		return cleanHost(f[1]), portOf(f[1], 443), true
	}
	if rest, ok := strings.CutPrefix(f[1], "http://"); ok { // absolute form: also a proxy
		h, _, _ := strings.Cut(rest, "/")
		return cleanHost(h), portOf(h, 80), true
	}
	for _, line := range strings.Split(string(b[i+1:]), "\n") {
		k, v, ok := strings.Cut(line, ":")
		if ok && strings.EqualFold(strings.TrimSpace(k), "host") {
			return cleanHost(strings.TrimSpace(v)), 0, false
		}
	}
	return "", 0, false
}

func portOf(h string, def int) int {
	if _, p, err := net.SplitHostPort(h); err == nil {
		if n, err := strconv.Atoi(p); err == nil && n > 0 && n < 65536 {
			return n
		}
	}
	return def
}

func cleanHost(h string) string {
	if a, _, err := net.SplitHostPort(h); err == nil {
		h = a
	}
	h = strings.ToLower(strings.TrimSuffix(h, "."))
	if h == "" || len(h) > 253 {
		return ""
	}
	for _, c := range h {
		if !(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '.' || c == '_' || c == ':') {
			return ""
		}
	}
	return h
}

// dnsAnswers returns the question of a DNS reply and the addresses it gave.
func dnsAnswers(b []byte) (name string, ips []string) {
	if len(b) < 12 || b[2]&0x80 == 0 {
		return "", nil
	}
	qd, an := int(binary.BigEndian.Uint16(b[4:])), int(binary.BigEndian.Uint16(b[6:]))
	if qd != 1 {
		return "", nil
	}
	name, p := dnsName(b, 12)
	if p < 0 {
		return "", nil
	}
	p += 4
	for i := 0; i < an; i++ {
		_, p = dnsName(b, p)
		if p < 0 || p+10 > len(b) {
			break
		}
		typ, n := binary.BigEndian.Uint16(b[p:]), int(binary.BigEndian.Uint16(b[p+8:]))
		p += 10
		if p+n > len(b) {
			break
		}
		if typ == 1 && n == 4 || typ == 28 && n == 16 {
			ips = append(ips, net.IP(b[p:p+n]).String())
		}
		p += n
	}
	return cleanHost(name), ips
}

func dnsName(b []byte, p int) (string, int) {
	var parts []string
	end, hops := -1, 0
	for {
		if p >= len(b) || hops > 20 {
			return "", -1
		}
		n := int(b[p])
		switch {
		case n == 0:
			if end < 0 {
				end = p + 1
			}
			return strings.Join(parts, "."), end
		case n&0xC0 == 0xC0:
			if p+1 >= len(b) {
				return "", -1
			}
			if end < 0 {
				end = p + 2
			}
			p, hops = (n&0x3F)<<8|int(b[p+1]), hops+1
		default:
			if p+1+n > len(b) {
				return "", -1
			}
			parts = append(parts, string(b[p+1:p+1+n]))
			p, hops = p+1+n, hops+1
		}
	}
}
