# Count squarefree m <= M all of whose prime factors p have p^2+p+1 prime (conjectured family).
import sys
from sympy import primerange, isprime
M=int(sys.argv[1])
P=[p for p in primerange(2,M+1) if isprime(p*p+p+1)]
cnt=0
def rec(start,prod):
    global cnt
    cnt+=1
    for i in range(start,len(P)):
        if prod*P[i]>M: break
        rec(i+1,prod*P[i])
rec(0,1)
print(M,cnt)
