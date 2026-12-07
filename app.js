(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false,progress=1;
const canvas=$("canvas"),ctx=canvas.getContext("2d"),stageNames=["PIECES EXTRACTED","SIX PLANAR FACES","CUBE FRAME","INTERNAL SHEETS","GEOMETRY DECODED"];
const colors=["#507b9d","#679a87","#b99b68","#9480ac","#6b99a0","#a77979"];
function showTab(name){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===name));for(const n of ["encode","decode","challenge"])$(n).hidden=n!==name}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
function stats(){let n=C.utf8($("payload").value).length,c=$("classic").checked,l=c?11:Math.ceil((n+9)*2/25),max=c?13:1591;$("bytes").textContent=n+" B";$("layers").textContent=l;$("pages").textContent=24+l;$("count").textContent=n+" / "+max+" UTF-8バイト";$("generate").disabled=n===0||n>max}
$("payload").addEventListener("input",stats);$("classic").addEventListener("change",stats);stats();
function save(bytes,name,type="application/pdf"){let u=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function fail(id,e){$(id).textContent=e instanceof Error?e.message:String(e)}
function stop(){if(timer!==null)cancelAnimationFrame(timer);timer=null}
function reset(){stop();progress=1;solution=null;pieces=null;decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;draw()}
function load(bytes,auto=true){reset();pieces=C.parsePDF(bytes);solution=C.solve(pieces);decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;setStage(0);if(auto)play()}
function setStage(n,p=1){stage=n;progress=p;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["文字位置から抽出した平面ピース（最大40枚を表示）。","実際の凹凸照合により4枚ずつ6面を組み立てました。","面の幾何学マーカーで外枠を配置。挿入口を開いた状態です。","切り欠きの形状から内部ピースの向きと順序を確定。ドラッグで視点を回転。","空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" PLANAR PIECES EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS","[ OK ] FRAME ORIENTATION RESOLVED","[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS","[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
$("logs").textContent=logs.slice(0,n+1).join("\n");$("result").hidden=n!==4||p<1;if(n===4&&p===1)renderResult();draw()}
function play(){
 if(!solution)return;stop();
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(4);return}
 const durations=[650,1850,1550,2250,1100],total=durations.reduce((a,b)=>a+b,0);
 let start=null,last=-1;
 function frame(now){if(start===null)start=now;let elapsed=Math.min(now-start,total),n=0;while(n<4&&elapsed>=durations[n])elapsed-=durations[n++];
 let p=Math.min(1,elapsed/durations[n]);if(n!==last){setStage(n,p);last=n}else{progress=p;draw()}
 if(now-start>=total){timer=null;setStage(4);return}timer=requestAnimationFrame(frame)}
 timer=requestAnimationFrame(frame)
}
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
function grid(m,x,y,size,fill){let cell=size/m.length;ctx.fillStyle=fill;for(let j=0;j<m.length;j++)for(let i=0;i<m.length;i++)if(m[j][i])ctx.fillRect(x+i*cell,y+j*cell,Math.max(.6,cell-.25),Math.max(.6,cell-.25))}
function draw(){if(!width||!height)return;ctx.clearRect(0,0,width,height);ctx.strokeStyle="#1b3039";ctx.lineWidth=.6;for(let x=0;x<width;x+=25){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}for(let y=0;y<height;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
if(!solution){ctx.fillStyle="#6f929d";ctx.font="13px monospace";ctx.textAlign="center";ctx.fillText("NO GEOMETRY LOADED",width/2,height/2);return}
const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const outerPieces=pieces.filter(m=>m.length===18);
const ordered=[...outerPieces,...pieces.filter(m=>m.length===30)];
function scattered(i){let n=Math.min(ordered.length,36),cols=width<450?6:8,rows=Math.ceil(n/cols),size=Math.min((width-20)/cols,(height-46)/rows)-8;return{x:(width-cols*(size+8))/2+i%cols*(size+8)+size/2,y:32+Math.floor(i/cols)*(size+8)+size/2,s:size}}
function facePos(i){let cols=width<450?2:3,rows=Math.ceil(6/cols),s=Math.min((width-30)/cols,(height-48)/rows)-20;return{x:(width-cols*(s+20))/2+i%cols*(s+20),y:32+Math.floor(i/cols)*(s+20),s}}
function label(t,x,y){ctx.font="10px monospace";ctx.fillStyle="#91aeb8";ctx.textAlign="center";ctx.fillText(t,x,y)}
function rotationOf(original,target){let variants=C.rots(original);return variants.findIndex(m=>m.every((r,y)=>r.every((v,x)=>v===target[y][x])))}
function rotateGrid(m,x,y,s,angle,color){ctx.save();ctx.translate(x,y);ctx.rotate(angle);grid(m,-s/2,-s/2,s,color);ctx.restore()}
if(stage===0){let n=Math.min(ordered.length,36),p=ease(progress);for(let i=0;i<n;i++){let a=scattered(i),t=ease(progress*1.8-i/n*.8);ctx.globalAlpha=t;grid(ordered[i],a.x-a.s/2,a.y-a.s/2,a.s,ordered[i].length===18?"#7096b4":"#72c0ab")}ctx.globalAlpha=1;label(ordered.length+" PIECES  /  "+Math.min(n,ordered.length)+" SHOWN",width/2,height-12);return}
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
function path2(poly){ctx.beginPath();poly.forEach((v,i)=>{if(i)ctx.lineTo(v[0],v[1]);else ctx.moveTo(v[0],v[1])});ctx.closePath()}
const maps=[(u,v)=>[u,v,1],(u,v)=>[-u,v,-1],(u,v)=>[-1,v,u],(u,v)=>[1,v,-u],(u,v)=>[u,-1,v],(u,v)=>[u,1,-v]];
let items=[];
for(let i=0;i<6;i++){
 if(i===4&&stage===3)continue;
 let map=maps[i],pos=facePos(i),p=stage===2?ease(progress*1.5-i*.08):1;
 if(i===4&&stage===2&&p>.7)p=.7;
 const xy=(u,v)=>{let end=project(map(u,v));if(stage===2&&i===4){let a=project([u,-1.9,v]);return [mix(pos.x+(u+1)*pos.s/2,a[0],p),mix(pos.y+(v+1)*pos.s/2,a[1],p),a[2]]}
 if(stage===4&&i===4){end=project([u,mix(-2,-1,ease(progress*1.8)),v]);return end}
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
 const q=[it.xy(-1,-1),it.xy(1,-1),it.xy(1,1),it.xy(-1,1)];
 path2(q);ctx.fillStyle=it.kind==="face"?it.color+(stage===2?"35":"13"):"#3e96870b";ctx.fill();
 ctx.strokeStyle=it.kind==="face"?it.color+"cc":"#4da99b55";ctx.lineWidth=it.kind==="face"?1.5:.6;ctx.stroke();
 if(it.kind==="face"){
  // Show the actual seam geometry, not just a straight decorative cross.
  const f=solution.faces[it.i],step=2/32;
  for(let j=0;j<4;j++){
   const t=f.tiles[j],ox=(j%2)*16-1,oy=Math.floor(j/2)*16-1;
   ctx.strokeStyle=it.color+"bb";ctx.lineWidth=.65;ctx.beginPath();
   for(let y=0;y<18;y++)for(let x=0;x<18;x++)if(t.mat[y][x]){
    const a=(ox+x)*step-1,b=(oy+y)*step-1;
    for(const [dx,dy,x1,y1,x2,y2] of [[0,-1,0,0,1,0],[1,0,1,0,1,1],[0,1,1,1,0,1],[-1,0,0,1,0,0]]){
     if(t.mat[y+dy]?.[x+dx])continue;
     let u=it.xy(a+x1*step,b+y1*step),v=it.xy(a+x2*step,b+y2*step);
     ctx.moveTo(u[0],u[1]);ctx.lineTo(v[0],v[1])
    }
   }ctx.stroke()
  }
 }else{
  let glow=stage===4?ease((progress-.24)*1.5):0;
  for(const [x,y] of it.s.holes){
   let p=it.xy((x+.5)/15-1,(y+.5)/15-1);
   ctx.beginPath();ctx.fillStyle=glow>0?"rgba(116,255,216,"+(.15+glow*.7)+")":"#4d8b82";ctx.arc(p[0],p[1],1.25+glow*.65,0,Math.PI*2);ctx.fill();
   if(glow>.15){ctx.beginPath();ctx.fillStyle="rgba(90,247,205,"+(glow*.14)+")";ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fill()}
  }
 }
}
if(stage>=3){ctx.font="11px monospace";ctx.fillStyle="#90b2bd";ctx.textAlign="right";let count=stage===3?items.filter(a=>a.kind==="sheet"&&a.p>.99).length:solution.sheets.length;ctx.fillText(count+" / "+solution.sheets.length+" SHEETS  ·  "+solution.holes+" VOIDS",width-12,height-12)}
}
let drag=null;canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw+=(e.clientX-drag.x)*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-drag.y)*.008));drag={x:e.clientX,y:e.clientY};draw()});for(const e of ["pointerup","pointercancel"])canvas.addEventListener(e,()=>drag=null);$("resetView").addEventListener("click",()=>{yaw=-.65;pitch=.45;draw()});resize();
})();