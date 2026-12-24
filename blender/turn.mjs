// node blender/turn.mjs <browser-profile-dir> <scratch-dir> hero/img 900 32 0.6   (with the hero served on localhost:4173)
// writes img/<world>/turn.webp and img/turn.json; paste turn.json into TURN in hero.js
// pre-render the turning bottle with the live renderer itself. Each angle: the bottle sharp, its reflection on the floor at half size;
// both cropped to what is drawn and packed in one sheet per world. Light added on the floor (no alpha) is turned into alpha.
import {open,W} from './lib.mjs'; import fs from 'node:fs';
const [prof,out,dest,HS,N,Q,worlds='amber,salt,rose']=process.argv.slice(2); const b=await open(prof,out,['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']);
await b.S('Page.navigate',{url:'http://localhost:4173/?q=still'});await W(2500); const all={};
for(const w of worlds.split(',')){
 const r=await b.J(`const HS=${HS},N=${N},SS=2,w='${w}',PARTS=[[0,.60,1],[.60,.665,1],[.665,1,.5]];
  const img=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src});
  const bm=async(s,pre)=>createImageBitmap(await (await fetch(s)).blob(),{premultiplyAlpha:pre?'premultiply':'none',colorSpaceConversion:'none'});
  const cw=Math.round(HS*.40),ch=Math.round(HS*.89),c=document.createElement('canvas'),W2=cw*SS,H2=ch*SS;c.width=W2;c.height=H2;
  const R=window.Bottle(c,await img('img/lut.webp'));const [back,label,soft,cap]=await Promise.all(['behind','label','soft','cap'].map(k=>bm('img/'+w+'/'+k+'.webp',k==='cap')));
  await R.add(w,{back,label,soft,cap});R.use(w);R.size(W2,H2);const gl=c.getContext('webgl'),px=new Uint8Array(W2*H2*4);
  const L={x:0,y:0,vx:0,vy:0,amp:.0011,p1:0,p2:0},F=[],big=document.createElement('canvas');big.width=W2;big.height=H2;const bg=big.getContext('2d');
  const Y=PARTS.map(p=>[Math.round(ch*p[0]),Math.round(ch*p[1])]),box=Y.map(([a,b])=>[cw,b,0,a]);
  for(let i=0;i<N;i++){R.draw(i*Math.PI*2/N,L);gl.readPixels(0,0,W2,H2,gl.RGBA,gl.UNSIGNED_BYTE,px);const im=bg.createImageData(W2,H2),d=im.data;
   for(let y=0;y<H2;y++){const s=(H2-1-y)*W2*4,t=y*W2*4;for(let x=0;x<W2*4;x+=4){const r=px[s+x],g=px[s+x+1],bb=px[s+x+2];let a=Math.max(px[s+x+3],r,g,bb);
     if(a){d[t+x]=r*255/a;d[t+x+1]=g*255/a;d[t+x+2]=bb*255/a;d[t+x+3]=a;}}}
   bg.putImageData(im,0,0);const f=document.createElement('canvas');f.width=cw;f.height=ch;const g=f.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(big,0,0,cw,ch);
   const q=g.getImageData(0,0,cw,ch).data;for(let y=0;y<ch;y++){const B=box[Y.findIndex(([a,b])=>y>=a&&y<b)];for(let x=0;x<cw;x++)if(q[(y*cw+x)*4+3]>3){if(x<B[0])B[0]=x;if(x>B[2])B[2]=x;if(y<B[1])B[1]=y;if(y>B[3])B[3]=y;}}F.push(f);}
  const P=box.map((B,k)=>{const x=Math.max(0,B[0]-1),w=Math.max(1,Math.min(cw,B[2]+2)-x),y=Y[k][0],h=Y[k][1]-y,sc=PARTS[k][2],tw=Math.round(w*sc),th=Math.round(h*sc);return {x,y,w,h,tw,th};});
  const cols=Math.ceil(Math.sqrt(N*(P[0].th+P[1].th+P[2].th)/P[0].tw)),SW=Math.max(...P.map(p=>p.tw))*cols;let off=0;
  for(const p of P){p.cols=Math.max(1,Math.floor(SW/p.tw));p.off=off;off+=Math.ceil(N/p.cols)*p.th;}
  const s=document.createElement('canvas');s.width=SW;s.height=off;const g=s.getContext('2d');g.imageSmoothingQuality='high';
  F.forEach((f,i)=>P.forEach(p=>g.drawImage(f,p.x,p.y,p.w,p.h,(i%p.cols)*p.tw,p.off+Math.floor(i/p.cols)*p.th,p.tw,p.th)));
  return {meta:{n:N,cw,ch,parts:P.map(p=>[p.x,p.y,p.w,p.h,p.tw,p.th,p.cols,p.off])},url:s.toDataURL('image/webp',${Q})};`);
 if(typeof r==='string'){console.log(r);break}
 fs.writeFileSync(`${dest}/turn.webp`.replace('turn',w+'/turn'),Buffer.from(r.url.split(',')[1],'base64'));all[w]=r.meta;console.log(w,JSON.stringify(r.meta),Math.round(r.url.length*.75/1024)+'KB');}
fs.writeFileSync(dest+'/turn.json',JSON.stringify(all));console.log(b.errs.slice(0,3));await Promise.race([b.close(),W(1500)]);process.exit()
