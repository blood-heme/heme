#include <cmath>
#include <algorithm>
#include <random>
#include <vector>
#include <cstdio>
using namespace std;
using F=double;
struct V{
 F r=0,g=0,b=0;
 V operator+(V v)const{return {r+v.r,g+v.g,b+v.b};}
 V operator-(V v)const{return {r-v.r,g-v.g,b-v.b};}
 V operator*(F f)const{return {r*f,g*f,b*f};}
};
V rgb(int c){return {F(c>>16),F((c>>8)&255),F(c&255)};}
F sat(F v){return clamp(v,0.,1.);}
F sm(F x){x=sat(x);return x*x*(3-2*x);}
template<class T>T mix(T a,T b,F f){return a+(b-a)*sat(f);}
mt19937 gen(318);
F randf(){return gen()/4294967296.;}
F r(F a,F b){return a+randf()*(b-a);}
F sq(F x){return x*x;}
F hsh(int x,int y){
 unsigned a=x*0x26858217u+y*0xeaa684f7u;
 a=(a^(a>>16))*0x7feb352du;a=(a^(a>>15))*0x846ca68bu;
 return (a^(a>>16))/2147483648.-1;
}
F n(F x,F y){int i=floor(x),j=floor(y);F u=sm(x-i),v=sm(y-j);
 return mix(mix(hsh(i,j),hsh(i+1,j),u),mix(hsh(i,j+1),hsh(i+1,j+1),u),v);}
F fb(F x,F y,int oct=6,F fall=.51){
 F t=0,w=1;for(int i=0;i<oct;i++){t+=w*n(x,y);w*=fall;F a=x*1.72+y*1.07+33;y=y*1.72-x*1.07+6;x=a;}return t;}
V cross(V a,V b){return {a.g*b.b-a.b*b.g,a.b*b.r-a.r*b.b,a.r*b.g-a.g*b.r};}
F dot(V a,V b){return a.r*b.r+a.g*b.g+a.b*b.b;}
V unit(V a){return a*(1/sqrt(dot(a,a)));}

#include <cstdint>
#include <array>
#include <cassert>
template<int Width,int Height> struct Atlas {
 vector<uint32_t> pixels = vector<uint32_t>(Width*Height);
 int cursor;
 explicit Atlas(int rows):cursor(rows*Width){}
 void put(int index,int local,int brickSize,unsigned value){
    auto &start=pixels.at(index);
    if(!start){start=cursor;cursor+=brickSize/4;}
    auto &word=pixels.at(start+local/4);
    int shift=8*(local%4);
    word=(word&~(255u<<shift))|(value<<shift);
 }
 void save(const char *name){
    fprintf(stderr,"%s: %d / %zu words\n",name,cursor,pixels.size());
    FILE *file=fopen(name,"wb");assert(file);
    fwrite(pixels.data(),4,pixels.size(),file);fclose(file);
 }
};
