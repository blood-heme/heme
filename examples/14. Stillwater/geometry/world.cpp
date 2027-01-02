#include "model.hpp"
#include "boat.hpp"

// Logarithmic z spacing keeps the sampling density proportional to
// projected size. One world unit is one metre, Y points up.
Atlas<2048,1024> world(448);
// Four conservative height bounds for each run of eight depth layers.
// Radii in projected columns cover rays with different amounts of parallax.
int tops[19][2048] = {};
void bounds() {
    for(int b=0;b<19;b++)for(int x=0;x<2048;x++){
        uint32_t word=0;
        int previous=-1,peak=0,shift=0;
        for(int radius:{4,16,64,256}){
            for(int i=previous+1;i<=radius;i++){
                if(x>=i)peak=max(peak,tops[b][x-i]);
                if(x+i<2048)peak=max(peak,tops[b][x+i]);
            }
            word|=uint32_t(min(255,(peak+1)/2))<<shift;
            previous=radius;
            shift+=8;
        }
        world.pixels[(172+b)*2048+x]=word;
    }
}
double height(double x,double z){
 double u=x/z;
 double shore=abs(x)-(9+z*.107+3*sin(z*.21+u*4)+5*sin(z*.082+u*3));
 double rock=fb(x*.8,z*.34,4);
 double land=shore*.16+rock*.21+fb(x*.15,z*.07)*min(2.,z*.013);
 double valley=.027+.186*abs(sin(u*3.65+.22))+.038*sin(u*16)+.033*n(u*17,7);
 double ridge=valley+.097*fb(x*.009,z*.0017,7,.50);
 double mountain=z*(ridge-.37*sq(log(z/530.))-.022);
 return max(min(land,z*(.051+fb(x*.012,z*.007)*.022)),mountain);
}
void leaf(V p,int c){
 int i=floor(log(p.b/16)/.027+.5);
 int x=int(1024+p.r/p.b*1024),y=int(p.g/p.b*1024);
 if(x<0||x>=2048||y<0||y>=512||i<0||i>=64)return;
 tops[i/8][x]=max(tops[i/8][x],y+1);
 world.put(192*2048+i*4096+(y/16)*128+x/16,y%16*16+x%16,256,c);
}
void pine(V root,double h){
 V axis={r(-.045,.045)*h,h,r(-.04,.04)*h};
 double step=root.b/1500;
 for(double y=0;y<h;y+=step){
    V mid=root+axis*(y/h);
    double width=h*(.011-.009*y/h);
    for(double x=-width;x<=width;x+=step)leaf(mid+V{x,0,0},150+int(22*x/width));
 }
 double spread=r(.11,.19),base=r(.1,.27),phase=r(0,6);
 for(double t=.01;t<1-base;t+=r(.016,.035)+step/h){
    V mid=root+axis*(1-t);
    phase+=r(.5,2);
    for(int k=0;k<6;k++){
        double a=k*1.047+phase+r(-.34,.34);
        V dir={cos(a),r(-.54,.12),sin(a)},side={-sin(a),0,cos(a)};
        double length=h*spread*pow(t,.72)*r(.6,1.2);
        for(double d=0;d<length;d+=step){
            V q=mid+dir*d;
            double l=(length-d)*r(.12,.46);
            V twig=side*r(-1,1)+V{0,r(-.65,.35),0}+dir*.4;
            for(double b=0;b<l+step;b+=step){
                double shade=16+30*d/length+max(0.,-dir.r*root.r/root.b)*50+r(-18,18);
                leaf(q+twig*b+V{0,r(-step,step),0},clamp(int(shade),1,125));
            }
        }
    }
 }
}
int main(){
 gen.seed(4);draw();boat.save("hull.bin");
 for(int i=0;i<148;i++){
    double z=16*exp(.027*i);
    for(int j=0;j<2048;j++){
        double x=(j-1024)*z/1024,y=height(x,z),e=z/1024;
        V normal=unit({height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)});
        double diffuse=dot(normal,unit({-.8,.48,.24}));
        double light=sat(.39+.5*diffuse+.1*fb(x/e*.32,z*.23,4));
        int type=z>180?3:y>.29?2:1;
        int elevation=clamp(int(y/z*65535),0,65535);
        tops[i/8][j]=max(tops[i/8][j],(elevation*1024+65534)/65535);
        world.pixels[2048*i+j]=elevation+(int(light*255)<<16)+(type<<24);
    }
 }
 for(int i=0;i<1070;i++){
    double z=exp(r(log(19.),log(86.))),x=r(-.83,.83)*z;
    double y=height(x,z);
    if(y>.14)pine({x,y-.42,z},r(1.4,6.4));
 }
 // Shore boulders occupy the same grid as the pines.
 for(int i=0;i<5200;i++){
    double z=exp(r(log(16.),log(83.))),x=r(-.85,.85)*z;
    double y=height(x,z);
    if(y<-.3||y>.52)continue;
    double width=r(.055,.54),radius=width*r(.24,.69),step=z/1350;
    for(double dx=-width;dx<=width;dx+=step) {
        double rise=radius*sqrt(max(0.,1-sq(dx/width)))+r(-step,step);
        for(double dy=-.19;dy<=rise;dy+=step)
            leaf({x+dx,y+dy,z},int(184+55*sat(dy/radius)+r(-4,8)));
    }
 }
 // Repeatable colour detail for stone, snow and high clouds.
 for(int y=0;y<128;y++)for(int x=0;x<2048;x++){
    double u=x/2048.,v=y/128.;
    auto detail=[&](double a,double b){return fb(a*63,b*5,6,.57);};
    double f=mix(mix(detail(u,v),detail(u-1,v),sm(u)),mix(detail(u,v-1),detail(u-1,v-1),sm(u)),sm(v));
    world.pixels[320*2048+y*2048+x]=int(255*sat(.5+.28*f));
 }
 bounds();
 world.save("terrain.bin");
}
