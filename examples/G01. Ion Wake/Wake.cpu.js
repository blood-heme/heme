// Software backend for Ion Wake's 2D draw list. Only the procedural material
// needs a custom implementation. All motion and timing come from the frame.
function wakeSoftware(ctx, atlas) {
  const width = ctx.canvas.width, height = ctx.canvas.height;
  const image = ctx.createImageData(width,height);
  const pixels = new Uint32Array(image.data.buffer);
  const cyan = [28,231,255], violet = [153,58,255], pink = [255,22,105], gold = [255,151,18];
  const hues = [pink,violet,gold];
  const {abs, min, max, floor, ceil, sin, cos, exp, sqrt} = Math;
  function light(i, hue, level) {
    const p = pixels[i];
    pixels[i] = 0xff000000 | min(255,(p&255)+level*hue[0]) |
      min(255,((p>>>8)&255)+level*hue[1])<<8 | min(255,((p>>>16)&255)+level*hue[2])<<16;
  }
  function area(x,y,r,paint) {
    const left=max(0,floor(x-r)), right=min(width,ceil(x+r));
    const bottom=min(height,ceil(y+r));
    for (let py=max(0,floor(y-r));py<bottom;py++)
      for (let px=left;px<right;px++) paint(py*width+px,px+0.5-x,py+0.5-y);
  }
  function neon(i,hue,d) {
    light(i,hue,1.7*exp(-d)+0.45*exp(-d*0.19));
    if (d<1) light(i,[255,255,255],0.62*(1-d));
  }
  function field(v) {
    // Wake.wgsl inputs: t, pilot, blast, status, 12 drones, 10 bolts, 10 paths.
    if (v.length!==119 || width!==800 || height!==500) throw Error('Unexpected Wake material layout');
    const [t,x,y,u,w,bx,by,age,reach,charge,hull,flash,mode]=v;
    const demo=mode===0, cx=demo?400:bx, cy=demo?250:by;
    const time=demo?(t*0.48%1)*0.86:age, radius=time*(demo?335:reach);
    const power=min(1,max(0,(1.12-time)/0.47));
    pixels.fill(0xff100704);
    for(let py=40;py<460;py++) {
      const bend=3.7*sin(py*0.025+t);
      for(let px=8;px<792;px++) {
        const i=py*width+px, dx=px-cx, dy=py-cy;
        const r=power?sqrt(dx*dx+dy*dy):0, edge=r-radius;
        const wave=power && abs(edge)<130 ? power*exp(-abs(edge)*0.031) : 0;
        const shift=wave*25/max(r,1);
        const a=abs(((px+bend-dx*shift+39)%26)-13);
        const b=abs(((py+3.4*cos(px*0.022-t)-dy*shift+39)%26)-13);
        const grid=min(a,b);
        if(grid<2) light(i,[40+px*0.1,80-px*0.065,210],(2-grid)*(0.12+wave*0.26));
        if(wave && abs(edge)<48) {
          light(i,cyan,power*(1.9*exp(-abs(edge)*0.62)+0.35*exp(-abs(edge)*0.059)));
          light(i,violet,power*1.8*exp(-abs(edge+10)*0.52));
        }
        if(px===8 || px===791 || py===40 || py===459) light(i,cyan,0.68+flash*0.2);
      }
    }
    for(let j=0;j<10 && mode===1;j++) {
      const k=49+j*4, p=89+j*3;
      if(v[p+1]>=0.34) continue;
      const ux=v[k+2], uy=v[k+3], len=min(255,v[p]);
      for(let d=0;d<len;d+=2) {
        const elapsed=d/760+v[p+1], fade=1-elapsed/0.34;
        if(fade<=0) break;
        for(const side of [-1,1]) {
          const crest=side*(3+183*elapsed);
          area(v[k]-d*ux-uy*crest,v[k+1]-d*uy+ux*crest,3,(i,a,b)=>light(i,cyan,0.09*fade/(1+a*a+b*b)));
        }
      }
      if(v[p+2]>0.5) area(v[k],v[k+1],24,(i,a,b)=>{
        const along=max(0,abs(a*ux+b*uy+6)-7), across=b*ux-a*uy;
        neon(i,cyan,sqrt(along*along+across*across));
      });
    }
    for(let j=0;j<12;j++) {
      const k=13+j*3, kind=j%3, hue=hues[kind], fade=v[k+2];
      if(fade>0) {
        if(fade<0.4) area(v[k],v[k+1],fade*235+6,(i,a,b)=>{
          const d=abs(sqrt(a*a+b*b)-fade*235);
          if(d<6) light(i,hue,(0.4-fade)*exp(-d*0.5));
        });
        continue;
      }
      const angle=t*(0.9+0.45*kind)+j*2.4, c=cos(angle), s=sin(angle);
      area(v[k],v[k+1],28,(i,a,b)=>{
        const h=abs(a*c+b*s), l=abs(b*c-a*s);
        const d=kind===0?abs(h+l-12)*0.707:kind===1?abs(max(h,h*0.5+l*0.866)-10)
          :abs(max(h+0.58*l,l+0.58*h)-11);
        neon(i,hue,d);
        light(i,hue,0.9*exp(-abs(sqrt(a*a+b*b)-3)*1.55));
      });
    }
    if(mode<2) area(x,y,34,(i,a,b)=>{
      const h=a*u+b*w, l=abs(b*u-a*w), r=sqrt(a*a+b*b);
      const wing=max(abs(l-(14-h)*0.42),-10-h,h-14);
      neon(i,cyan,min(wing,max(abs(h+4+0.54*l),l-10)));
      if(Math.atan2(a,-b)+Math.PI<2*Math.PI*charge) light(i,cyan,exp(-abs(r-21)*1.3));
      if(flash>0) light(i,pink,flash*exp(-abs(r-26)*0.55));
    });
    for(let i=0;i<197;i++) if(i%39.4<36)
      for(let j=474;j<482;j++) light(j*width+575+i,cyan,i<197*charge?0.95:0.13);
    for(let i=0;i<66;i++) if(i%22<18)
      for(let j=14;j<24;j++) light(j*width+709+i,pink,i<22*hull?1:0.13);
    if(mode!==1) for(let j=181;j<=315;j++) {
      pixels.fill(0xff160704,j*width+227,j*width+574);
      for(let i=227;i<=573;i++) if(i===227 || i===573 || j===181 || j===315) light(j*width+i,cyan,0.6);
    }
  }

  // HUD glyphs and particles use the engine's packed bitmap and atlas records.
  return words=>{
    const f=new Float32Array(words.buffer,words.byteOffset,words.length);
    const end=4+12*words[3];
    for(let b=4;b<end;b+=12) {
      const table=words[end+1+(b-4)/12];
      if(words[b+11]&0x40000000) {
        const p=table+1+3*words[table];
        field(f.subarray(p+2,p+2+words[p+1]));
        continue;
      }
      const x=f[b],y=f[b+1],scale=f[b+2],stride=words[b+4],tint=words[b+9];
      const w=words[b+7],h=words[b+8];
      if(scale<=0) continue;
      const right=min(width,ceil(x+w*scale)),bottom=min(height,ceil(y+h*scale));
      for(let py=max(0,floor(y));py<bottom;py++) for(let px=max(0,floor(x));px<right;px++) {
        const a=floor((px+0.5-x)/scale),c=floor((py+0.5-y)/scale);
        if(a<0 || c<0 || a>=w || c>=h) continue;
        const i=py*width+px;
        if(stride===0xffffffff) {
          if(words[b+5+(c>>2)]>>((c%4)*5+4-a)&1) pixels[i]=tint;
        } else {
          const texel=atlas[words[b+3]+(words[b+6]+c)*stride+words[b+5]+a];
          light(i,[tint&255,(tint>>8)&255,(tint>>16)&255],(texel>>>24)*(tint>>>24)/65025);
        }
      }
    }
    ctx.putImageData(image,0,0);
  };
}
