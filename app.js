(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false;
const canvas=$("canvas"),ctx=canvas.getContext("2d"),stageNames=["PIECES EXTRACTED","SIX PLANAR FACES","CUBE FRAME","INTERNAL SHEETS","GEOMETRY DECODED"];
const colors=["#507b9d","#679a87","#b99b68","#9480ac","#6b99a0","#a77979"];
function showTab(name){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===name));for(const n of ["encode","decode","challenge"])$(n).hidden=n!==name}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
function stats(){let n=C.utf8($("payload").value).length,c=$("classic").checked,l=c?11:Math.ceil((n+9)*2/25),max=c?13:1591;$("bytes").textContent=n+" B";$("layers").textContent=l;$("pages").textContent=Math.ceil((24+l)/4);$("count").textContent=n+" / "+max+" UTF-8バイト";$("generate").disabled=n===0||n>max}
$("payload").addEventListener("input",stats);$("classic").addEventListener("change",stats);stats();
function save(bytes,name,type="application/pdf"){let u=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function fail(id,e){$(id).textContent=e instanceof Error?e.message:String(e)}
function reset(){clearInterval(timer);timer=null;solution=null;pieces=null;decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;draw()}
function load(bytes,auto=true){reset();pieces=C.parsePDF(bytes);solution=C.solve(pieces);decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;setStage(0);if(auto)play()}
function setStage(n){stage=n;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["文字位置から抽出した平面ピース（最大40枚を表示）。","実際の凹凸照合により4枚ずつ6面を組み立てました。","面の幾何学マーカーで外枠を配置。挿入口を開いた状態です。","切り欠きの形状から内部ピースの向きと順序を確定。ドラッグで視点を回転。","空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" PLANAR PIECES EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS","[ OK ] FRAME ORIENTATION RESOLVED","[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS","[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
$("logs").textContent=logs.slice(0,n+1).join("\n");$("result").hidden=n!==4;if(n===4)renderResult();draw()}
function play(){if(!solution)return;clearInterval(timer);setStage(0);timer=setInterval(()=>{if(stage>=4){clearInterval(timer);timer=null;return}setStage(stage+1)},850)}
$("play").addEventListener("click",play);document.querySelectorAll("[data-stage]").forEach(b=>b.addEventListener("click",()=>{clearInterval(timer);timer=null;if(solution)setStage(+b.dataset.stage)}));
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
if(stage===0){let n=Math.min(pieces.length,40),cols=Math.min(8,Math.max(4,Math.ceil(Math.sqrt(n*width/height)))),rows=Math.ceil(n/cols),s=Math.min((width-24)/cols,(height-42)/rows)-8;for(let i=0;i<n;i++)grid(pieces[i],(width-cols*(s+8))/2+(i%cols)*(s+8),32+Math.floor(i/cols)*(s+8),s,pieces[i].length===18?"#7096b4":"#72c0ab");return}
if(stage===1){let cols=width<450?2:3,rows=Math.ceil(6/cols),s=Math.min((width-30)/cols,(height-44)/rows)-16;for(let i=0;i<6;i++){let x=(width-cols*(s+16))/2+(i%cols)*(s+16),y=30+Math.floor(i/cols)*(s+16);grid(solution.faces[i].mat,x,y,s,colors[i]);ctx.strokeStyle="#9bbac3";ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x+s/2,y);ctx.lineTo(x+s/2,y+s);ctx.moveTo(x,y+s/2);ctx.lineTo(x+s,y+s/2);ctx.stroke();ctx.setLineDash([])}return}
const scale=Math.min(width,height)*.27;
function project(v){let[x,y,z]=v,ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),X=x*ca+z*sa,Z=-x*sa+z*ca,Y=y*cb-Z*sb,D=y*sb+Z*cb;return[width/2+X*scale,height/2+Y*scale,D]}
function path(poly){ctx.beginPath();poly.forEach((v,i)=>{let p=project(v);if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1])});ctx.closePath()}
let items=[];
const maps=[(u,v)=>[u,v,1],(u,v)=>[-u,v,-1],(u,v)=>[-1,v,u],(u,v)=>[1,v,-u],(u,v)=>[u,-1,v],(u,v)=>[u,1,-v]];
for(let i=0;i<6;i++){if(stage<4&&i===4)continue;let map=maps[i],q=[map(-1,-1),map(1,-1),map(1,1),map(-1,1)];items.push({kind:"face",q,d:project(map(0,0))[2],color:colors[i],i,map})}
if(stage>=3){let sheets=solution.sheets,step=Math.max(1,Math.ceil(sheets.length/36));for(let k=0;k<sheets.length;k+=step){let x=-.91+1.82*(k+.5)/sheets.length,map=(u,v)=>[x,v,u];items.push({kind:"sheet",q:[map(-.94,-.94),map(.94,-.94),map(.94,.94),map(-.94,.94)],d:project(map(0,0))[2],map,s:sheets[k]})}}
items.sort((a,b)=>a.d-b.d);
for(const it of items){path(it.q);ctx.fillStyle=it.kind==="face"?it.color+"20":"#3e968710";ctx.fill();ctx.strokeStyle=it.kind==="face"?it.color+"bd":"#4da99b68";ctx.lineWidth=it.kind==="face"?1.6:.7;ctx.stroke();
if(it.kind==="face"){ctx.setLineDash([4,3]);for(const points of [[it.map(-1,0),it.map(1,0)],[it.map(0,-1),it.map(0,1)]]){ctx.beginPath();points.forEach((v,i)=>{let p=project(v);i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])});ctx.stroke()}ctx.setLineDash([])}
else if(stage===4){for(const [x,y] of it.s.holes){let p=project(it.map((x+.5)/15-1,(y+.5)/15-1));ctx.beginPath();ctx.fillStyle="#62f7d733";ctx.arc(p[0],p[1],4.8,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.fillStyle="#a0ffdf";ctx.arc(p[0],p[1],1.7,0,Math.PI*2);ctx.fill()}}}
if(stage===3||stage===4){ctx.font="11px monospace";ctx.fillStyle="#90b2bd";ctx.textAlign="right";ctx.fillText(solution.sheets.length+" SHEETS / "+solution.holes+" VOIDS",width-12,height-12)}
}
let drag=null;canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw+=(e.clientX-drag.x)*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-drag.y)*.008));drag={x:e.clientX,y:e.clientY};draw()});for(const e of ["pointerup","pointercancel"])canvas.addEventListener(e,()=>drag=null);$("resetView").addEventListener("click",()=>{yaw=-.65;pitch=.45;draw()});resize();
})();