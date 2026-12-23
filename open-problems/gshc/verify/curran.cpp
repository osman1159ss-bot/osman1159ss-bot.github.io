// Check Curran et al. Conjectures 2 and 3 on M_n(k,l).
#include "pyranim_core.h"
int gM(int n,int k,int l){ int r[64]; for(int u=0;u<n;u++) r[u]=(u<n-l)? n-2 : n-1; r[0]=min(r[0],k-1); return gall(r,n); }
int main(int argc,char**argv){ memo=new HT(atoi(argv[2]));
  for(int n=(argc>3?atoi(argv[3]):3);n<=atoi(argv[1]);n++){
    printf("n=%d:",n);
    if(n%2){ for(int k=0;k<=n-1;k++) printf(" M(%d,%d)=%d",k,k,gM(n,k,k)); }
    else { for(int k=0;k<=n-1;k++) printf(" M(%d,%d)=%d[conj %d]",n-1,k,gM(n,n-1,k),(k%2)?k-1:k+1); }
    printf("\n"); fflush(stdout); }
}
