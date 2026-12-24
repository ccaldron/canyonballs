// sky.c - ray-marches a ring of monsoon cumulus into a 2048x512 map: R = sunlight, G = opacity, B = sky light
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <pthread.h>
#define PI 3.14159265f
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float mx(float a,float b,float t){return a+(b-a)*t;} static inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline float h3(int x,int y,int z){uint32_t h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffff)/32768.f-1;}
static float n3(float x,float y,float z){float X=floorf(x),Y=floorf(y),Z=floorf(z);int i=X,j=Y,k=Z;x-=X;y-=Y;z-=Z;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);
  return mx(mx(mx(h3(i,j,k),h3(i+1,j,k),x),mx(h3(i,j+1,k),h3(i+1,j+1,k),x),y),mx(mx(h3(i,j,k+1),h3(i+1,j,k+1),x),mx(h3(i,j+1,k+1),h3(i+1,j+1,k+1),x),y),z);}
static float fb(float x,float y,float z,int o){float a=.55f,r=0;for(int i=0;i<o;i++){r+=a*n3(x,y,z);x=x*2.07f+3.1f;y=y*2.07f+1.7f;z=z*2.07f-2.3f;a*=.5f;}return r;}
#ifndef SEEDX
#define SEEDX 31.4f
#define SEEDZ 5.9f
#endif
#define BASE 1500.f
#define THK 2600.f
static float cover(float x,float z){float c=fb(x/6200.f+SEEDX,.5f,z/6200.f+SEEDZ,3)+.35f*fb(x/1700.f,7.5f,z/1700.f,2);return ss(.06f,.55f,c+.05f);}
static float dens(float x,float y,float z,int o){float c=cover(x,z);if(c<=0)return 0;float top=THK*powf(c,.8f)*(.55f+.45f*n3(x/2600.f,2,z/2600.f)*.5f+.25f),h=(y-BASE)/top;if(h<0||h>1)return 0;float p=ss(0,.05f,h)*(1-ss(.45f,1,h));float n=fb(x/900.f,y/760.f,z/900.f,o+1);n=1-2.2f*fabsf(n);return cl((c*p*1.55f-.46f+.42f*n*(.4f+.6f*h))*2.2f,0,1);}
#define W 2048
#define HH 512
static uint8_t *px;static float S[3];
static void *run(void*a){for(int j=(int)(long)a;j<HH;j+=2)for(int i=0;i<W;i++){float az=(i+.5f)/W*2*PI-PI,v=1-(j+.5f)/HH,el=(-1+64*v*v*.55f+64*v*.45f)*PI/180;float d[3]={sinf(az)*cosf(el),sinf(el),-cosf(az)*cosf(el)};float T=1,L=0,A=0;
  if(el>.004f){float t0=BASE/d[1],t1=fminf((BASE+THK*1.1f)/d[1],70000);if(t0<62000){int N=190;float dt=(t1-t0)/N;if(dt>170)dt=170;float jt=fmodf(52.9829189f*fmodf(.06711056f*i+.00583715f*j,1),1);for(float t=t0+dt*jt;t<t1&&T>.02f;t+=dt){float x=d[0]*t,y=d[1]*t,z=d[2]*t,q=dens(x,y,z,5);if(q<=0)continue;float od=0,st=70;for(int k=0;k<6;k++){float s=st*(k+.5f);od+=dens(x+S[0]*s,y+S[1]*s,z+S[2]*s,3)*st;st*=1.35f;}
        float ext=q*.0085f*dt,tr=expf(-ext),lit=.75f*expf(-od*.0065f)+.25f*expf(-od*.0016f);float cosv=d[0]*S[0]+d[1]*S[1]+d[2]*S[2];lit*=.85f+.5f*powf(cl(cosv,0,1),4);float amb=.35f+.65f*cl((y-BASE)/THK,0,1);float fade=expf(-t/24000.f);L+=T*(1-tr)*lit*fade;A+=T*(1-tr)*amb*fade;T*=mx(1,tr,fade);}}}
  uint8_t*p=px+(j*W+i)*3;p[0]=255*cl(sqrtf(L),0,1);p[1]=255*cl(1-T,0,1);p[2]=255*cl(A,0,1);}return 0;}
int main(int c,char**v){float az=238*PI/180,el=36*PI/180;S[0]=sinf(az)*cosf(el);S[1]=sinf(el);S[2]=-cosf(az)*cosf(el);px=malloc(W*HH*3);pthread_t t[2];for(long i=0;i<2;i++)pthread_create(t+i,0,run,(void*)i);for(int i=0;i<2;i++)pthread_join(t[i],0);FILE*f=fopen(v[1],"wb");fprintf(f,"P6 %d %d 255\n",W,HH);fwrite(px,1,W*HH*3,f);fclose(f);return 0;}
