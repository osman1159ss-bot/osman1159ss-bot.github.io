default(parisizemax, 2*10^9);
\\ Generalized superior highly composite numbers for sigma_{-s}.
\\ Critical values eps(p,a) = log(rho)/log(p), rho = sigma_{-s}(p^a)/sigma_{-s}(p^(a-1)).
default(realprecision, 120);
rho(p,a,s) = (p^(s*(a+1))-1)/(p^s*(p^(s*a)-1));
crit(s, N) = {
  my(v = List(), P = primes(N));
  \\ need all critical values >= threshold: take threshold = N-th largest; generous bounds
  for(i=1, #P, my(p=P[i]); for(a=1, 60, my(e = log(rho(p,a,s))/log(p)); if(e < 1e-40, break); listput(v, [e, p])));
  v = vecsort(Vec(v), 1, 4); v };
check(s, A) = {
  my(v = crit(s, 4000), n = #A, k = 1, ok = 1, mingap = 1.);
  for(i=1, n, k *= v[i][2]; if(k != A[i], ok = 0; print("s=",s," mismatch at ",i); break));
  \\ minimal relative gap between consecutive critical values among the first 5000
  for(i=1, 5000, mingap = min(mingap, (v[i][1]-v[i+1][1])/v[i][1]));
  \\ sanity: the 5000th critical value must exceed every critical value not generated (p > 4000 or a > 60)
  my(tail = vecmax([log(rho(4001,1,s))/log(4001), log(rho(2,61,s))/log(2), 1e-40]));
  print("s=",s,": first ",n," OEIS terms match: ",ok,"; min relative gap among first 5000 critical values: ", mingap, "; v[5000]=",v[5000][1]," > tail bound ",tail,": ", v[5000][1] > tail);
}
getA(f) = { my(L = readstr(f), A = List()); for(i=1,#L, my(w = strsplit(L[i]," ")); if(#w==2, listput(A, eval(w[2])))); Vec(A) };
check(2, getA("A403710.txt")); check(3, getA("A403711.txt")); check(4, getA("A403712.txt")); check(1, getA("A004490.txt"));
quit;
