// Search k = m^2 (m <= M) with psi(k) = phi(sigma(k)), i.e. (since k must be a square, proved in A403632)
//   prod_{q | N} (1 - 1/q) = prod_{p^a || m} psi(p^{2a})/sigma(p^{2a}),  N = sigma(m^2).
// Prints every m passing a long-double log test (|diff| < 1e-13) together with a flag telling
// whether m is in the conjectured family (squarefree, every p^2+p+1 prime). Candidates are
// re-verified exactly in Python afterwards.
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
typedef unsigned long long u64; typedef __uint128_t u128;
static u64 mulm(u64 a,u64 b,u64 m){ return (u64)((u128)a*b%m); }
static u64 powm(u64 a,u64 e,u64 m){ u64 r=1; a%=m; while(e){ if(e&1) r=mulm(r,a,m); a=mulm(a,a,m); e>>=1;} return r; }
static int isprime(u64 n){ if(n<2) return 0; static const u64 sp[]={2,3,5,7,11,13,17,19,23,29,31,37};
  for(int i=0;i<12;i++){ if(n%sp[i]==0) return n==sp[i]; }
  u64 d=n-1; int s=0; while(!(d&1)){d>>=1;s++;}
  for(int i=0;i<12;i++){ u64 x=powm(sp[i],d,n); if(x==1||x==n-1) continue; int ok=0; for(int r=1;r<s;r++){ x=mulm(x,x,n); if(x==n-1){ok=1;break;} } if(!ok) return 0; }
  return 1; }
static u64 gcdu(u64 a,u64 b){ while(b){ u64 t=a%b; a=b; b=t;} return a; }
static u64 rho(u64 n){ if(n%2==0) return 2; for(u64 c=1;;c++){ u64 x=2,y=2,d=1,q=1; int it=0; u64 ys=2;
    while(d==1){ x=(mulm(x,x,n)+c)%n; y=(mulm(y,y,n)+c)%n; y=(mulm(y,y,n)+c)%n; u64 df=x>y?x-y:y-x; q=mulm(q,df,n); if(++it%64==0){ d=gcdu(q,n); if(d==1) ys=y; } }
    if(d==n){ d=gcdu((x>y?x-y:y-x),n); } if(d!=n && d!=1) return d; } }
static int nf; static u64 fs[64];
static void factor(u64 n){ if(n==1) return; for(u64 p=2;p<1000 && p*p<=n;p++) while(n%p==0){ fs[nf++]=p; n/=p; } if(n==1) return;
  if(isprime(n)){ fs[nf++]=n; return; } u64 d=rho(n); factor(d); factor(n/d); }
// storage of distinct prime factors of sigma(p^{2a}) for each prime power p^a <= M
typedef struct { u64 key; uint32_t off; uint8_t cnt; } Ent;
static Ent *tab; static u64 tabmask; static u64 *pool; static size_t pooln=0, poolcap=0;
static u64 hh(u64 x){ x^=x>>31; x*=0x9E3779B97F4A7C15ULL; x^=x>>29; return x; }
static void put(u64 key, u64*f,int c){ u64 i=hh(key)&tabmask; while(tab[i].key) i=(i+1)&tabmask; tab[i].key=key; tab[i].off=pooln; tab[i].cnt=c;
  if(pooln+c>poolcap){ poolcap=poolcap*2+1024; pool=realloc(pool,poolcap*8);} memcpy(pool+pooln,f,c*8); pooln+=c; }
static Ent* get(u64 key){ u64 i=hh(key)&tabmask; while(tab[i].key){ if(tab[i].key==key) return &tab[i]; i=(i+1)&tabmask;} return 0; }
int main(int argc,char**argv){
  u64 M=strtoull(argv[1],0,10);
  uint32_t *spf=calloc(M+1,4);
  for(u64 i=2;i<=M;i++) if(!spf[i]){ for(u64 j=i;j<=M;j+=i) if(!spf[j]) spf[j]=i; }
  tabmask=(1ULL<<24)-1; while(tabmask< (M/8)) tabmask=tabmask*2+1; tab=calloc(tabmask+1,sizeof(Ent));
  long nprimepow=0;
  for(u64 p=2;p<=M;p++) if(spf[p]==p){
    u64 pa=p; int a=1;
    while(1){ // S = sigma(p^{2a}) = (p^{2a+1}-1)/(p-1)
      u128 S=0, t=1; for(int e=0;e<=2*a;e++){ S+=t; t*=p; }
      if(S>>63){ fprintf(stderr,"overflow p=%llu a=%d\n",p,a); return 1; }
      nf=0; factor((u64)S);
      // distinct sort
      for(int i=0;i<nf;i++) for(int j=i+1;j<nf;j++) if(fs[j]<fs[i]){ u64 x=fs[i]; fs[i]=fs[j]; fs[j]=x; }
      u64 d[64]; int c=0; for(int i=0;i<nf;i++) if(c==0||d[c-1]!=fs[i]) d[c++]=fs[i];
      put(pa*64+a, d, c); nprimepow++;
      if(pa > M/p) break; pa*=p; a++;
    }
  }
  fprintf(stderr,"prime powers factored: %ld, pool %zu\n",nprimepow,pooln);
  long hits=0;
  for(u64 m=1;m<=M;m++){
    u64 x=m; u128 psi=1, N=1; u64 Q[256]; int nq=0; int family=1;
    while(x>1){ u64 p=spf[x]; int a=0; u64 pa=1; while(x%p==0){ x/=p; a++; pa*=p; }
      // psi(p^{2a}) = p^{2a-1}(p+1); sigma(p^{2a})
      u128 t=1; for(int e=0;e<2*a-1;e++) t*=p; psi*=t*(p+1);
      u128 S=0; t=1; for(int e=0;e<=2*a;e++){ S+=t; t*=p; } N*=S;
      Ent*e=get(pa*64+a); if(!e){ fprintf(stderr,"missing\n"); return 1; }
      if(a!=1 || e->cnt!=1) family=0;
      for(int i=0;i<e->cnt;i++){ u64 q=pool[e->off+i]; int dup=0; for(int j=0;j<nq;j++) if(Q[j]==q){dup=1;break;} if(dup) family=0; else Q[nq++]=q; }
    }
    u128 ph=N; for(int j=0;j<nq;j++){ ph=ph/Q[j]*(Q[j]-1); }
    if(ph==psi){ hits++; printf("%llu %d\n",m,family); }
  }
  fprintf(stderr,"done M=%llu hits=%ld\n",M,hits);
  return 0;
}
