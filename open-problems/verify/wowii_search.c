// Brute-force tester for open WOWII conjectures (as formalized in formal-conjectures).
// Reads graph6 lines on stdin (connected graphs), prints counterexamples.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define MAXN 12
typedef unsigned int U;
static int n, m;
static U adj[MAXN];
static int deg[MAXN], dist[MAXN][MAXN];
static unsigned char *indep, *conn, *bip, *hp, *mm, *pcv;
static long counts[32];

static int pc(U x){return __builtin_popcount(x);}
static int connectedMask(U S){
  if(!S) return 0;
  U seen = S & -S, fr = seen;
  while(fr){U nf=0; for(U t=fr;t;t&=t-1){int v=__builtin_ctz(t); nf|=adj[v]&S;} nf&=~seen; seen|=nf; fr=nf;}
  return seen==S;
}
static int bipartiteMask(U S){
  int col[MAXN]; for(int i=0;i<n;i++) col[i]=-1;
  for(U t=S;t;t&=t-1){int s=__builtin_ctz(t); if(col[s]>=0) continue; col[s]=0; int q[MAXN],h=0,tl=0; q[tl++]=s;
    while(h<tl){int v=q[h++]; for(U a=adj[v]&S;a;a&=a-1){int w=__builtin_ctz(a); if(col[w]<0){col[w]=col[v]^1;q[tl++]=w;} else if(col[w]==col[v]) return 0;}}}
  return 1;
}
static int edgesIn(U S){int e=0; for(U t=S;t;t&=t-1){int v=__builtin_ctz(t); e+=pc(adj[v]&S);} return e/2;}
static int alphaOf(U S){int best=0; for(U T=S;;T=(T-1)&S){ if(indep[T] && pc(T)>best) best=pc(T); if(!T) break;} return best;}
static int decode(const char*s){
  n = s[0]-63; if(n>MAXN) {fprintf(stderr,"too big\n"); exit(1);}
  memset(adj,0,sizeof adj); int k=0; const char*p=s+1; int bits=0,val=0;
  for(int j=1;j<n;j++) for(int i=0;i<j;i++){ if(bits==0){val=*p++-63;bits=6;} bits--; if((val>>bits)&1){adj[i]|=1u<<j; adj[j]|=1u<<i;} k++; }
  return n;
}
static void report(const char*name,const char*g6,const char*fmt,double a,double b){
  printf("%s %s ",name,g6); printf(fmt,a,b); printf("\n"); fflush(stdout);
}
int main(int argc,char**argv){
  char line[256];
  indep=malloc(1<<MAXN); conn=malloc(1<<MAXN); bip=malloc(1<<MAXN); hp=malloc(1<<MAXN); mm=malloc(1<<MAXN); pcv=malloc(1<<MAXN);
  static unsigned short dp[1<<MAXN]; // dp[S] = bitmask of possible endpoints of a Ham path of G[S]
  long total=0;
  while(fgets(line,sizeof line,stdin)){
    line[strcspn(line,"\r\n")]=0; decode(line); total++;
    U ALL=(1u<<n)-1; m=0;
    for(int v=0;v<n;v++){deg[v]=pc(adj[v]); m+=deg[v];} m/=2;
    // distances
    for(int s=0;s<n;s++){ for(int i=0;i<n;i++) dist[s][i]=-1; dist[s][s]=0; int q[MAXN],h=0,t=0;q[t++]=s;
      while(h<t){int v=q[h++]; for(U a=adj[v];a;a&=a-1){int w=__builtin_ctz(a); if(dist[s][w]<0){dist[s][w]=dist[s][v]+1;q[t++]=w;}}}}
    int ecc[MAXN], rad=99, diam=0;
    for(int v=0;v<n;v++){ecc[v]=0; for(int w=0;w<n;w++) if(dist[v][w]>ecc[v]) ecc[v]=dist[v][w]; if(ecc[v]<rad)rad=ecc[v]; if(ecc[v]>diam)diam=ecc[v];}
    // subset tables
    for(U S=0;S<=ALL;S++){
      if(S==0){indep[0]=1;conn[0]=0;bip[0]=1;dp[0]=0;mm[0]=0;continue;}
      int v=__builtin_ctz(S); U R=S&~(1u<<v);
      indep[S]=indep[R] && !(adj[v]&S);
      conn[S]=connectedMask(S);
      bip[S]=bipartiteMask(S);
      // matching
      int best=mm[R]; for(U a=adj[v]&R;a;a&=a-1){int u=__builtin_ctz(a); int c=1+mm[R&~(1u<<u)]; if(c>best)best=c;} mm[S]=best;
    }
    // Ham path dp: dp[S] endpoints
    for(U S=1;S<=ALL;S++){
      if(pc(S)==1){dp[S]=S;continue;}
      U ends=0; for(U t=S;t;t&=t-1){int v=__builtin_ctz(t); U R=S&~(1u<<v); if(dp[R]&adj[v]) ends|=1u<<v;} dp[S]=ends;
    }
    // path cover number
    pcv[0]=0; for(U S=1;S<=ALL;S++){ int v=__builtin_ctz(S); int best=99; // subset P containing v with ham path
      U rest=S&~(1u<<v); for(U T=rest;;T=(T-1)&rest){ U P=T|(1u<<v); if(dp[P]){int c=1+pcv[S&~P]; if(c<best)best=c;} if(!T)break;} pcv[S]=best; }
    int p=pcv[ALL];
    int hamPath = dp[ALL]!=0;
    int alpha=alphaOf(ALL);
    int bmax=0, tree=0, forest=0, gc=99, g2=99, gt=99, gi=99, kappa=99, sw_c=0;
    for(U S=0;S<=ALL;S++){
      int k=pc(S);
      if(bip[S] && k>bmax) bmax=k;
      int e=edgesIn(S);
      if(S && conn[S] && e==k-1 && k>tree) tree=k;
      // dominating
      U dom=S; for(U t=S;t;t&=t-1) dom|=adj[__builtin_ctz(t)];
      if(dom==ALL){ if(S && conn[S] && k<gc) gc=k; if(indep[S] && k<gi) gi=k; }
      U tdom=0; for(U t=S;t;t&=t-1) tdom|=adj[__builtin_ctz(t)];
      if(tdom==ALL && k<gt) gt=k;
      int ok=1; for(int v=0;v<n&&ok;v++) if(!(S>>v&1) && pc(adj[v]&S)<2) ok=0;
      if(ok && k<g2) g2=k;
      // connectivity: removing S disconnects
      U C=ALL&~S; if(pc(C)>=2 && !conn[C] && k<kappa) kappa=k;
      // SW of complement
      if(S){int mn=99; for(U t=S;t;t&=t-1){int v=__builtin_ctz(t); int d=pc(~adj[v]&S&~(1u<<v)); if(d<mn)mn=d;} if(mn>sw_c) sw_c=mn;}
    }
    if(kappa==99) kappa=n-1;
    if(n<=1) kappa=0;
    double Ls = (n==1)?0:(n==2?2:(double)(n-gc));
    int ds[MAXN]; for(int v=0;v<n;v++) ds[v]=deg[v];
    for(int i=0;i<n;i++)for(int j=i+1;j<n;j++) if(ds[j]<ds[i]){int t=ds[i];ds[i]=ds[j];ds[j]=t;}
    int mindeg=ds[0], maxdeg=ds[n-1];
    int sigma = n>=2?ds[1]:0;
    int distEvenMax=0; for(int v=0;v<n;v++){int c=0; for(int w=0;w<n;w++) if(dist[v][w]%2==0) c++; if(c>distEvenMax) distEvenMax=c;}
    // 180
    if(n>=2 && 1+alpha+distEvenMax > Ls+bmax) report("C180",line,"lhs=%g rhs=%g",1+alpha+distEvenMax,Ls+bmax);
    // 189
    if(n>=2 && distEvenMax<=1+sigma && !hamPath) report("C189",line,"%g %g",distEvenMax,sigma);
    // 199
    { int lhs = tree>=2?tree-2:0; if(n>=2 && lhs<=kappa && !hamPath) report("C199",line,"tree=%g kappa=%g",tree,kappa); }
    // 84
    if(n>=2 && 2.0*rad/mindeg > tree+1e-9) report("C84",line,"2rad/d=%g tree=%g",2.0*rad/mindeg,tree);
    // 40
    if(n>=2){ for(U S=0;S<=ALL;S++){ /* largest induced forest */ } }
    { int f=0; for(U S=0;S<=ALL;S++){ int k=pc(S); if(k<=f) continue; // forest iff each component tree: edges = k - components; check acyclic via edges==k-#comp
        U rem=S; int comps=0; while(rem){U seen=rem&-rem,fr=seen; while(fr){U nf=0; for(U t=fr;t;t&=t-1) nf|=adj[__builtin_ctz(t)]&rem; nf&=~seen; seen|=nf; fr=nf;} rem&=~seen; comps++;}
        if(edgesIn(S)==k-comps) f=k; }
      forest=f;
      if(n>=2 && ceil((p+bmax+1)/2.0) > forest) report("C40",line,"ceil=%g forest=%g",ceil((p+bmax+1)/2.0),forest); }
    if(n>2){
      // 298
      int hasC4=0; for(int a=0;a<n&&!hasC4;a++)for(int c=a+1;c<n&&!hasC4;c++){ if(pc(adj[a]&adj[c])>=2) hasC4=1; }
      int ann=0,s=0; for(int k=0;k<n;k++){s+=ds[k]; if(s<=m) ann=k+1;}
      if(gt > ann + (hasC4?0:1)) report("C298",line,"gt=%g rhs=%g",gt,ann+(hasC4?0:1));
      // 384b
      int tri[MAXN]; U tset=0; for(int v=0;v<n;v++){int c=0; for(U a=adj[v];a;a&=a-1){int u=__builtin_ctz(a); c+=pc(adj[u]&adj[v]);} tri[v]=c/2; tset|=1u<<tri[v];}
      int T=pc(tset); if(g2 > (int)floor(n - T/2.0)) report("C384b",line,"g2=%g rhs=%g",g2,floor(n-T/2.0));
      // 389a
      int mult=0; for(int i=0;i<n;i++){int c=0; for(int j=0;j<n;j++) if(ds[j]==ds[i]) c++; if(c>mult)mult=c;}
      int A2le=0; for(int v=0;v<n;v++) if(deg[v]<=2) A2le++;
      #define SD(k) ((k)>=1 && (k)<=n ? ds[(k)-1] : 0)
      if(n%4==0 && g2 > mult*(SD(n/4)+A2le)-1) report("C389a",line,"g2=%g rhs=%g",g2,mult*(SD(n/4)+A2le)-1);
      { int k1 = n/4<1?1:n/4; if(g2 > mult*(SD(k1)+A2le)-1) report("C389a_floor",line,"g2=%g rhs=%g",g2,mult*(SD(k1)+A2le)-1); }
      { int k2=(n+3)/4; if(g2 > mult*(SD(k2)+A2le)-1) report("C389a_ceil",line,"g2=%g rhs=%g",g2,mult*(SD(k2)+A2le)-1); }
      // 392f
      U Ad=0, AD=0, A2=0; for(int v=0;v<n;v++){ if(deg[v]==mindeg) Ad|=1u<<v; if(deg[v]==maxdeg) AD|=1u<<v; if(deg[v]==2) A2|=1u<<v; }
      U NAd=0, NA2=0; for(int v=0;v<n;v++){ if(Ad>>v&1) NAd|=adj[v]; if(A2>>v&1) NA2|=adj[v]; }
      int X=0; for(int v=0;v<n;v++) if(pc(adj[v]&NAd)==1) X++;
      if(g2 > mm[ALL]+mm[NA2]+X) report("C392f",line,"g2=%g rhs=%g",g2,mm[ALL]+mm[NA2]+X);
      // 399c
      int WP=0; for(int k=1;k<=n;k++) if(k+ds[k-1]<=n) WP=k;
      int ln[MAXN], lmin=99; for(int v=0;v<n;v++){ln[v]=alphaOf(adj[v]); if(ln[v]<lmin)lmin=ln[v];}
      int Mc=0; for(int v=0;v<n;v++) if(ln[v]==lmin) Mc++;
      if(g2 > 2.0/3*WP + 2*Mc + 1e-9) report("C399c",line,"g2=%g rhs=%g",g2,2.0/3*WP+2*Mc);
      // 402
      int iso=0; for(int v=0;v<n;v++) if((Ad>>v&1) && !(adj[v]&Ad)) iso++;
      int oneD=0; for(int v=0;v<n;v++) if(pc(adj[v]&AD)==1) oneD++;
      if(g2 > 2*(iso+oneD+gt)) report("C402",line,"g2=%g rhs=%g",g2,2*(iso+oneD+gt));
      if(n>3){
        // 418b
        int aV = alphaOf(ALL&~Ad); int eN = edgesIn(NAd);
        if(gi > aV + eN*p) report("C418b",line,"i=%g rhs=%g",gi,aV+eN*p);
        // 434d
        U B=0; for(int v=0;v<n;v++) if(ecc[v]==diam) B|=1u<<v;
        U NB=B; for(int v=0;v<n;v++) if(B>>v&1) NB|=adj[v];
        int comps=0; U rem=NB; while(rem){U seen=rem&-rem,fr=seen; while(fr){U nf=0; for(U t=fr;t;t&=t-1) nf|=adj[__builtin_ctz(t)]&rem; nf&=~seen; seen|=nf; fr=nf;} rem&=~seen; comps++;}
        if(gi > sw_c - comps + 2) report("C434d",line,"i=%g rhs=%g",gi,sw_c-comps+2);
        // 434e
        U Cn=0; for(int v=0;v<n;v++) if(ecc[v]==rad) Cn|=1u<<v;
        int eC=0; for(int v=0;v<n;v++) if(!(Cn>>v&1)){int dmin=99; for(int w=0;w<n;w++) if((Cn>>w&1) && dist[v][w]<dmin) dmin=dist[v][w]; if(dmin>eC) eC=dmin;}
        if(gi > sw_c - eC + 2) report("C434e",line,"i=%g rhs=%g",gi,sw_c-eC+2);
      }
    }
  }
  fprintf(stderr,"checked %ld graphs\n",total);
  return 0;
}
