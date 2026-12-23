# Direct transliteration of the Mathematica program in A403522 (%t lines), no decomposition.
import sys
from functools import lru_cache
sys.setrecursionlimit(100000)
@lru_cache(None)
def sg(r):
    if len(r)==0: return 0
    S=set(); L=len(r)
    for i in range(1,L+1):
        for j in range(i, r[i-1]+1):
            if i==1 or j==r[i-1] or r[i-2]<j:
                nr=tuple(min(x,j-1) for x in r[:i])+r[i:]
                # Mathematica: sg[{}] only for the empty list; a list whose rows are all empty
                # (r[[i]] < i for all i) has no moves and mex{} = 0, consistent.
                S.add(sg(nr))
    k=0
    while k in S: k+=1
    return k
if __name__=='__main__':
    for line in sys.stdin:
        r0=list(map(int,line.split()))           # 0-indexed r from the C++ code
        r=tuple(x+1 for x in r0)                  # 1-indexed: r[i] = max j with [i,j] present
        print(line.strip(),'-> g =',sg(r)); sys.stdout.flush()
