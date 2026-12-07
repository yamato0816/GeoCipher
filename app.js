(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false,progress=1,previews=new Map(),contourCache=new WeakMap();
const canvas=$("canvas"),ctx=canvas.getContext("2d"),stageNames=["DOCUMENT / CONTOUR TRACE","SIX PLANAR FACES","CUBE FRAME","INTERNAL SHEETS","GEOMETRY DECODED"];
const colors=["#507b9d","#679a87","#b99b68","#9480ac","#6b99a0","#a77979"];
function showTab(name){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===name));for(const n of ["encode","decode","challenge"])$(n).hidden=n!==name}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
function stats(){let n=C.utf8($("payload").value).length,c=$("classic").checked,l=c?11:Math.ceil((n+9)*2/25),max=c?13:1591;$("bytes").textContent=n+" B";$("layers").textContent=l;$("pages").textContent=24+l;$("count").textContent=n+" / "+max+" UTF-8バイト";$("generate").disabled=n===0||n>max}
$("payload").addEventListener("input",stats);$("classic").addEventListener("change",stats);stats();
function save(bytes,name,type="application/pdf"){let u=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function fail(id,e){$(id).textContent=e instanceof Error?e.message:String(e)}
function stop(){if(timer!==null)cancelAnimationFrame(timer);timer=null}
function reset(){stop();progress=1;solution=null;pieces=null;previews.clear();contourCache=new WeakMap();decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;$("traceReplay").disabled=true;draw()}
function load(bytes,auto=true){reset();const doc=C.parseDocument(bytes);pieces=doc.pieces;previews=new Map(pieces.map((m,i)=>[m,doc.previews[i]]));solution=C.solve(pieces);decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;$("traceReplay").disabled=false;setStage(0);if(auto)play()}
function setStage(n,p=1){stage=n;progress=p;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["PDF本文の外周と空白の輪郭を光る線でなぞり、塗りつぶさずに抽出します。外枠24枚と内部の一部を表示。","凹凸の一致するピースが回転・移動して6面を作ります。","6面が立体に移動します。上面は挿入口として開いたままです。","切り欠きの順序に従って内部ピースを上から差し込みます。","空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" TEXT REGION CONTOURS EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS","[ OK ] FRAME ORIENTATION RESOLVED","[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS","[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
$("logs").textContent=logs.slice(0,n+1).join("\n");$("result").hidden=n!==4||p<1;if(n===4&&p===1)renderResult();draw()}
function play(){
 if(!solution)return;stop();
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(4);return}
 const durations=[4400,1850,1550,2250,1100],total=durations.reduce((a,b)=>a+b,0);
 let start=null,last=-1;
 function frame(now){if(start===null)start=now;let elapsed=Math.min(now-start,total),n=0;while(n<4&&elapsed>=durations[n])elapsed-=durations[n++];
 let p=Math.min(1,elapsed/durations[n]);if(n!==last){setStage(n,p);last=n}else{progress=p;draw()}
 if(now-start>=total){timer=null;setStage(4);return}timer=requestAnimationFrame(frame)}
 timer=requestAnimationFrame(frame)
}
function replayTrace(){
 if(!solution)return;stop();
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(0);return}
 let start=null;setStage(0,0);
 function frame(now){if(start===null)start=now;progress=Math.min(1,(now-start)/4400);draw();if(progress<1)timer=requestAnimationFrame(frame);else{timer=null;setStage(0)}}
 timer=requestAnimationFrame(frame)
}
$("traceReplay").addEventListener("click",replayTrace);
$("play").addEventListener("click",play);document.querySelectorAll("[data-stage]").forEach(b=>b.addEventListener("click",()=>{stop();if(solution)setStage(+b.dataset.stage)}));
$("generate").addEventListener("click",()=>{try{$("encodeError").textContent="";let g=C.generate($("payload").value,$("type").value,$("classic").checked);let b=C.pdf(g.pieces,$("cover").value,$("docTitle").value);load(b,false);generated=b;$("download").disabled=false;$("lastBtn").disabled=false;$("encodeError").textContent="";play()}catch(e){fail("encodeError",e)}});
$("download").addEventListener("click",()=>generated&&save(generated,"geocipher-research.pdf"));
async function selectFile(file){if(!file)return;try{if(file.size>15e6)throw Error("PDFは15 MB以下にしてください");selected=new Uint8Array(await file.arrayBuffer());$("filename").textContent=file.name+" / "+Math.ceil(file.size/1024)+" KB";$("decodeBtn").disabled=false;$("decodeError").textContent=""}catch(e){selected=null;$("decodeBtn").disabled=true;fail("decodeError",e)}}
$("file").addEventListener("change",e=>selectFile(e.target.files[0]));for(const e of ["dragenter","dragover"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.add("drag")});for(const e of ["dragleave","drop"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.remove("drag")});$("drop").addEventListener("drop",e=>selectFile(e.dataTransfer.files[0]));
$("decodeBtn").addEventListener("click",()=>{try{$("decodeError").textContent="";if(selected)load(selected)}catch(e){fail("decodeError",e)}});
$("lastBtn").addEventListener("click",()=>{try{if(generated)load(generated)}catch(e){fail("decodeError",e)}});
function demoPDF(){if(!demo){const g=C.generate("HELLO VIVANT","text",true);demo=C.pdf(g.pieces,"","THEORETICAL NOTES ON ENERGY SYSTEMS")}return demo}
$("demoDownload").addEventListener("click",()=>{try{save(demoPDF(),"research-notes-01.pdf")}catch(e){fail("demoError",e)}});$("demoRun").addEventListener("click",()=>{try{load(demoPDF())}catch(e){fail("demoError",e)}});
function renderResult(){let d=solution;$("resultMeta").textContent=d.type.toUpperCase()+" / "+d.bytes+" B / CRC32 "+d.crc;$("resultText").textContent=d.text;$("output").hidden=true;$("urlLink").hidden=true;$("urlLink").removeAttribute("href");if(d.type==="url"){try{let u=new URL(d.text);if(["https:","http:"].includes(u.protocol)){$("urlLink").href=u.href;$("urlLink").hidden=false}}catch{}}$("runCode").hidden=d.type!=="program"}
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(solution.text);$("copy").textContent="コピー済み";setTimeout(()=>$("copy").textContent="コピー",1000)}catch{ $("copy").textContent="コピー不可（文字を選択）"}});
$("saveData").addEventListener("click",()=>save(C.utf8(solution.text),solution.type==="program"?"recovered-code.txt":"recovered-data.txt","text/plain;charset=utf-8"));
$("runCode").addEventListener("click",()=>{let output=[];try{for(let line of solution.text.split(/\r?\n/)){if(!line.trim())continue;if(line.startsWith("PRINT "))output.push(line.slice(6));else{let m=line.match(/^ADD (-?\d{1,9}) (-?\d{1,9})$/);if(!m)throw Error("対応する命令は PRINT 文字列 と ADD 整数 整数 のみです。任意のJavaScriptは実行しません。");output.push(String(+m[1]+ +m[2]))}}$("output").textContent=output.join("\n")||"(出力なし)"}catch(e){$("output").textContent=e.message}$("output").hidden=false});
let width=0,height=0;
function resize(){let r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);ctx.setTransform(d,0,0,d,0,0);draw()}
new ResizeObserver(resize).observe(canvas);
function getContours(m){if(!contourCache.has(m))contourCache.set(m,C.contours(m));return contourCache.get(m)}
// Trace the actual union boundary, not individual character/cell rectangles.
function strokeContours(m,project,color,amount=1,weight=1.2,tip=false){
 const loops=getContours(m),total=loops.reduce((n,l)=>n+l.length-1,0);
 let remaining=total*Math.max(0,Math.min(1,amount)),head=null;
 if(!remaining)return;
 ctx.save();ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.lineJoin="round";ctx.lineCap="round";ctx.beginPath();
 for(const loop of loops){
  if(remaining<=0)break;
  let a=project(...loop[0]);ctx.moveTo(a[0],a[1]);
  for(let i=1;i<loop.length&&remaining>0;i++){
   let b=project(...loop[i]),t=Math.min(1,remaining);
   head=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];ctx.lineTo(head[0],head[1]);remaining-=t;a=b;
  }
 }
 ctx.stroke();
 if(tip&&head&&amount<1){ctx.shadowColor="#52f7d0";ctx.shadowBlur=10;ctx.fillStyle="#c8fff0";ctx.beginPath();ctx.arc(head[0],head[1],2.3,0,Math.PI*2);ctx.fill()}
 ctx.restore();
}
function outline(m,x,y,w,h,color,amount=1,weight=1.2,tip=false){strokeContours(m,(u,v)=>[x+u*w/m.length,y+v*h/m.length],color,amount,weight,tip)}
// Render text read from the actual PDF stream, using its original coordinates.
function documentText(preview,x,y,sx,sy,alpha=1,bodyOnly=false){
 if(!preview||alpha<=0)return;
 ctx.save();ctx.globalAlpha*=alpha;ctx.translate(x,y);ctx.scale(sx,sy);
 if(!bodyOnly){ctx.fillStyle="#f9f8f4";ctx.fillRect(0,0,595,842);ctx.strokeStyle="#8e9ca3";ctx.lineWidth=.8;ctx.strokeRect(0,0,595,842)}
 ctx.fillStyle=bodyOnly?"#a8bfc6":"#202b32";ctx.textAlign="left";ctx.textBaseline="alphabetic";
 for(const t of preview.runs){
  if(bodyOnly&&(t.font!=="F1"||t.x<preview.box.x-.1||t.x>preview.box.x+preview.box.w||842-t.y<preview.box.y||842-t.y>preview.box.y+preview.box.h))continue;
  const face=t.font==="F1"?"'Courier New', monospace":t.font==="F3"?"Arial, sans-serif":"Georgia, serif";
  ctx.font=(t.font==="F2"?"bold ":"")+t.size+"px "+face;
  if(t.font==="F1"){
   // Courier's PDF advance is exactly 0.6 em.
   ctx.fillText(t.text,t.x,842-t.y,t.text.length*t.size*.6)
  }else ctx.fillText(t.text,t.x,842-t.y);
 }
 ctx.restore()
}
function draw(){if(!width||!height)return;ctx.clearRect(0,0,width,height);ctx.strokeStyle="#1b3039";ctx.lineWidth=.6;for(let x=0;x<width;x+=25){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}for(let y=0;y<height;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
if(!solution){ctx.fillStyle="#6f929d";ctx.font="13px monospace";ctx.textAlign="center";ctx.fillText("NO GEOMETRY LOADED",width/2,height/2);return}
const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const outerPieces=pieces.filter(m=>m.length===18);
const ordered=[...outerPieces,...pieces.filter(m=>m.length===30)];
function scattered(i){let n=Math.min(ordered.length,36),cols=width<450?6:8,rows=Math.ceil(n/cols),size=Math.min((width-20)/cols,(height-46)/rows)-8;return{x:(width-cols*(size+8))/2+i%cols*(size+8)+size/2,y:32+Math.floor(i/cols)*(size+8)+size/2,s:size}}
function facePos(i){let cols=width<450?2:3,rows=Math.ceil(6/cols),s=Math.min((width-30)/cols,(height-48)/rows)-20;return{x:(width-cols*(s+20))/2+i%cols*(s+20),y:32+Math.floor(i/cols)*(s+20),s}}
function label(t,x,y){ctx.font="10px monospace";ctx.fillStyle="#91aeb8";ctx.textAlign="center";ctx.fillText(t,x,y)}
function rotationOf(original,target){let variants=C.rots(original);return variants.findIndex(m=>m.every((r,y)=>r.every((v,x)=>v===target[y][x])))}
function rotateGrid(m,x,y,s,angle,color){ctx.save();ctx.translate(x,y);ctx.rotate(angle);outline(m,-s/2,-s/2,s,s,color,1,1.3);ctx.restore()}
if(stage===0){
 const n=Math.min(ordered.length,36),p=progress;
 // Start with a magnified real PDF text region. Its outline is drawn in
 // contour order (including holes), with no solid shape fill.
 const focus=ordered[0],preview=previews.get(focus);
 let focusAlpha=1-ease((p-.58)/.18);
 if(focusAlpha>0&&preview){
  const box=preview.box,scale=Math.min((width-78)/box.w,(height-112)/box.h),w=box.w*scale,h=box.h*scale,x=(width-w)/2,y=48+(height-100-h)/2;
  ctx.save();ctx.globalAlpha=focusAlpha;
  ctx.fillStyle="#f9f8f4";ctx.fillRect(x-12,y-20,w+24,h+36);
  ctx.strokeStyle="#899ba0";ctx.lineWidth=.8;ctx.strokeRect(x-12,y-20,w+24,h+36);
  // Crop to the carrier rectangle; headers and other pages are not traced.
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  // Actual text on a white page, fading after tracing is finished.
  let textAlpha=1-.75*ease((p-.51)/.14);
  ctx.save();ctx.globalAlpha*=textAlpha;ctx.translate(x-box.x*scale,y-box.y*scale);ctx.scale(scale,scale);
  ctx.fillStyle="#23303a";ctx.font="10px monospace";ctx.textBaseline="alphabetic";ctx.textAlign="left";
  for(const t of preview.runs)if(t.font==="F1"&&Math.abs(t.x-box.x)<.1&&842-t.y>=box.y&&842-t.y<=box.y+box.h){
    ctx.font=t.size+"px 'Courier New', monospace";
    for(let j=0;j<t.text.length;j++)if(t.text[j]!==" ")ctx.fillText(t.text[j],t.x+j*t.size*.6,842-t.y)
  }ctx.restore();ctx.restore();
  ctx.fillStyle="#465962";ctx.font="10px monospace";ctx.textAlign="left";ctx.fillText("PAGE "+String(preview.page).padStart(3,"0")+" / TEXT REGION",x,y-6);
  let trace=ease((p-.08)/.43);
  outline(focus,x,y,w,h,"#087d72",trace,1.8,true);
  if(trace>0){ctx.save();ctx.shadowColor="#22e9c3";ctx.shadowBlur=5;outline(focus,x,y,w,h,"#4fffd6",trace,.85,true);ctx.restore()}
  ctx.restore();
 }
 const mosaicAlpha=ease((p-.54)/.19),separate=ease((p-.81)/.19);
 if(mosaicAlpha>0){
  for(let i=0;i<n;i++){
   let m=ordered[i],a=scattered(i),v=previews.get(m),box=v?.box;
   let trace=ease((p-.60)*4.4-(i/Math.max(1,n-1))*.48);
   let lift=4*(1-separate),x=a.x-a.s/2,y=a.y-a.s/2+lift;
   ctx.save();ctx.globalAlpha=mosaicAlpha;
   if(box&&separate<1){
    let sx=a.s/box.w,sy=a.s/box.h;
    documentText(v,x-box.x*sx,y-box.y*sy,sx,sy,(1-separate)*.8,true);
   }
   outline(m,x,y,a.s,a.s,m.length===18?"#a5c8dc":"#8ce9d4",trace,1.05,trace>0&&trace<1);
   ctx.restore()
  }
 }
 let status=p<.08?"PDF TEXT REGION":p<.55?"TRACING OUTER AND INNER CONTOURS":p<.81?"EXTRACTING ALL VISIBLE PIECES":"OUTLINE ONLY / "+ordered.length+" PIECES ("+n+" SHOWN)";
 label(status,width/2,height-12);return
}
if(stage===1){
 for(let i=0;i<6;i++){let f=facePos(i),face=solution.faces[i];
  ctx.strokeStyle="#38515d";ctx.setLineDash([3,4]);ctx.strokeRect(f.x,f.y,f.s,f.s);ctx.setLineDash([]);
  face.tiles.forEach((t,q)=>{
   let start=scattered(t.id),endX=f.x+(q%2+.5)*f.s/2,endY=f.y+(Math.floor(q/2)+.5)*f.s/2;
   let p=ease(progress*1.6-i*.075-q*.045),angle=rotationOf(outerPieces[t.id],t.mat)*Math.PI/2;if(angle>Math.PI)angle-=2*Math.PI;
   rotateGrid(outerPieces[t.id],mix(start.x,endX,p),mix(start.y,endY,p),mix(start.s,f.s*18/32,p),angle*p,colors[i]);
  });
  if(progress>.9){ctx.globalAlpha=ease((progress-.9)*10);label("FACE "+String(i+1).padStart(2,"0"),f.x+f.s/2,f.y+f.s+13);ctx.globalAlpha=1}
 }
 return
}
const scale=Math.min(width,height)*.245;
function project(v){let[x,y,z]=v,ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),X=x*ca+z*sa,Z=-x*sa+z*ca,Y=y*cb-Z*sb,D=y*sb+Z*cb;return[width/2+X*scale,height/2+Y*scale,D]}
const maps=[(u,v)=>[u,v,1],(u,v)=>[-u,v,-1],(u,v)=>[-1,v,u],(u,v)=>[1,v,-u],(u,v)=>[u,-1,v],(u,v)=>[u,1,-v]];
let items=[];
for(let i=0;i<6;i++){
 
 let map=maps[i],pos=facePos(i),p=stage===2?ease(progress*1.5-i*.08):1;
 
 const xy=(u,v)=>{let end=project(map(u,v));if(stage===2&&i===4){let a=project([u,-1.9,v]);return [mix(pos.x+(u+1)*pos.s/2,a[0],p),mix(pos.y+(v+1)*pos.s/2,a[1],p),a[2]]}
 if(stage===3&&i===4)return project([u,-1.9,v]);
 if(stage===4&&i===4){end=project([u,mix(-1.9,-1,ease(progress*1.8)),v]);return end}
 return [mix(pos.x+(u+1)*pos.s/2,end[0],p),mix(pos.y+(v+1)*pos.s/2,end[1],p),end[2]]};
 items.push({kind:"face",xy,d:project(map(0,0))[2],color:colors[i],i,mat:solution.faces[i].mat});
}
if(stage>=3){
 const sheets=solution.sheets;
 for(let k=0;k<sheets.length;k++){
  let x=-.91+1.82*(k+.5)/sheets.length;
  let p=stage===3?ease(progress*1.7-(k/Math.max(1,sheets.length-1))*.7):1;
  if(stage===3&&p<=0)continue;
  let map=(u,v)=>[x,v-(1-p)*2.4,u],xy=(u,v)=>project(map(u,v));
  items.push({kind:"sheet",xy,d:project(map(0,0))[2],s:sheets[k],p})
 }
}
items.sort((a,b)=>a.d-b.d);
for(const it of items){
 
 if(it.kind==="face"){
  const f=solution.faces[it.i],step=2/32;
  for(let j=0;j<4;j++){
   const t=f.tiles[j],ox=(j%2)*16-1,oy=Math.floor(j/2)*16-1;
   strokeContours(t.mat,(x,y)=>it.xy((ox+x)*step-1,(oy+y)*step-1),it.color+"d9",1,.9)
  }
 }else{
  strokeContours(it.s.mat,(x,y)=>it.xy(x/15-1,y/15-1),"#68bcae99",1,.6);
  let glow=stage===4?ease((progress-.24)*1.5):0;
  for(const [x,y] of it.s.holes){
   let p=it.xy((x+.5)/15-1,(y+.5)/15-1);
   if(glow<=0)continue;ctx.beginPath();ctx.fillStyle="rgba(116,255,216,"+(.15+glow*.7)+")";ctx.arc(p[0],p[1],1.25+glow*.65,0,Math.PI*2);ctx.fill();
   if(glow>.15){ctx.beginPath();ctx.fillStyle="rgba(90,247,205,"+(glow*.14)+")";ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fill()}
  }
 }
}
if(stage>=3){ctx.font="11px monospace";ctx.fillStyle="#90b2bd";ctx.textAlign="right";let count=stage===3?items.filter(a=>a.kind==="sheet"&&a.p>.99).length:solution.sheets.length;ctx.fillText(count+" / "+solution.sheets.length+" SHEETS  ·  "+solution.holes+" VOIDS",width-12,height-12)}
}
let drag=null;canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw+=(e.clientX-drag.x)*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-drag.y)*.008));drag={x:e.clientX,y:e.clientY};draw()});for(const e of ["pointerup","pointercancel"])canvas.addEventListener(e,()=>drag=null);$("resetView").addEventListener("click",()=>{yaw=-.65;pitch=.45;draw()});resize();
})();