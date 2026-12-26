//go:build !windows

package main

import "os"

func prepare(*os.File) func() { return func() {} }
