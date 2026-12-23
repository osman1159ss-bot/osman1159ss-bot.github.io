# Proofs of six OEIS conjectures, with notes on two Graffiti conjectures

**Othman Alghamdi**, December 2026. Published on Zenodo: [doi:10.5281/zenodo.25576057](https://doi.org/10.5281/zenodo.25576057) (all versions; version 2 adds a note on prior work: proofs of the six OEIS conjectures had already been posted by others in November 2026, and the proofs here were found independently). The full text is in [`index.html`](index.html), and as a PDF in [`alghamdi-oeis-conjectures-2026.pdf`](alghamdi-oeis-conjectures-2026.pdf). On GitHub Pages it is at `/open-problems/`.

| Problem | Result |
|---|---|
| OEIS A363560 | Proved: $a(n) \equiv 0 \pmod 3$ unless $n \equiv 1 \pmod 7$. Also gives $a(7k+1) \bmod 3$. |
| OEIS A395839 (two conjectures) | Proved: $a(n)$ is odd iff $n = 2^k-1$, and $a(3n+1) \equiv C_n$, $a(3n) \equiv a(3n+2) \equiv 0 \pmod 3$. |
| OEIS A373312 | Proved: $a(n)$ is odd iff $n = 2^k-1$. |
| OEIS A378575, A378576 | Proved: $a(n) \equiv 1 \pmod 4$ and $\pmod 5$. General theorem: if $A = x + x\,A^{\circ m}$ then $a(n) \equiv 1 \pmod{m-1}$. |
| WOWII Conjecture 137 | Short proof, using the fact that the complement of a connected cograph is disconnected. |
| WOWII Conjecture 84 | Proved when $\delta \ge 2$. Open only when $\delta = 1$, where the gap is one vertex. |
| 15 open WOWII conjectures | No counterexample on any connected graph with at most 10 vertices. |

Verification scripts are in [`verify/`](verify/).


## Second paper (December 2026)

*Consecutive generalized superior highly composite numbers, with partial results on OEIS A403632 and A403522*, Othman Alghamdi, December 2026. Zenodo: [doi:10.5281/zenodo.25582938](https://doi.org/10.5281/zenodo.25582938). Text: [`gshc/index.html`](gshc/index.html), PDF: [`gshc/alghamdi-gshc-2026.pdf`](gshc/alghamdi-gshc-2026.pdf), scripts: [`gshc/verify/`](gshc/verify/).

* For every integer s >= 1, the empirical claim in A403710, A403711 and A403712 (consecutive quotients are prime) is equivalent to the absence of shared critical exponents; it holds unconditionally for the first 78,754+ terms, and for all terms if the four exponentials conjecture holds.
* A403632: the conjecture holds for prime powers; it reduces to the largest prime factor; no counterexample with k <= 10^18.
* A403522: the natural symmetric strengthening is false from 13 tiers on.
