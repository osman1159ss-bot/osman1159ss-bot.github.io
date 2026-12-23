\\ Numerical checks for the OEIS results in ../index.html  (run: gp -q oeis_checks.gp)
default(parisizemax, 2*10^9);

\\ ---- A363560: A^3 = 1 + x*(A + A^2 + A^9) ----
N=250;
A=1+O(x); for(i=1,N+2, A=1+x*(A-A^3+A^4-A^6+A^7)+O(x^(i+1))); A=A+O(x^(N+1));
print("A363560: series solves A^3=1+x(A+A^2+A^9): ", valuation(A^3-1-x*(A+A^2+A^9),x)>N);
v=Vec(A); bad=0; for(n=1,N, if(n%7!=1 && v[n+1]%3!=0, bad++));
print("A363560: exceptions to a(n)=0 mod 3 (n!=1 mod 7), n<=",N,": ", bad);
M=N\7+2; D=1+O(y); for(i=1,M+2, D=1+y*D*subst(D,y,y^3)^2+O(y^(i+1))); D=D+O(y^M); dv=Vec(D);
ok=1; for(k=0,M-2, n=7*k+1; if(n<=N && (v[n+1]-dv[k+1])%3!=0, ok=0)); print("A363560: a(7k+1) = d(k) mod 3: ", ok);

\\ ---- A395839: a(n) = 10*C(n+1) - C(n) ----
C(n)=binomial(2*n,n)/(n+1);
b2=0; b3=0;
{for(n=0,2000, a=10*C(n+1)-C(n);
  if((a%2==1)!=((n+1)==2^valuation(n+1,2)), b2++);
  if(n%3==1, if((a-C(n\3))%3, b3++), if(a%3, b3++)))};
print("A395839: parity exceptions: ", b2, ", mod-3 exceptions: ", b3, " (n<=2000)");

\\ ---- A373312: A^2 = A(x*A/(1-A)^2) ----
N=200; A=x+O(x^2); for(i=1,N, A=x/prod(k=0,9,(1-A^(2^k))^2)+O(x^(i+2))); A=A+O(x^(N+1));
print("A373312: x/prod(1-A^(2^k))^2 solves the definition: ", valuation(A^2-subst(A,x,x*A/(1-A)^2),x)>N);
bad=0; for(n=1,N, c=polcoeff(A,n); if((c%2==1)!=((n+1)==2^valuation(n+1,2)),bad++));
print("A373312: parity exceptions, n<=",N,": ", bad);

\\ ---- A378575 (m=5), A378576 (m=6), general m: A = x + x*A^{o m} ----
it(A,m)=my(B=x); for(i=1,m,B=subst(A,x,B)); B;
{for(m=3,7, N=25; A=x+O(x^2); for(i=1,N, A=x+x*it(A,m)+O(x^(i+2))); v=Vec(A); bad=0;
  for(n=1,#v, if((v[n]-1)%(m-1)!=0,bad++)); print("m=",m,": exceptions to a(n)=1 mod ",m-1,": ",bad," (n<=",#v,")"))};
quit;
