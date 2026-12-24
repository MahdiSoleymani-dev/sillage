/* A live glass bottle in one small WebGL program.
   Its shape is simple enough (an arch pulled into a slab) that light can be followed
   through glass, liquid and glass again with plain formulas, so nothing is pre-recorded:
   any angle, any liquid level. Units match the Blender scene. */
window.Bottle = (() => {
  /* o: outer glass, i: cavity  [half width, floor, arch centre, half depth]; round: 1 = moon flask, 2 = cut crystal
     cut: corner cuts top/bottom outside, top/bottom inside; bev: facet round the front and back */
  const WORLDS = {
    amber: { round: 0, foot: .140, halo: [1, .62, .28], key: [1, .95, .86], pool: [.95, .50, .14], dusk: [.36, .155, .020], o: [1.12, .02, 2, .52], i: [.95, .42, 2, .37], level: 2.52, sigma: [.50, 1.28, 3.6], glow: [1.7, .782, .119], glowZ: 1.3,
      edge: [.070, .024, .005], rim: [.030, .011, .002], ink: [1.15, 1.02, .82], wall: [.010, .005, .003], floor: [1, .80, .56], capY: .4, steps: [3, 2, 6], flute: Math.PI / 24, cap: [-.07415, .12668, .14829, .17562],
      tint: [[1, .86, .70], [1, .72, .45], [1, .82, .62], [1, .85, .72], [1, .88, .74]] },
    salt: { round: 1, foot: .092, halo: [.55, .75, 1], key: [.88, .95, 1], pool: [.10, .30, .95], dusk: [.015, .16, .44], o: [1.32, .02, 1.16, .46], i: [1.16, .36, 1.16, .31], level: 1.72, sigma: [4.4, 2.45, .62], glow: [.020, .22, 1.45], glowZ: 1,
      edge: [.008, .036, .155], rim: [.030, .085, .27], ink: [.92, .98, 1.08], wall: [.002, .005, .013], floor: [.62, .80, 1], capY: .66, steps: [3, 2, 6], flute: Math.PI / 24, cap: [-0.06062, 0.18817, 0.12123, 0.19343],
      tint: [[.72, .86, 1], [.40, .62, 1], [.62, .80, 1], [.80, .90, 1], [.86, .93, 1]] },
    rose: { round: 2, foot: .112, halo: [1, .45, .42], key: [1, .90, .88], pool: [.80, .03, .07], dusk: [.20, .012, .028], o: [.92, .02, 2.18, .50], i: [.76, .46, 2.18, .35], cut: [.42, .16, .326, .10], bev: .16, level: 2.30, sigma: [1.1, 4, 3.7], glow: [.62, .0074, .047], glowZ: 1.35,
      edge: [.055, .002, .008], rim: [.20, .004, .022], ink: [1.12, .90, .80], wall: [.010, .002, .005], floor: [1, .72, .72], capY: .5, cap: [-0.06319, 0.1282, 0.12638, 0.17659], steps: [4, 3, 12], flute: Math.PI / 8,
      tint: [[2.4, 2, 1.9], [2.6, 1.2, 1.2], [1.6, 1.2, 1.1], [1.6, 1.4, 1.3], [.26, .20, .19]] } };
  const REST = -20 * Math.PI / 180;

  const CAMERA = `
    const vec3 EYE=vec3(0.,-16.,3.1); const float F=1.927711;
    vec2 cam(vec3 p,out float d){ vec3 r=p-EYE; d=r.y*.9964593-r.z*.0840763; return F*vec2(r.x,r.y*.0840763+r.z*.9964593); }`;
  const VS = `attribute vec3 p,n; uniform vec2 rot; uniform float flip; varying vec3 P,N; ${CAMERA}
    void main(){ P=p; N=n; vec3 w=vec3(p.x*rot.x-p.y*rot.y,p.x*rot.y+p.y*rot.x,p.z*flip); float d; vec2 s=cam(w,d);
      gl_Position=vec4(s.x/.20,.202247*d+2.247191*s.y,(d-16.)/6.*d,d); }`;

  const FS = `precision highp float; varying vec3 P,N;
    uniform vec2 rot; uniform float flip; uniform vec3 liq; uniform vec3 wave; uniform sampler2D back,soft,lut;
    uniform vec4 O,I; uniform vec3 KO,KI; uniform float rnd,glowZ; uniform vec3 SIG,GLOW,RIM,EDGE,GOLD,WALL; uniform vec3 Lc[5],Ld[5],Lu[5],Lv[5],Le[5]; ${CAMERA}
    vec3 toW(vec3 v){return vec3(v.x*rot.x-v.y*rot.y,v.x*rot.y+v.y*rot.x,v.z);}
    vec3 toL(vec3 v){return vec3(v.x*rot.x+v.y*rot.y,-v.x*rot.y+v.y*rot.x,v.z);}

    // ray against cut crystal: every facet is a plane, taken four at a time
    void facets(inout vec2 m,vec4 e,vec4 c){ e+=vec4(equal(e,vec4(0.)))*1e-7; vec4 t=c/e,k=step(e,vec4(0.)),a=t*k-1e5*(1.-k),b=t*(1.-k)+1e5*k;
      m=vec2(max(m.x,max(max(a.x,a.y),max(a.z,a.w))),min(m.y,min(min(b.x,b.y),min(b.z,b.w)))); }
    vec2 gem(vec3 o,vec3 d,vec4 G,vec3 K){ float W=G.x,b=G.y,t=G.z+W,h=G.w,A=W+t-K.x,B=W-b-K.y; vec2 m=vec2(-1e9,1e9); vec4 s=vec4(1.,-1.,1.,-1.),q=vec4(1.,1.,-1.,-1.);
      facets(m,vec4(d.xx,d.yy)*s,vec4(W,W,h,h)-vec4(o.xx,o.yy)*s);
      facets(m,vec4(d.zz*s.xy,d.z+d.x,d.z-d.x),vec4(t-o.z,o.z-b,A-o.z-o.x,A-o.z+o.x));
      if(K.z<=0.){ facets(m,vec4(-d.z+d.x,-d.z-d.x,d.x,d.x),vec4(B+o.z-o.x,B+o.z+o.x,W-o.x,W-o.x)); return m; }
      float H=h-K.z; vec4 dy=d.y*s,oy=o.y*s; vec2 D=vec2(d.x+d.z,d.x-d.z)*.70711,P=vec2(o.x+o.z,o.x-o.z)*.70711;
      facets(m,d.x*q+dy,W+H-o.x*q-oy); facets(m,d.z*q+dy,vec4(t,t,-b,-b)+H-o.z*q-oy);
      facets(m,D.x*q+dy,vec4(A,A,B,B)*.70711+H-P.x*q-oy); facets(m,D.y*q+dy,vec4(B,B,A,A)*.70711+H-P.y*q-oy);
      facets(m,vec4(-d.z+d.x,-d.z-d.x,d.x,d.x),vec4(B+o.z-o.x,B+o.z+o.x,W-o.x,W-o.x)); return m; }
    vec3 gemN(vec3 p,vec4 G,vec3 K){ float W=G.x,b=G.y,t=G.z+W,x=abs(p.x),s=p.x<0.?-1.:1.,d=x-W,e=p.z-t; vec2 n=vec2(s,0.);
      if(e>d){ d=e; n=vec2(0.,1.); } e=b-p.z; if(e>d){ d=e; n=vec2(0.,-1.); }
      e=(x+p.z-W-t+K.x)*.70711; if(e>d){ d=e; n=vec2(s,1.)*.70711; } e=(x-p.z-W+b+K.y)*.70711; if(e>d){ d=e; n=vec2(s,-1.)*.70711; }
      float y=abs(p.y)-G.w,g=p.y<0.?-1.:1.,f=K.z>0.?(d+y+K.z)*.70711:-1e9; if(y>d&&y>f) return vec3(0.,g,0.); if(f>d) return vec3(n.x,g,n.y)*.70711; return vec3(n.x,0.,n.y); }

    // ray against the arch slab: a box with half a cylinder on top
    vec2 slab(vec3 o,vec3 d,vec4 G,vec3 K){ if(rnd>1.5) return gem(o,d,G,K); float w=G.x,b=G.y,ZC=G.z,h=G.w;
      vec3 i=1./(d+vec3(equal(d,vec3(0.)))*1e-6);
      float a=(-h-o.y)*i.y,c=(h-o.y)*i.y; vec2 y=vec2(min(a,c),max(a,c));
      a=(-w-o.x)*i.x;c=(w-o.x)*i.x; vec2 x=vec2(min(a,c),max(a,c));
      a=(b-o.z)*i.z;c=(ZC-o.z)*i.z; vec2 z=vec2(min(a,c),max(a,c)); if(rnd>.5) c=a;
      vec2 m=vec2(max(y.x,max(x.x,z.x)),min(y.y,min(x.y,z.y)));
      vec2 q=vec2(o.x,o.z-ZC),e=vec2(d.x,d.z); float A=dot(e,e)+1e-9,B=dot(q,e),D=B*B-A*(dot(q,q)-w*w);
      vec2 r=vec2(1e9,-1e9);
      if(D>0.){ D=sqrt(D); r=vec2(max((-B-D)/A,y.x),min((-B+D)/A,y.y)); if(d.z>0.) r.x=max(r.x,c); else r.y=min(r.y,c); }
      if(rnd>.5||m.x>m.y) return r; if(r.x>r.y) return m; return vec2(min(m.x,r.x),max(m.y,r.y)); }
    vec3 nor(vec3 p,vec4 G,vec3 K,float rc,float r){ if(rnd>1.5) return gemN(p,G,K);
      vec2 n; float d,w=G.x,b=G.y,ZC=G.z,h=G.w;
      if(rnd>.5||p.z>ZC){ vec2 q=vec2(p.x,p.z-ZC); float l=length(q); n=q/max(l,1e-4); d=l-w; if(rnd>.5&&b-p.z>d){ d=b-p.z; n=vec2(0.,-1.); } }
      else { float x=abs(p.x)-w,z=b-p.z; vec2 k=max(vec2(x,z)+rc,0.); 
        if(k.x>0.&&k.y>0.){ d=length(k)-rc; n=normalize(k)*vec2(sign(p.x),-1.); } else if(x>z){ d=x; n=vec2(sign(p.x),0.); } else { d=z; n=vec2(0.,-1.); } }
      float y=abs(p.y)-h; vec2 k=max(vec2(d,y)+r,0.); if(k.x+k.y<1e-4) k=d>y?vec2(1.,0.):vec2(0.,1.);
      k=normalize(k); return vec3(n.x*k.x,sign(p.y)*k.y,n.y*k.x); }

    vec3 photo(vec3 q){ float d; vec2 s=cam(q,d); s/=d; vec2 uv=vec2(.5+s.x/.6,.45-s.y);
      float o=1.-smoothstep(.40,.5,abs(uv.x-.5)); vec3 c=pow(texture2D(back,clamp(uv,.003,.997)).rgb,vec3(2.2))*2.297;
      return mix(WALL,c,o); }
    vec3 studio(vec3 p,vec3 d){ vec3 c=vec3(.004,.002,.0015);
      for(int i=0;i<5;i++){ float k=dot(d,Ld[i]); if(k<-.02){ float t=dot(Lc[i]-p,Ld[i])/k; if(t>0.){ vec3 q=p+d*t-Lc[i];
        vec2 e=abs(vec2(dot(q,Lu[i]),dot(q,Lv[i]))); c+=Le[i]*(1.-smoothstep(.0,1.05,e.x))*(1.-smoothstep(.45,1.05,e.y)); } } }
      return c; }
    // what a ray meets once it has left the bottle (world space)
    vec3 scene(vec3 p,vec3 d,float through){
      vec3 c=vec3(0.);
      if(d.y>.015){ float t=(4.6-p.y)/d.y; if(d.z<0.) t=min(t,-p.z/d.z); c=photo(p+d*t); float g=(1.4-p.y)/d.y;
        if(through>=0.&&g>0.){ vec3 q=p+d*g; float a=max(0.,1.-length(vec2(q.x/2.5,(q.z-glowZ)/2.))); c+=mix(RIM,GLOW,through)*a*step(0.,q.z); } }
      else if(d.z<0.){ vec3 q=p+d*(-p.z/d.z); c=studio(q,vec3(d.xy,-d.z))*.12; }
      if(through>=0.) c+=RIM*(1.-through)*(.55+.20*max(p.z,0.)+.12*sin(p.x*2.1+p.z*1.3))*(.07+.13*smoothstep(-.5,.8,d.z)+.09*smoothstep(-.3,1.,sin(d.x*3.2+d.y*1.4+.8)));      // a dim room, not a flat tint
      return c+studio(p,d); }
    float fres(float c,float n){ float g=sqrt(max(n*n-1.+c*c,0.)); float a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.); return min(1.,.5*a*a*(1.+b*b)); }
    float surf(vec2 q){ return liq.x+liq.y*q.x+liq.z*q.y+wave.x*(sin(q.x*5.+wave.y)+.6*sin(q.x*8.6-q.y*6.-wave.z)); }
    vec3 surfN(vec2 q){ float a=wave.x*(5.*cos(q.x*5.+wave.y)+5.16*cos(q.x*8.6-q.y*6.-wave.z)),b=-wave.x*3.6*cos(q.x*8.6-q.y*6.-wave.z);
      return normalize(vec3(-liq.y-a,-liq.z-b,1.)); }
    float ink(vec3 p){ vec2 u=vec2(.5+p.x/1.6,(1.7-p.z)/1.2); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return 0.; return texture2D(soft,u).r; }

    // Blender's own film response (AgX), baked to a 24-step colour cube
    vec3 film(vec3 c){ c=clamp(log2(1.+max(c,0.)*64.)/10.00141,0.,1.)*23.; float b=min(floor(c.b),22.);
      vec2 u=vec2((c.r+.5)/576.,(c.g+.5)/24.); return mix(texture2D(lut,u+vec2(b/24.,0.)).rgb,texture2D(lut,u+vec2((b+1.)/24.,0.)).rgb,c.b-b); }

    void main(){
      vec3 eye=toL(vec3(EYE.xy,EYE.z*flip)), V=normalize(P-eye), n=normalize(N);
      n=normalize(n+(rnd>1.5?.0022:.0055)*vec3(sin(P.z*3.1+P.x*2.3),0.,cos(P.x*3.7-P.z*2.1)));      // pressed glass is never perfectly flat
      float cs=max(.02,-dot(V,n)), f=fres(cs,1.5);
      vec3 col=f*scene(toW(P),toW(reflect(V,n)),-1.), T=vec3(1.-f);
      if(flip<0.&&P.y<.005-O.w){ float m=ink(P); vec3 g=GOLD*(1.15+.25*scene(toW(P),toW(reflect(V,n)),-1.)); col=mix(col,g,m); T*=1.-m; }
      vec3 BODY=EDGE+RIM*.11,d=refract(V,n,1./1.5),p=P; int med=0; bool out_=false; float wet=0.,tir=0.;
      // light bounced inside the thick edge more than twice is just deep amber; following it further only makes sparkle noise
      for(int i=0;i<BOUNCES;i++){ if(tir>2.5) break;
        if(med==0){
          float o=slab(p,d,O,KO).y; vec2 k=slab(p,d,I,KI);
          if(k.x<k.y&&k.x>.0015&&k.x<o){                                    // glass to cavity
            p+=d*k.x; vec3 m=nor(p,I,KI,.14,.09); if(dot(m,d)>-.01) m=normalize(m-d*(dot(m,d)+.02));
            float h=p.z-surf(p.xy); float w=h<0.?1.36:1.; vec3 r=refract(d,m,1.5/w);
            T*=1.-.62*(1.-smoothstep(.002,.015,abs(h)));                         // the fine line where liquid meets glass
            if(FULL&&i==0&&flip>0.){ float q=-dot(V,m); if(q>.05) col+=T*fres(q,1.5)*1.6*studio(toW(p),toW(reflect(V,m))); }      // lamps mirrored by the inner wall
            if(dot(r,r)<.5){ d=reflect(d,m); p+=m*.002; tir+=1.; } else { float F=fres(-dot(d,m),w/1.5); col+=T*F*BODY; T*=1.-F; d=r; med=h<0.?2:1; p+=d*.001; } }
          else {                                                            // glass to outside
            p+=d*max(o,0.); vec3 m=nor(p,O,KO,.16,.10); float g=dot(m,d); if(g<.03) m=normalize(m+d*(.04-g));
            if(p.y<.005-O.w&&d.y<0.){ float k2=ink(p); col+=T*GOLD*.16*k2; T*=1.-k2; }
            vec3 r=refract(d,-m,1.5);
            if(dot(r,r)<.5){ d=reflect(d,m); p-=m*.002; tir+=1.; }
            else { float F=fres(dot(r,m),1.5); col+=T*F*BODY; T*=1.-F; vec3 e=scene(toW(p),toW(r),smoothstep(0.,.35,wet)); col+=T*(tir>.5?min(e,vec3(1.1)):e); out_=true; break; } } }
        else {
          float o=max(slab(p,d,I,KI).y,0.), h=p.z-surf(p.xy), v=d.z-liq.y*d.x-liq.z*d.y, t=-h/(abs(v)<1e-4?1e-4:v);
          if(t>0.&&t<o){ vec3 q=p+d*t; t-=(q.z-surf(q.xy))/(abs(v)<.05?.05*sign(v+1e-6):v); }
          bool hit=(med==2?v>0.:v<0.)&&t>.0005&&t<o; float s=hit?t:o;
          float a=dot(d.xy,d.xy)+1e-6,b=-dot(p.xy,d.xy)/a; vec2 e=p.xy+d.xy*b; float z=p.z+d.z*b,k=length(e)/.028;   // dip tube
          if(b>0.&&b<s&&k<1.&&z>I.y+.06) { float c=1.-smoothstep(.10,.30,abs(k-.28)); T*=mix(.24,.06,smoothstep(.35,.95,k))+c*(med==2?.30:.26); }
          if(med==2){ T*=exp(-SIG*s); wet+=s; }
          p+=d*s;
          if(hit){ vec3 m=surfN(p.xy); if(med==2) m=-m; float w=med==2?1.36:1./1.36; vec3 r=refract(d,m,w);
            float F=fres(max(.01,-dot(d,m)),1./w);
            if(dot(r,r)<.5) d=reflect(d,m); else { col+=T*F*scene(toW(p),toW(reflect(d,m)),smoothstep(0.,.35,wet)); T*=1.-F; d=r; med=3-med; } p+=d*.002; }      // water seen at a low angle is mostly mirror
          else { vec3 m=nor(p,I,KI,.14,.09); float g=dot(m,d); if(g<.03) m=normalize(m+d*(.04-g)); float w=med==2?1.36:1.; float h2=p.z-surf(p.xy); T*=1.-.55*(1.-smoothstep(.002,.014,abs(h2)));
            float F=fres(max(.02,dot(d,m)),1.5/w); col+=T*F*BODY; T*=1.-F; vec3 r=refract(d,-m,w/1.5); d=dot(r,r)<.5?d:r; med=0; p+=m*.0025; } }
      }
      if(!out_) col+=T*BODY;
      gl_FragColor=vec4(film(col),1.); }`;

  /* The costly glass is traced into a smaller picture. This pass lays it on the bottle's real outline, smooths its
     inner edges, and prints the lettering as metal foil at the screen's own resolution. */
  const SHELL = `precision highp float; varying vec3 P,N; const vec3 EYE=vec3(0.,-16.,3.1); uniform sampler2D pic,label,lut; uniform vec2 px,tx,rot; uniform vec3 GOLD,BACK,KEY,KI,DUSK; uniform vec4 I; uniform float front,top,rnd,WALLT;
    // distance to the cavity's outline (x,z plane) and which way that edge faces
    vec3 rimI(vec2 p){ float w=I.x,b=I.y,x=abs(p.x),s=p.x<0.?-1.:1.,z=p.y; vec2 q=vec2(p.x,z-I.z);
      if(rnd>1.5){ float t=I.z+w; vec3 m=vec3(x-w,s,0.),e=vec3(z-t,0.,1.); if(e.x>m.x)m=e; e=vec3(b-z,0.,-1.); if(e.x>m.x)m=e;
        e=vec3((x+z-w-t+KI.x)*.7071,s*.7071,.7071); if(e.x>m.x)m=e; e=vec3((x-z-w+b+KI.y)*.7071,s*.7071,-.7071); if(e.x>m.x)m=e; return m; }
      float l=length(q); if(rnd>.5||q.y>0.){ vec3 m=vec3(l-w,q/max(l,1e-3)); if(rnd>.5&&b-z>m.x) m=vec3(b-z,0.,-1.); return m; }
      vec2 k=max(vec2(x-w,b-z)+.14,0.); l=length(k); if(k.x>0.&&k.y>0.) return vec3(l-.14,k.x/l*s,-k.y/l); return x-w>b-z?vec3(x-w,s,0.):vec3(b-z,0.,-1.); }
    vec3 shade(float k){ return mix(vec3(1.),DUSK,clamp(k,0.,1.)); }       // shadow in coloured glass keeps the glass's colour
    float bell(float x,float w){ x/=w; return exp(-x*x); }
    vec3 film(vec3 c){ c=clamp(log2(1.+max(c,0.)*64.)/10.00141,0.,1.)*23.; float b=min(floor(c.b),22.);
      vec2 u=vec2((c.r+.5)/576.,(c.g+.5)/24.); return mix(texture2D(lut,u+vec2(b/24.,0.)).rgb,texture2D(lut,u+vec2((b+1.)/24.,0.)).rgb,c.b-b); }
    const vec3 LU=vec3(.299,.587,.114);
    void main(){ vec2 u=gl_FragCoord.xy*px;
      vec4 a=texture2D(pic,u+vec2(-tx.x,-tx.y)),b=texture2D(pic,u+vec2(tx.x,-tx.y)),c=texture2D(pic,u+vec2(-tx.x,tx.y)),d=texture2D(pic,u+tx),m=texture2D(pic,u);
      float A=dot(a.rgb,LU),B=dot(b.rgb,LU),C=dot(c.rgb,LU),D=dot(d.rgb,LU),M=dot(m.rgb,LU),lo=min(M,min(min(A,B),min(C,D))),hi=max(M,max(max(A,B),max(C,D)));
      vec2 g=vec2(C+D-A-B,A+C-B-D); g*=1./(min(abs(g.x),abs(g.y))+max((A+B+C+D)*.03125,.0078)); g=clamp(g,-8.,8.)*tx;
      vec4 e=.5*(texture2D(pic,u-g*.1667)+texture2D(pic,u+g*.1667)),f=e*.5+.25*(texture2D(pic,u-g*.5)+texture2D(pic,u+g*.5)); float L=dot(f.rgb,LU);
      if(L<lo||L>hi) f=e; vec3 o=f.rgb/max(f.a,.05);
      /* light and shade: key lamp upper left, darker towards the floor and the far side, the cap's shadow on the
         shoulder, the disc's glow wrapping the edges, and a window reflection that slides over the front as it turns */
      vec3 w=vec3(P.x*rot.x-P.y*rot.y,P.x*rot.y+P.y*rot.x,P.z),N1=normalize(N),nw=vec3(N1.x*rot.x-N1.y*rot.y,N1.x*rot.y+N1.y*rot.x,N1.z),v=normalize(w-EYE),r=reflect(v,nw);
      float lit=(1.10-.30*smoothstep(-.9,1.2,w.x))*(.74+.26*smoothstep(-.05,1.0,P.z)); vec3 cq=(w-vec3(.10,-.05,top))*vec3(1.,1.,1.4);
      lit*=1.-.55*exp(-max(0.,length(cq)-.38)*5.5);
      float az=atan(r.x,max(.05,-r.y))+.70,face=smoothstep(.6,.97,-N1.y),rim=pow(1.-min(1.,abs(dot(v,nw))),2.5)*smoothstep(.1,2.2,P.z);
      vec3 glint=BACK*rim*.22;
      if(face>0.){ /* the cavity's rounded edge, seen through the front: a dark contour with a thin lamp line beside it, as in real thick glass */
        vec3 vl=refract(vec3(v.x*rot.x+v.y*rot.y,-v.x*rot.y+v.y*rot.x,v.z),vec3(0.,-1.,0.),.6667); vec2 c=P.xz+vl.xz/vl.y*(-I.w-P.y); vec3 e=rimI(c);
        float low=smoothstep(-.95,-.5,e.z),side=.5+.5*sin(e.y*2.6+e.z*1.1-az*2.2+.4),run=.35+.65*smoothstep(-.3,.6,sin(c.y*2.1+e.y*1.7+az*2.));
        o*=shade(face*(WALLT*smoothstep(.0,.05,e.x)+.80*bell(e.x-.012,.015)+.42*bell(e.x-.050,.036)*(1.25-side)+.55*low*bell(e.x-.118,.007))*(.5+.5*side));
        glint+=KEY*face*(0.62*bell(e.x+.022-.010*sin(az*2.),.0070)*side*run+.20*low*bell(e.x-.100,.0065)*(1.-.6*side)*run);
        // the big window light: level lower edge, soft sides, drifting across as the bottle turns
        float wx=c.x+az*1.5; glint+=mix(BACK,KEY,.35)*face*smoothstep(.0,-.05,e.x)*smoothstep(-.03,.05,c.y-top*.555)*(.085*smoothstep(-.82,-.70,wx)*(1.-smoothstep(.30,.75,wx))+.15*bell(wx+.60,.035)); }
      float e2=N1.y*N1.y,bend=4.*e2*(1.-e2)*(rnd>1.5?.22:1.),phi=atan(nw.x,-nw.y),tall=smoothstep(1.,.45,abs(nw.z))*smoothstep(.12,.9,P.z);          // strip lamps caught by the rounded outer edge
      glint+=KEY*bend*tall*(.95*bell(phi+.95,.11)+.80*bell(phi-.62,.09)); o*=shade(.55*bend*(bell(phi+.55,.14)+bell(phi-.25,.14))*tall);
      o=clamp(o*max(lit,1.)*shade((1.-min(lit,1.))*1.15),0.,1.); o=1.-(1.-o)*(1.-clamp(glint,0.,1.));
      if(P.y<front){ vec2 q=vec2(.5+P.x/1.6,(1.7-P.z)/1.2),h=vec2(.0016,.0021); float k=texture2D(label,q,-.6).r;
        float s=texture2D(label,q+vec2(-.0035,-.0060),2.2).r; o*=1.-.50*s*(1.-k);                                   // the letters' own soft shadow
        float gx=texture2D(label,q+vec2(h.x,0.)).r-texture2D(label,q-vec2(h.x,0.)).r,gz=texture2D(label,q+vec2(0.,h.y)).r-texture2D(label,q-vec2(0.,h.y)).r;
        vec3 n=normalize(vec3(-gx*.55,-1.,gz*.55)); n=vec3(n.x*rot.x-n.y*rot.y,n.x*rot.y+n.y*rot.x,n.z);
        float sh=.5+.5*sin(n.x*4.2+n.z*2.2+P.x*1.3-P.z*.7+.9),up=clamp(n.z*1.2,-.35,.5); o=mix(o,film(GOLD*(1.45+.95*sh*sh+up))*mix(1.,lit,.45),k); }
      gl_FragColor=vec4(o,1.); }`;

  // bottle mirrored in the wet floor: blurred and rippled more the further it falls
  const QVS = `attribute vec2 q; uniform vec4 box; uniform float z; varying vec2 uv,s; void main(){ uv=q; s=vec2(box.x+q.x*box.z,box.y+q.y*box.w);
      gl_Position=vec4(s.x/.20,1.-(s.y-.095)/.445,z,1.); }`;
  const FLOOR = `precision mediump float; varying vec2 s; uniform sampler2D mir; uniform vec3 tint; uniform float foots; uniform vec3 POOL;
    float h(vec2 p){ p=fract(p*vec2(.3183,.3671)+.1); p*=17.; return fract(p.x*p.y*(p.x+p.y)); }
    float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ float k=max(0.,s.y-.60),g=k/.385; vec2 w=vec2(s.x*26.,s.y*70.);
      vec2 e=vec2(ns(w)-.5,ns(w*1.7+9.)-.5)*vec2(.030,.05)*g; vec4 c=vec4(0.); float a=0.;
      for(int i=-4;i<=4;i++){ float t=float(i)/4.,u=1.-t*t*.8; vec2 o=vec2(.012*g*sin(float(i)*2.4),t*(.004+.055*g));
        c+=u*texture2D(mir,vec2((s.x+.20)/.40,1.-(s.y-.095)/.89)+e+o); a+=u; }
      c/=a; float fx=s.x/foots,fy=(s.y-.667)/.010,fz=s.x/(foots*(1.30+1.2*g)),fw=(s.y-.668)/.030,foot=max(.66*exp(-fx*fx*fx*fx-fy*fy),.46*exp(-fz*fz*fz*fz)*(fw<0.?exp(-fw*fw*3.):exp(-fw*.55)));
      float px_=s.x/(foots*.62),pool=.30*exp(-px_*px_)*smoothstep(.0,.10,g)*exp(-g*3.2)*(.55+.9*ns(vec2(s.x*55.,s.y*150.))); float fade=(1.-smoothstep(.90,.985,s.y))*smoothstep(.0,.02,k); 
      gl_FragColor=vec4(c.rgb*tint*(.70-.30*g),c.a)*fade; gl_FragColor=vec4(gl_FragColor.rgb*(1.-foot)+POOL*pool,max(gl_FragColor.a,foot)); }`;      // dark where it touches the floor
  const CAP = `precision highp float; varying vec2 uv; uniform sampler2D cap; uniform float ph; uniform vec3 g;
    vec4 cell(float i){ i-=g.z*step(g.z-.5,i); float w=floor((i+.5)/g.x); vec2 c=vec2(i-w*g.x,w); return texture2D(cap,(c+clamp(uv,.004,.996))/g.xy); }
    void main(){ float i=floor(ph); gl_FragColor=mix(cell(i),cell(i+1.),ph-i); }`;

  function mesh(w) {                                  // rounded slab with exact normals
    const v = [], ix = [], rings = [], K = 8, n = 110, k = 10, [hw, z0, zc, hd] = w.o, rc = .16, r = .10, arch = [];
    if (w.round > 1) for (let i = 0; i < 8; i++) arch.push([5, i, 0], [5, i, 1]);
    else if (w.round) { for (let i = 0; i <= 150; i++) arch.push([3, i / 150]); arch.push([4, -1], [4, 1]); }
    else { for (let i = 0; i <= n; i++) arch.push([0, Math.PI * i / n]);
      for (let i = 0; i <= k; i++) arch.push([1, Math.PI * (1 + i / k / 2)]);
      for (let i = 0; i <= k; i++) arch.push([2, Math.PI * (1.5 + i / k / 2)]); }
    const prof = []; for (let i = 0; i <= K; i++) { const a = Math.PI / 2 * i / K; prof.push([r * (1 - Math.sin(a)), -hd + r * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]); }
    for (let i = K; i >= 0; i--) prof.push([prof[i][0], -prof[i][1], prof[i][2], -prof[i][3]]);
    /* cut crystal: flat facets joined by a hair-thin rounded edge that catches the light */
    const E = .020, q7 = Math.SQRT1_2; if (w.round > 1) { const f = w.bev, e = E * q7;
      prof.length = 0; prof.push([f + E, -hd, 0, -1], [f - e, -hd + e, q7, -q7], [e, -hd + f - e, q7, -q7], [0, -hd + f + E, 1, 0]); for (let i = 3; i >= 0; i--) prof.push([prof[i][0], -prof[i][1], prof[i][2], -prof[i][3]]); }
    const eight = d => { const W = hw - d, t = zc + hw - d, b = z0 + d, k = (2 - Math.SQRT2) * d, A = w.cut[0] - k, B = w.cut[1] - k; return [[W, b + B], [W, t - A], [W - A, t], [A - W, t], [-W, t - A], [-W, b + B], [B - W, b], [W - B, b]]; };
    for (const [d, y, s, c] of prof) { rings.push(v.length / 6);
      for (const [q, t, u] of arch) {
        if (q === 5) { const L = eight(d), P = L[t], Q = L[(t + 1) % 8], l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), k = u ? 1 - E / l : E / l, a = t * Math.PI / 4;
          v.push(P[0] + (Q[0] - P[0]) * k, y, P[1] + (Q[1] - P[1]) * k, Math.cos(a) * s, c, Math.sin(a) * s); continue; }
        if (q > 2) { const R = hw - d, b = z0 + d, e = Math.asin((zc - b) / R), g = -e + (Math.PI + 2 * e) * t;
          q === 3 ? v.push(R * Math.cos(g), y, zc + R * Math.sin(g), Math.cos(g) * s, c, Math.sin(g) * s) : v.push(t * R * Math.cos(e), y, b, 0, c, -s); continue; }
        const C = Math.cos(t), Z = Math.sin(t), R = q ? Math.max(rc - d, .02) : hw - d;
        const x = q === 0 ? R * C : q === 1 ? -(hw - d) + R + R * C : hw - d - R + R * C, z = q === 0 ? zc + R * Z : z0 + d + R + R * Z;
        v.push(x, y, z, C * s, c, Z * s); } }
    const m = arch.length, at = i => v.slice(i * 6, i * 6 + 6);
    const tri = (a, b, c) => { const A = at(a), B = at(b), C = at(c), u = [0, 1, 2].map(i => B[i] - A[i]), w = [0, 1, 2].map(i => C[i] - A[i]);
      const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = x.reduce((q, e, i) => q + e * (A[i + 3] + B[i + 3] + C[i + 3]), 0);
      s > 0 ? ix.push(a, b, c) : ix.push(a, c, b); };
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = rings[r], b = rings[r + 1]; tri(a + i, b + i, b + j); tri(a + i, b + j, a + j); }
    for (const b of [rings[0], rings.at(-1)]) for (let i = 1; i < m - 1; i++) tri(b, b + i, b + i + 1);
    return { v: new Float32Array(v), ix: new Uint16Array(ix) };
  }
  const LIGHTS = [                                   // position, aim, size, watts: same rig as the Blender file
    [[-4.2, -2.6, 3.2], [0, 0, 2.3], .7, 5.5, 170], [[4.4, -.6, 3], [0, 0, 2.3], .5, 5, 110],
    [[0, -1.5, 8.5], [0, 0, 2], 3, 1.5, 150], [[-1.5, -9, 5.5], [0, 0, 1.2], 2.5, 2.5, 70],
    [[-6.4, -7.7, 2.6], [0, -.5, 1.5], 3, 4.5, 42]].map(([c, t, w, h, P]) => {
      const N = a => { const l = Math.hypot(...a); return a.map(q => q / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const d = N(t.map((q, i) => q - c[i])), u = N(X(d, [0, 0, 1])), v = X(u, d), L = P / (w * h * Math.PI);
      return { c, d, u: u.map(q => q * 2 / w), v: v.map(q => q * 2 / h), L }; });

  /* opt.lite: for weak phones. Fewer light bounces inside the glass, no lamp reflections on the inner wall,
     a smaller floor mirror redrawn every other frame, and no multisampling (the outline pass smooths edges anyway) */
  return function (cv, lut, opt = {}) {
    const lite = !!opt.lite;
    const gl = cv.getContext('webgl', { alpha: true, antialias: !lite, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return null;
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!hp || hp.precision < 23) return null;
    const prog = (a, b) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
      gl.bindAttribLocation(p, 0, a === VS ? 'p' : 'q'); if (a === VS) gl.bindAttribLocation(p, 1, 'n'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n') || 'link');
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k.replace('[0]', '')] = gl.getUniformLocation(p, k); } return { p, u }; };
    const glass = prog(VS, `#define BOUNCES ${lite ? 5 : 8}\n#define FULL ${lite ? 'false' : 'true'}\n` + FS), floor = prog(QVS, FLOOR), cap = prog(QVS, CAP), shell = prog(VS, SHELL);
    const buf = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
    const qb = buf(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (unit, src, pre, w, h, mips) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
      src ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [a, b] of [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + a], gl[b]);
      if (mips) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); } return t; };
    tex(4, lut, false);
    const MW = lite ? 120 : 220, MH = lite ? 304 : 560, mir = tex(3, null, false, MW, MH), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mir, 0);
    let pw = 4, ph = 4; const pic = tex(5, null, false, pw, ph), fp = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fp); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
    const size = (w, h) => { if (w === pw && h === ph) return; pw = w; ph = h; gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };
    gl.useProgram(glass.p); gl.uniform1i(glass.u.back, 0); gl.uniform1i(glass.u.soft, 6); gl.uniform1i(glass.u.lut, 4);
    for (const [u, k] of [['Lc', 'c'], ['Ld', 'd'], ['Lu', 'u'], ['Lv', 'v']]) gl.uniform3fv(glass.u[u], LIGHTS.flatMap(l => l[k]));
    gl.useProgram(shell.p); gl.uniform1i(shell.u.pic, 5); gl.uniform1i(shell.u.label, 1); gl.uniform1i(shell.u.lut, 4);
    gl.useProgram(floor.p); gl.uniform1i(floor.u.mir, 3); gl.uniform4f(floor.u.box, -.20, .60, .40, .385); gl.uniform1f(floor.u.z, .9);
    gl.useProgram(cap.p); gl.uniform1i(cap.u.cap, 2); 
    gl.clearColor(0, 0, 0, 0); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const quad = () => { gl.disable(gl.CULL_FACE); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.disableVertexAttribArray(1); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

    const ready = {}; let W = null, M = null, frame = 0, mirrored = null;
    /* hand over a world's pictures once, one per frame so nothing stutters; after that switching is instant */
    const breathe = () => new Promise(ok => document.hidden ? setTimeout(ok) : requestAnimationFrame(() => setTimeout(ok)));
    const add = async (name, img) => { const w = WORLDS[name], m = mesh(w), t = [];
      for (const [k, u, pre, mips] of [['back', 0], ['label', 1, false, true], ['cap', 2, true], ['soft', 6]]) { if (M) await breathe(); t.push(tex(u, img[k], !!pre, 0, 0, mips)); if (M) gl.bindTexture(gl.TEXTURE_2D, M.t[t.length - 1]); }
      ready[name] = { w, n: m.ix.length, vb: buf(gl.ARRAY_BUFFER, m.v), ib: buf(gl.ELEMENT_ARRAY_BUFFER, m.ix), t }; };
    const use = name => { if (!ready[name]) return false; M = ready[name]; if (W === name) return true; W = name; const w = M.w, u = glass.u;
      M.t.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + (i === 3 ? 6 : i)); gl.bindTexture(gl.TEXTURE_2D, t); });
      gl.useProgram(glass.p); gl.uniform4fv(u.O, w.o); gl.uniform4fv(u.I, w.i); gl.uniform1f(u.rnd, w.round); if (w.cut) { gl.uniform3f(u.KO, w.cut[0], w.cut[1], w.bev); gl.uniform3f(u.KI, w.cut[2], w.cut[3], 0); } gl.uniform1f(u.glowZ, w.glowZ);
      gl.uniform3fv(u.SIG, w.sigma); gl.uniform3fv(u.GLOW, w.glow); gl.uniform3fv(u.EDGE, w.edge); gl.uniform3fv(u.RIM, w.rim); gl.uniform3fv(u.GOLD, w.ink); gl.uniform3fv(u.WALL, w.wall);
      gl.uniform3fv(u.Le, LIGHTS.flatMap((l, i) => w.tint[i].map(q => q * l.L)));
      gl.useProgram(shell.p); gl.uniform3fv(shell.u.GOLD, w.ink); gl.uniform1f(shell.u.front, .005 - w.o[3]); gl.uniform4fv(shell.u.I, w.i); gl.uniform1f(shell.u.rnd, w.round); gl.uniform1f(shell.u.WALLT, w.round === 1 ? .16 : 0); gl.uniform3fv(shell.u.KI, w.cut ? [w.cut[2], w.cut[3], 0] : [0, 0, 0]); gl.uniform1f(shell.u.top, w.o[2] + w.o[0]); gl.uniform3fv(shell.u.BACK, w.halo); gl.uniform3fv(shell.u.KEY, w.key); gl.uniform3fv(shell.u.DUSK, w.dusk);
      gl.useProgram(floor.p); gl.uniform3fv(floor.u.tint, w.floor); gl.uniform1f(floor.u.foots, w.foot); gl.uniform3fv(floor.u.POOL, w.pool);
      const z = w.o[2] + w.o[0] - .07, d = (16 - w.capY) * .9964593 - (z - 3.1) * .0840763;      // the collar sits just behind the front glass
      gl.useProgram(cap.p); gl.uniform4fv(cap.u.box, w.cap); gl.uniform3fv(cap.u.g, w.steps); gl.uniform1f(cap.u.z, (d - 16) / 6); return true; };

    /* turn: radians from the front view. liquid: {x,y} slope in world axes, amp + two phases of ripple */
    const draw = (turn, L) => { if (!M) return;
      const a = REST + turn, c = Math.cos(a), s = Math.sin(a);
      gl.useProgram(glass.p); gl.uniform2f(glass.u.rot, c, s); gl.uniform3f(glass.u.liq, M.w.level, L.x * c + L.y * s, -L.x * s + L.y * c); gl.uniform3f(glass.u.wave, L.amp, L.p1, L.p2);
      gl.enable(gl.CULL_FACE); gl.bindBuffer(gl.ARRAY_BUFFER, M.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.ib); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.disable(gl.DEPTH_TEST);
      if (!lite || frame++ % 2 === 0 || mirrored !== M) { mirrored = M;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, MW, MH); gl.clear(gl.COLOR_BUFFER_BIT); gl.frontFace(gl.CW); gl.uniform1f(glass.u.flip, -1); gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0); }
      gl.bindTexture(gl.TEXTURE_2D, mir); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fp); gl.viewport(0, 0, pw, ph); gl.clear(gl.COLOR_BUFFER_BIT); gl.frontFace(gl.CCW); gl.uniform1f(glass.u.flip, 1); gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0);
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shell.p); gl.uniform2f(shell.u.rot, c, s); gl.uniform1f(shell.u.flip, 1); gl.uniform2f(shell.u.px, 1 / cv.width, 1 / cv.height); gl.uniform2f(shell.u.tx, 1 / pw, 1 / ph); gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.BLEND); gl.useProgram(cap.p); gl.uniform1f(cap.u.ph, (((turn % M.w.flute) + M.w.flute) % M.w.flute) / M.w.flute * M.w.steps[2]); quad();
      gl.useProgram(floor.p); gl.depthMask(false); quad(); gl.depthMask(true);
    };
    /* how long one frame really takes here, GPU included: draw n times and wait for the last pixel */
    const px = new Uint8Array(4), time = (n, turn, L, warm = true) => { if (warm) { draw(turn, L); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      const t = performance.now(); for (let i = 0; i < n; i++) { draw(turn, L); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; };
    return { add, use, draw, size, time, lite };
  };
})();

