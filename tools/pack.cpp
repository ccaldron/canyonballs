// pack.cpp - thins the canyon mesh to a Quest-sized triangle count and packs everything into one binary
// usage: pack <raw dir> <out.bin> <target triangles>
#include "meshoptimizer.h"
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <cstring>
#include <algorithm>
#include <string>
using namespace std; typedef unsigned int U; typedef unsigned char u8; typedef unsigned short u16;
static vector<u8> out; static void w8(u8 v){out.push_back(v);} static void w16(u16 v){w8(v&255);w8(v>>8);} static void w32(U v){w16(v&65535);w16(v>>16);} static void wf(float f){U u;memcpy(&u,&f,4);w32(u);}
static void delta16(const vector<u16>&a){ // two byte planes of zigzag deltas: deflates well
  vector<u16> d(a.size()); u16 p=0; for(size_t i=0;i<a.size();i++){short z=(short)(a[i]-p);p=a[i];d[i]=(u16)((z<<1)^(z>>15));} for(u16 v:d)w8(v&255); for(u16 v:d)w8(v>>8);}
static void delta8(const vector<u8>&a){u8 p=0;for(u8 v:a){w8((u8)(v-p));p=v;}}
template<class T> static vector<T> rd(FILE*f,size_t n){vector<T>v(n);if(fread(v.data(),sizeof(T),n,f)!=n){fprintf(stderr,"short read\n");exit(1);}return v;}
int main(int c,char**v){ string dir=v[1]; size_t target=atoi(v[3]); FILE*f=fopen((dir+"/mesh.raw").c_str(),"rb"); auto hd=rd<int>(f,4); int NT=hd[0],NR=hd[1]; size_t M=(size_t)NT*NR; auto ring=rd<float>(f,NR); auto Y=rd<float>(f,M),UP=rd<float>(f,M),SU=rd<float>(f,M),AM=rd<float>(f,M*3); fclose(f);
  const float PI=3.14159265f; vector<float> pos(M*3),wp(M*3),at(M*5); const int NA=5;
  for(int k=0;k<NR;k++)for(int t=0;t<NT;t++){size_t o=(size_t)k*NT+t;float a=t*2*PI/NT,x=sinf(a)*ring[k],z=2.0f-cosf(a)*ring[k],y=Y[o];pos[o*3]=x;pos[o*3+1]=y;pos[o*3+2]=z;
    float ey=y-1.6f,r=sqrtf(x*x+ey*ey+z*z),s=logf(r/.4f)/r; // error as seen from the platform
    float dx=x,dz=z; float riv=(r>150&&r<1000&&y<-120)?1.35f:1.f; if(fabsf(a>PI?2*PI-a:a)>1.75f) riv=.45f; s*=riv; wp[o*3]=dx*s;wp[o*3+1]=ey*s;wp[o*3+2]=dz*s;
    float L=(AM[o*3]+AM[o*3+1]+AM[o*3+2])/3; at[o*NA]=sqrtf(SU[o]);at[o*NA+1]=sqrtf(L);at[o*NA+2]=UP[o];at[o*NA+3]=AM[o*3]-AM[o*3+2];at[o*NA+4]=0;}
  vector<U> idx; idx.reserve(M*6); for(int k=0;k+1<NR;k++)for(int t=0;t<NT;t++){U a=k*NT+t,b=k*NT+(t+1)%NT,cc=a+NT,d=b+NT; float e1=fabsf(Y[a]-Y[d]),e2=fabsf(Y[b]-Y[cc]); if(e1<=e2){idx.insert(idx.end(),{a,b,d,a,d,cc});}else{idx.insert(idx.end(),{a,b,cc,b,d,cc});}}
  float w[NA]={.006f,.006f,.0025f,.004f,0}; float err=0; vector<U> r(idx.size());
  size_t n=meshopt_simplifyWithAttributes(r.data(),idx.data(),idx.size(),wp.data(),M,12,at.data(),NA*4,w,NA,nullptr,target*3,1.f,0,&err); r.resize(n); fprintf(stderr,"%zu -> %zu triangles, error %.5f\n",idx.size()/3,n/3,err);
  // hole under the feet
  {U c0=0; for(int t=1;t+1<NT;t+=64){} (void)c0;}
  // chunks: 20 slices x 4 distance bands
  const int SL=20,BD=4; vector<vector<U>> ch(SL*BD); for(size_t i=0;i<n;i+=3){float x=0,z=0;for(int q=0;q<3;q++){x+=pos[r[i+q]*3]/3;z+=pos[r[i+q]*3+2]/3;} float a=atan2f(x,-z); if(a<0)a+=2*PI; float d=hypotf(x,z); int s=min(SL-1,(int)(a/(2*PI)*SL)),b=d<70?0:d<280?1:d<850?2:3; auto&q=ch[s*BD+b]; q.insert(q.end(),{r[i],r[i+1],r[i+2]});}
  w32(0x31594E43); w16(NR); w16(NT); for(float q:ring)wf(q); int cnt=0; for(auto&q:ch)if(q.size())cnt++; w32(cnt); size_t tv=0,tt=0;
  for(size_t ci=0;ci<ch.size();ci++){auto&q=ch[ci];if(q.empty())continue; vector<U> rm(M,~0u),loc(q.size()); vector<U> vs; for(size_t i=0;i<q.size();i++){if(rm[q[i]]==~0u){rm[q[i]]=vs.size();vs.push_back(q[i]);}loc[i]=rm[q[i]];}
    vector<U> o1(loc.size()); meshopt_optimizeVertexCache(o1.data(),loc.data(),loc.size(),vs.size()); vector<U> o2(vs.size()); meshopt_optimizeVertexFetchRemap(o2.data(),o1.data(),o1.size(),vs.size()); vector<U> nv(vs.size()); for(size_t i=0;i<vs.size();i++)nv[o2[i]]=vs[i]; for(auto&x:o1)x=o2[x];
    if(nv.size()>65535){fprintf(stderr,"chunk too big\n");return 1;} w32(nv.size()); w32(o1.size()); vector<u16> A,B,H,I; vector<u8> S,R,G,Bl,U_; auto e8=[&](float x){return (u8)min(255.f,max(0.f,sqrtf(max(0.f,x))*255+.5f));};
    for(U o:nv){A.push_back(o/NT);B.push_back(o%NT);H.push_back((u16)min(65535.f,max(0.f,(Y[o]+226)/270*65535)));S.push_back(e8(SU[o]));R.push_back(e8(AM[o*3]/1.6f));G.push_back(e8(AM[o*3+1]/1.6f));Bl.push_back(e8(AM[o*3+2]/1.6f));U_.push_back((u8)(max(0.f,UP[o])*255));}
    for(U x:o1)I.push_back(x); delta16(A);delta16(B);delta16(H);delta8(S);delta8(R);delta8(G);delta8(Bl);delta8(U_);delta16(I); tv+=nv.size();tt+=o1.size()/3;}
  fprintf(stderr,"%d chunks, %zu vertices, %zu triangles\n",cnt,tv,tt);
  f=fopen((dir+"/river.raw").c_str(),"rb"); auto h=rd<int>(f,4); auto rv=rd<float>(f,h[0]*7); fclose(f); w32(h[0]);w32(h[1]);w32(h[2]); for(float x:rv)wf(x);
  f=fopen((dir+"/hit.raw").c_str(),"rb"); auto ht=rd<float>(f,381*293); fclose(f); vector<u16> hh; for(float x:ht)hh.push_back((u16)min(65535.f,max(0.f,(x+226)/270*65535))); delta16(hh);
  f=fopen((dir+"/wall.raw").c_str(),"rb"); auto wl=rd<float>(f,31*81); fclose(f); vector<u16> ww; for(float x:wl)ww.push_back((u16)((x+145)/150*65535)); delta16(ww);
  f=fopen((dir+"/plants.raw").c_str(),"rb"); fseek(f,0,2); size_t np=ftell(f)/24; fseek(f,0,0); auto pl=rd<float>(f,np*6); fclose(f); w32(np); vector<u16> a[4]; vector<u8> b[2]; for(size_t i=0;i<np;i++){a[0].push_back((u16)((pl[i*6]+3500)/7000*65535));a[1].push_back((u16)((pl[i*6+1]+226)/270*65535));a[2].push_back((u16)((pl[i*6+2]+3500)/7000*65535));a[3].push_back((u16)(pl[i*6+3]*4096));b[0].push_back((u8)pl[i*6+4]);b[1].push_back((u8)min(255.f,sqrtf(max(0.f,pl[i*6+5]))*255+.5f));} for(auto&q:a)delta16(q);for(auto&q:b)delta8(q);
  f=fopen(v[2],"wb"); fwrite(out.data(),1,out.size(),f); fclose(f); fprintf(stderr,"%.2f MB raw\n",out.size()/1e6); }
