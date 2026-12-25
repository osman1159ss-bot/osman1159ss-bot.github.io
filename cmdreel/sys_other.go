//go:build !linux

package main

func terminal() (bool, int) { return false, 100 }
func detach()               {}
