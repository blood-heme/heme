// Rasterize cedar planks, fittings and oars into sparse 8-cubed bricks.
// Five luminance bits and three material bits per occupied cell.
Atlas<1024,512> boat(32);
void point(V p,V c){
 int x=round(p.r)+176,y=round(p.g)+4,z=round(p.b)+144;
 if(x<0||x>=352||y<0||y>=72||z<0||z>=288)return;
 int material=c.g>c.r*.88?1:c.g>c.r*.66?2:0;
 if(c.g>210&&c.r>230)material=3;
 int value=1+clamp(int(max({c.r,c.g,c.b})/8),0,30)+material*32;
 boat.put(x/8+44*(y/8+9*(z/8)),x%8+8*(y%8+8*(z%8)),512,value);
}
void tri(V a,V b,V c,V col){
 V u=b-a,v=c-a,w=c-b;
 int steps=1+ceil(2*sqrt(max({dot(u,u),dot(v,v),dot(w,w)})));
 for(int j=0;j<=steps;j++)for(int i=0;i<=steps-j;i++)
    point(a+u*(F(i)/steps)+v*(F(j)/steps),col);
}
void quad(V a,V b,V c,V d,V col){tri(a,b,c,col);tri(a,c,d,col);}
void rod(V a,V b,F w,V col,F end=-1){
 if(end<0)end=w;
 V dir=unit(b-a),u=unit(cross(dir,abs(dir.r)>.9?V{0,1,0}:V{1,0,0})),v=cross(dir,u);
 auto f=[&](int i){return u*cos(i*M_PI/6)+v*sin(i*M_PI/6);};
 for(int i=0;i<12;i++){
 V n=f(i),m=f(i+1);F k=sat(dot(n,unit({-.45,.7,-.9})));
 V c=col*(.64+.46*k)+rgb(0xffb65b)*(.57*pow(k,5));
 quad(a+n*w,a+m*w,b+m*end,b+n*end,c);
 tri(b,b+m*end,b+n*end,col*.78);
 }
}
F breadth(F x){return 49*(1-sq(x/164))*(1+x*.0007);}
F rim(F x){return 23+22*sq(x/164)-x*.023;}
V hull(F x,F t,F side){
 F xx=x*(.823+.177*t);
 return {xx,rim(x)*t,side*breadth(x)*(.62+.38*sqrt(t))};}
void draw(){
 V brass=rgb(0xe4a866),wood=rgb(0x994826),iron=rgb(0x201d24);
 for(int sign:{1,-1}){
 for(int i=-164;i<164;i++){
 F x=i;F l=.58+.23*sin(x/41)+r(-.04,.04)+.27*(sign<0)+.2*sq(x/164);
 for(int j=0;j<120;j++){
 F a=j/120.,b=(j+1)/120.;V c=rgb(0x914027);
 if(j<19)c=rgb(0x202830);
 if(j>89)c=rgb(0x274545);
 if(j==90||j==91||j>112)c=brass;
 F grain=.84+.13*n(x*.055,j*.5)+.05*n(x*.4,j*.2)+r(-.04,.04);
 if(j%22<3)grain*=.45;
 if(j%22==3)grain*=1.6;
 if(j%22==7&&i%31==0)c=brass;
 V color=c*(l*grain)+rgb(0xb15727)*exp(-sq((x+93)/35))*.28;
 quad(hull(x,a,sign),hull(x+1,a,sign),hull(x+1,b,sign),hull(x,b,sign),color);
 }
 if(i%11==0)rod(hull(x,0,sign),hull(x,.99,sign),1.45,wood);
 rod(hull(x,1,sign),hull(x+1,1,sign),1.9,wood);
 rod(hull(x,.91,sign),hull(x+1,.91,sign),.7,brass);
 }
 }
 for(int x=-134;x<134;x++){
 F w=breadth(x/.823)*.62;
 quad({F(x),0,-w},{F(x+1),0,-w},{F(x+1),0,w},{F(x),0,w},rgb(0x321e1a));}
 for(F x:{-98.,-27.,51.,110.}){
 for(int i=-10;i<10;i++){
 F a=x+i,w=breadth(a),v=breadth(a+1);
 quad({a,20,-w},{a+1,20,-v},{a+1,20,v},{a,20,w},rgb(0xd18146)*r(.75,1.24));
 }
 rod({x+10,19,-breadth(x+10)},{x+10,19,breadth(x+10)},1.55,wood);
 }
 for(F x:{-163.,163.})rod({x*.823,0,0},{x,rim(x)+4,0},2.8,wood);
 // Rolled blanket and straps on the stern seat
 rod({112,30,-21},{112,30,16},10,rgb(0x42525b));
 for(F z:{-13.,9.})rod({112,30,z},{112,30,z+3},10.5,rgb(0x5c3729));
 // Lantern
 V o={-97,20,-8};
 rod(o,o+V{0,4,0},8,iron);rod(o+V{0,4,0},o+V{0,8,0},8,brass,5);
 rod(o+V{0,8,0},o+V{0,23,0},5,rgb(0xffdf7e),4);
 for(F i:{-1.,1.})rod(o+V{i*6,6,0},o+V{i*6,23,0},.85,iron);
 rod(o+V{0,22,0},o+V{0,26,0},8,iron,4);
 rod(o+V{0,26,0},o+V{0,30,0},4,iron);
 for(int i=0;i<16;i++){
 auto pos=[&](int j){return o+V{8*cos(j*M_PI/16),24+14*sin(j*M_PI/16),0};};rod(pos(i),pos(i+1),.48,iron);}
 // port and starboard oars
 for(F sign:{-1.,1.}){
 V a={-15,35,sign*7},b={106,1,sign*136};V d=b-a;
 rod(a,a+d*.79,1.96,wood);rod(a,a+d*.12,2.3,iron);
 rod(a+d*.31,a+d*.37,2.3,brass);
 V w={3.3,2,-sign*3.4};
 quad(a+d*.74-w*.3,a+d*.8-w,b-w,b+w,wood);
 quad(a+d*.74-w*.3,b+w,a+d*.8+w,a+d*.74+w*.3,wood);
 rod(a+d*.75,b,1.6,rgb(0xbf7039),.4);
 rod(a+d*.95-w,b-w,1.2,brass);
 }
}
