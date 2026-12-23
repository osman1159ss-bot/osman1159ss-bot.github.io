default(parisizemax, 2*10^9); default(realprecision, 80);
rho(p,a,s) = (p^(s*(a+1))-1)/(p^s*(p^(s*a)-1));
eps(p,a,s) = log(rho(p,a,s))/log(p);
gapcheck(s, B) = {
  my(P = primes(primepi(B)), q = nextprime(B+1), T = eps(q,1,s), v = List());
  for(i=1,#P, my(p=P[i], a=1, e); while((e = eps(p,a,s)) > T, listput(v, [e,p,a]); a++));
  v = vecsort(Vec(v), 1, 4);
  my(mg = 1., at = 0, k = 1);
  for(i=1, #v-1, my(g = (v[i][1]-v[i+1][1])/v[i][1]); if(g < mg, mg = g; at = i));
  print("s=",s,": all ",#v," critical values above eps(",q,",1) (complete list): minimal relative gap ", mg*1., " at index ", at, " between ", v[at][2], "^", v[at][3], " and ", v[at+1][2], "^", v[at+1][3]);
};
for(s=1,4, gapcheck(s, 10^6));
quit;