/* For phones that cannot afford the live glass: pictures of the same bottle from the same renderer, made in advance at
   32 angles (blender/turn.mjs). Each sheet holds the bottle sharp, the floor under it, and its reflection at half size.
   Between two angles the nearer one shows and they crossfade only around the halfway point, so a resting bottle is never
   a double image. Nothing is drawn while it stands still. */
window.Frames = (cv, META) => {
  const g = cv.getContext('2d'); if (!g) return null;
  const ready = {}; let M = null, W = null, shown = '';
  const add = async (name, img) => { ready[name] = { m: META[name], img }; };
  const use = name => { if (!ready[name]) return false; M = ready[name]; if (W !== name) { W = name; shown = '';
    if (cv.width !== M.m.cw || cv.height !== M.m.ch) { cv.width = M.m.cw; cv.height = M.m.ch; } } return true; };
  const put = (i, al) => { g.globalAlpha = al; for (const [x, y, w, h, tw, th, cols, off] of M.m.parts) g.drawImage(M.img, (i % cols) * tw, off + Math.floor(i / cols) * th, tw, th, x, y, w, h); };
  const draw = turn => { if (!M) return;
    const n = M.m.n, f = ((turn / (Math.PI * 2) * n) % n + n) % n, i = Math.floor(f) % n, u = f - Math.floor(f),
      k = u < .2 ? 0 : u > .8 ? 1 : (t => t * t * (3 - 2 * t))((u - .2) / .6), key = i + ':' + k.toFixed(2);
    if (key === shown) return; shown = key;
    g.clearRect(0, 0, cv.width, cv.height); if (k < 1) put(i, 1); if (k > 0) put((i + 1) % n, k); g.globalAlpha = 1; };
  return { add, use, draw, size() {}, frames: true };
};
