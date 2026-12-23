# Verification files for "Consecutive generalized superior highly composite numbers"

* `gshc.gp`: builds the sequences for s = 1..4 from the critical values and compares them with the OEIS data (`A004490.txt`, `A403710.txt`, `A403711.txt`, `A403712.txt`). Run from this folder: `gp -q gshc.gp`.
* `gap.gp`: Theorem 3. Lists every critical value above eps(1000003, 1) for s = 1..4 and prints the smallest relative gap (`gp -q gap.gp`, output `gap.out`).
* `psisearch_exact.c`: exact search for A403632 up to m = 10^9 (`gcc -O2 psisearch_exact.c -o ps -lm && ./ps 1000000000 > out.txt`; the second column is 1 when m is in the conjectured family). `familycount.py` counts the conjectured family directly. Log: `pe_1e9.log`.
* `pyranim.cpp` + `pyranim_core.h`: Sprague-Grundy values of the full pyramid (`run_a_upto18.txt`). `symcheck.cpp`: tests statement (S) on all symmetric positions (`symcheck_out.txt`, `mismatches_n13.txt`). `curran.cpp`: Conjecture 2 of Curran et al. (`curran_out.txt`, `curran17_out.txt`). `mma_translit.py`: line-by-line translation of the Mathematica program in A403522; `echo "1 4 4 4 7 8 8 8 11 11 11 12 12" | python3 mma_translit.py` prints g = 1.
