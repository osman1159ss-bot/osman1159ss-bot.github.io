# Verification files

* `oeis_checks.gp` checks the OEIS theorems numerically with PARI/GP: `gp -q oeis_checks.gp`.
  The proofs in `../index.html` do not depend on these checks; they only confirm them.
* `wowii_search.c` is the exhaustive search over small graphs for the open
  *Written on the Wall II* conjectures (section 6).
  Build and run it with nauty's `geng`:

  ```
  gcc -O2 -o wowii_search wowii_search.c -lm
  for n in 2 3 4 5 6 7 8 9 10; do geng -cq $n | ./wowii_search; done
  ```

  The program prints one line for each counterexample it finds. On all connected graphs with
  2 to 10 vertices (11,989,763 graphs) it prints none.
