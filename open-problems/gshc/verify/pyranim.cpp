// Pyranim Sprague-Grundy solver.
// Position = down-set X of intervals [i,j] (0<=i<=j<L) under containment,
// represented by r[i] = max j with [i,j] in X (r[i] = i-1 if column empty).
// Move: pick [i,j] in X such that i==0 or r[i-1]<j (upper-left neighbour [i-1,j] absent)
//       or j==r[i] (upper-right neighbour [i,j+1] absent); remove every [u,v] in X with
//       u<=i<=j<=v, i.e. r[u] = min(r[u], j-1) for u<=i.
// Grundy values are computed on connected components (XOR rule), memoised by a
// 64-bit Dyck-type key, canonicalised under left-right reflection.
#include <bits/stdc++.h>
using namespace std;
typedef unsigned long long u64;

struct HT { // open addressing hash map key->uint8
  vector<u64> k; vector<uint8_t> v; u64 mask; size_t cnt=0;
  HT(int lg){ k.assign(1ULL<<lg,0); v.assign(1ULL<<lg,0); mask=(1ULL<<lg)-1; }
  static u64 h(u64 x){ x^=x>>33; x*=0xff51afd7ed558ccdULL; x^=x>>33; x*=0xc4ceb9fe1a85ec53ULL; x^=x>>33; return x; }
  int get(u64 key){ u64 i=h(key)&mask; while(k[i]){ if(k[i]==key) return v[i]; i=(i+1)&mask;} return -1; }
  void put(u64 key,int val){ u64 i=h(key)&mask; while(k[i]){ if(k[i]==key){v[i]=val;return;} i=(i+1)&mask;} k[i]=key; v[i]=val; cnt++; if(cnt*10>mask*8){fprintf(stderr,"hash full\n");exit(1);} }
};
HT *memo;

// connected component: r[0..L-1] with r[k]>=k+1 for k<L-1, r[L-1]=L-1, nondecreasing.
static u64 encode(const int* r, int L){
  u64 key=1; int prev=0;
  for(int k=0;k<L;k++){ int d=r[k]-prev; for(int t=0;t<d;t++) key=(key<<1)|1; key<<=1; prev=r[k]; }
  return key;
}
// reflection: [i,j] -> [L-1-j, L-1-i]. new r'[a] = max j' s.t. [a,j'] in X'
//   [a,j'] in X' iff [L-1-j', L-1-a] in X iff r[L-1-j'] >= L-1-a.
static void reflect(const int* r, int L, int* out){
  for(int a=0;a<L;a++){ int best=a-1; for(int jp=a;jp<L;jp++){ if(r[L-1-jp]>=L-1-a) best=jp; } out[a]=best; }
}
int gcomp(const int* r, int L);
// grundy of general r over [0,L) (columns may be empty), XOR over components
int gall(const int* r, int L){
  int g=0; int a=0;
  while(a<L){
    if(r[a]<a){ a++; continue; }
    int b=a; while(b<L-1 && r[b]>=b+1) b++;
    // component [a,b]
    int tmp[64]; for(int k=a;k<=b;k++) tmp[k-a]=r[k]-a;
    g^=gcomp(tmp,b-a+1);
    a=b+1;
  }
  return g;
}
int gcomp(const int* r, int L){
  if(L==1) return 1;
  u64 k1=encode(r,L); int rr[64]; reflect(r,L,rr); u64 k2=encode(rr,L); u64 key=min(k1,k2);
  int c=memo->get(key); if(c>=0) return c;
  bool seen[256]={0};
  int t[64];
  for(int i=0;i<L;i++) for(int j=i;j<=r[i];j++){
    if(!(i==0 || r[i-1]<j || j==r[i])) continue;
    for(int u=0;u<L;u++) t[u]=r[u];
    for(int u=0;u<=i;u++) t[u]=min(t[u],j-1);
    seen[gall(t,L)]=1;
  }
  int g=0; while(seen[g]) g++;
  memo->put(key,g); return g;
}
int main(int argc,char**argv){
  int N=atoi(argv[1]); int lg=argc>2?atoi(argv[2]):24;
  memo=new HT(lg);
  for(int n=1;n<=N;n++){ int r[64]; for(int i=0;i<n;i++) r[i]=n-1; printf("a(%d) = %d\n",n,gall(r,n)); fflush(stdout); }
  fprintf(stderr,"memo entries %zu\n",memo->cnt);
}
