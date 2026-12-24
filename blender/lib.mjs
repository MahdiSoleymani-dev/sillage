import {spawn} from 'node:child_process'; import fs from 'node:fs';
export const W=ms=>new Promise(r=>setTimeout(r,ms));
export async function open(prof,out,args=[]){
const b=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=9333','--user-data-dir='+prof,'--no-first-run',...args,'about:blank']);
let t;for(let i=0;i<60&&!t;i++){await W(250);try{t=(await(await fetch('http://127.0.0.1:9333/json')).json()).find(x=>x.type==='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const P={},errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)P[m.id](m);else if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description);else if(m.method==='Network.loadingFailed')errs.push(m.params.errorText);else if(m.method==='Runtime.consoleAPICalled')errs.push(m.params.args.map(a=>a.value).join(' '))};
const S=(method,params={})=>new Promise(r=>{P[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const J=async x=>{const r=(await S('Runtime.evaluate',{expression:`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),B=()=>document.body.dataset.world,$=i=>document.getElementById(i);${x}})()`,awaitPromise:true,returnByValue:true})).result;return r.exceptionDetails?.exception?.description||r.result.value};
const shot=async(n,clip)=>fs.writeFileSync(out+'/'+n+'.png',Buffer.from((await S('Page.captureScreenshot',clip?{clip}:{})).result.data,'base64'));
const size=(w,h,d=2)=>S('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:d,mobile:w<700});
await S('Runtime.enable');await S('Page.enable');await S('Network.enable');
return {S,J,shot,size,errs,close:async()=>{await S('Browser.close').catch?.(()=>{});b.kill();}}}
