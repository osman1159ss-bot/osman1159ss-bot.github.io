// Verify Theorem S: for odd n and every reflection-symmetric position X,
// g(X) = 1 if the topmost central chip of X exists and is a source, and g(X) = 0 otherwise.
#include "pyranim_core.h"
int n; int r[64]; long tot=0, bad=0, ones=0;
bool symmetric(const int*q){ int rr[64]; reflect(q,n,rr); for(int i=0;i<n;i++) if(rr[i]!=q[i]) return false; return true; }
bool in(int i,int j){ return i>=0 && j<n && i<=j && r[i]>=j; }
void rec(int i){
  if(i==n){
    if(!symmetric(r)) return;
    int c=n/2, T=-1; while(T+1<=c && in(c-T-1,c+T+1)) T++;
    int pred = (T>=0 && !in(c-T-1,c+T)) ? 1 : 0;
    int g=gall(r,n); tot++; ones+=pred; if(g!=pred){ bad++; }
    return;
  }
  int lo=i-1; if(i>0 && r[i-1]>=i) lo=max(lo,r[i-1]);
  for(int v=lo; v<n; v++){ r[i]=v; rec(i+1); }
}
int main(int argc,char**argv){ memo=new HT(atoi(argv[2]));
  for(n=1;n<=atoi(argv[1]);n+=2){ tot=bad=ones=0; rec(0); printf("n=%d symmetric positions=%ld (predicted g=1: %ld) mismatches=%ld\n",n,tot,ones,bad); fflush(stdout);} }
