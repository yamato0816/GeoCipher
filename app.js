(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false,progress=1,previews=new Map(),contourCache=new WeakMap(),pageGroups=[];
const canvas=$("canvas"),ctx=canvas.getContext("2d"),stageNames=["DOCUMENT / CONTOUR TRACE","SIX PLANAR FACES","CUBE FRAME","INTERNAL SHEETS","GEOMETRY DECODED"];
const colors=["#507b9d","#679a87","#b99b68","#9480ac","#6b99a0","#a77979"];
function showTab(name){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===name));for(const n of ["encode","decode","challenge"])$(n).hidden=n!==name}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
const fmt=n=>n.toLocaleString("ja-JP");
function stats(){
 let n=C.utf8($("payload").value).length,c=$("classic").checked,language=$("coverLanguage").value||"en",q=C.requirements(n,c,language,$("splitSheets").checked,"socket"),max=c?13:1591,cover=$("cover").value,count=C.coverCount(cover,language);
 $("bytes").textContent=n+" B";$("layers").textContent=q?q.layers:"—";$("pages").textContent=q?q.pages:"—";$("count").textContent=n+" / "+max+" UTF-8バイト";
 $("requiredChars").textContent=q?fmt(q.slots)+" 文字":"—";$("actualChars").textContent=fmt(count)+" 文字";
 $("requiredLabel").textContent=language==="ja"?"必要本文文字数（空白除く）":"推奨本文文字数（空白除く）";
 $("coverProgress").value=q?Math.min(100,count/q.slots*100):0;
 let short=q&&count<q.slots,custom=cover.trim().length>0,repeat=$("repeatCover").checked;
 $("coverStatus").textContent=!q?"先に有効な格納データを入力してください。":!custom?"未入力の場合は標準の研究文書で自動補完します。":short?"あと "+fmt(q.slots-count)+" 文字"+(language==="en"?"（安全側の目安）":"")+"。"+(repeat?"不足分は繰り返し補完します。":"繰り返しを許可するか、本文を追加してください。"):count===q.slots?"必要文字数を満たしています。":"必要数を満たしています。余った本文は補足ページに掲載します。";
 $("coverStatus").style.color=custom&&short&&!repeat?"#ffb1a7":"";
 $("generate").disabled=!q||Boolean(custom&&short&&!repeat)||cover.length>1000000;
}
for(const id of ["payload","cover"])$(id).addEventListener("input",stats);
for(const id of ["classic","repeatCover","splitSheets"])$(id).addEventListener("change",stats);
$("coverLanguage").addEventListener("change",stats);stats();
function save(bytes,name,type="application/pdf"){let u=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function fail(id,e){$(id).textContent=e instanceof Error?e.message:String(e)}
function stop(){if(timer!==null)cancelAnimationFrame(timer);timer=null}
function reset(){stop();progress=1;solution=null;pieces=null;previews.clear();contourCache=new WeakMap();pageGroups=[];decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;$("traceReplay").disabled=true;draw()}
function load(bytes,auto=true){reset();const doc=C.parseDocument(bytes);pieces=doc.pieces;previews=new Map(pieces.map((m,i)=>[m,doc.previews[i]]));solution=C.solve(pieces);const groups=new Map();for(const m of pieces){let v=previews.get(m);if(!groups.has(v.page))groups.set(v.page,[]);groups.get(v.page).push(m)}pageGroups=[...groups.values()];decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;$("traceReplay").disabled=false;setStage(0);if(auto)play()}
function setStage(n,p=1){stage=n;progress=p;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["文書の全ページを順番に表示し、該当する本文の外周と穴をなぞって切り出します。符号化された本文だけを抽出し、元のPDFは変更しません。","凹凸の一致するピースが回転・移動して6面を作ります。",solution.geometry?"6面の12辺を相補的な輪郭で照合し、立方体を構成します。蓋は開いたままです。":"6面が立体に移動します。上面は挿入口として開いたままです。",solution.socket?"板の左右の突起が前後の外壁の穴に一致する位置を探索し、板を挿入して外壁をはめ込みます。":solution.geometry?"内部ピースの接合境界を照合し、蓋から底へ連続する凹凸から順番を決めます。":"分割された内部ピースを4枚ずつ復元し、切り欠きの順序に従って上から差し込みます。",solution.geometry?"立方体の6面の基準空洞と内部空洞の位置の差を読み、データを復元します。":"空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" TEXT REGION CONTOURS EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS",solution.geometry?"[ OK ] 12 CUBE EDGES MATCHED":"[ OK ] FRAME ORIENTATION RESOLVED",solution.socket?"[ OK ] "+solution.mounts.length+" UNIQUE WALL SLOTS / "+solution.sheets.length+" SHEETS / "+(solution.mounts.length*6)+" TAB CELLS":solution.geometry?"[ OK ] "+solution.chain.links+" PROFILE LINKS / "+solution.sheets.length+" SHEETS":"[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS",(solution.geometry?"[ OK ] 96 SURFACE REFERENCES / "+solution.holes+" INTERIOR VOIDS\n":"")+"[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
$("logs").textContent=logs.slice(0,n+1).join("\n");$("result").hidden=n!==4||p<1;if(n===4&&p===1)renderResult();draw()}
const batchSize=4,batchMs=1900,settleMs=850;
function traceDuration(){return Math.ceil(pageGroups.length/batchSize)*batchMs+settleMs}
function play(){
 if(!solution)return;stop();
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(4);return}
 const durations=[traceDuration(),2300,2700,solution.geometry?Math.max(11000,Math.min(40000,solution.sheets.length*650+6000)):Math.max(6500,solution.sheets.length*450+2500),solution.geometry?5500:1600],total=durations.reduce((a,b)=>a+b,0);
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
 function frame(now){if(start===null)start=now;progress=Math.min(1,(now-start)/traceDuration());draw();if(progress<1)timer=requestAnimationFrame(frame);else{timer=null;setStage(0)}}
 timer=requestAnimationFrame(frame)
}
$("traceReplay").addEventListener("click",replayTrace);
$("play").addEventListener("click",play);document.querySelectorAll("[data-stage]").forEach(b=>b.addEventListener("click",()=>{stop();if(solution)setStage(+b.dataset.stage)}));
$("generate").addEventListener("click",()=>{try{$("encodeError").textContent="";let g=C.generate($("payload").value,$("type").value,$("classic").checked,$("splitSheets").checked,"socket");let b=C.pdf(g.pieces,$("cover").value,"",{language:$("coverLanguage").value,strict:!$("repeatCover").checked});load(b,false);generated=b;$("download").disabled=false;$("lastBtn").disabled=false;$("encodeError").textContent="";play()}catch(e){fail("encodeError",e)}});
$("download").addEventListener("click",()=>generated&&save(generated,"geocipher-research.pdf"));
async function selectFile(file){if(!file)return;try{if(file.size>60e6)throw Error("PDFは60 MB以下にしてください");selected=new Uint8Array(await file.arrayBuffer());$("filename").textContent=file.name+" / "+Math.ceil(file.size/1024)+" KB";$("decodeBtn").disabled=false;$("decodeError").textContent=""}catch(e){selected=null;$("decodeBtn").disabled=true;fail("decodeError",e)}}
$("file").addEventListener("change",e=>selectFile(e.target.files[0]));for(const e of ["dragenter","dragover"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.add("drag")});for(const e of ["dragleave","drop"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.remove("drag")});$("drop").addEventListener("drop",e=>selectFile(e.dataTransfer.files[0]));
$("decodeBtn").addEventListener("click",()=>{try{$("decodeError").textContent="";if(selected)load(selected)}catch(e){fail("decodeError",e)}});
$("lastBtn").addEventListener("click",()=>{try{if(generated)load(generated)}catch(e){fail("decodeError",e)}});
function demoPDF(){if(!demo){const g=C.generate("HELLO VIVANT","text",true,true,"socket");demo=C.pdf(g.pieces,"","THEORETICAL NOTES ON ENERGY SYSTEMS")}return demo}
$("demoDownload").addEventListener("click",()=>{try{save(demoPDF(),"research-notes-01.pdf")}catch(e){fail("demoError",e)}});$("demoRun").addEventListener("click",()=>{try{load(demoPDF())}catch(e){fail("demoError",e)}});
function renderResult(){let d=solution;$("resultMeta").textContent=(d.geometry?"3D REFERENCE / ":"")+d.type.toUpperCase()+" / "+d.bytes+" B / CRC32 "+d.crc;$("resultText").textContent=d.text;$("output").hidden=true;$("urlLink").hidden=true;$("urlLink").removeAttribute("href");if(d.type==="url"){try{let u=new URL(d.text);if(["https:","http:"].includes(u.protocol)){$("urlLink").href=u.href;$("urlLink").hidden=false}}catch{}}$("runCode").hidden=d.type!=="program"}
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
 if(!bodyOnly){ctx.fillStyle="#f9f8f4";ctx.fillRect(0,0,preview.pageWidth,preview.pageHeight);ctx.strokeStyle="#8e9ca3";ctx.lineWidth=.8;ctx.strokeRect(0,0,preview.pageWidth,preview.pageHeight)}
 if(!bodyOnly){ctx.strokeStyle="#b7bdc0";ctx.lineWidth=.5;for(const line of preview.rules||[]){ctx.beginPath();ctx.moveTo(line.x1,line.y1);ctx.lineTo(line.x2,line.y2);ctx.stroke()}}
 ctx.fillStyle=bodyOnly?"#a8bfc6":"#202b32";ctx.textAlign="left";ctx.textBaseline="alphabetic";
 for(const t of preview.runs){
  if(bodyOnly&&(t.font!==preview.carrierFont||t.x<preview.box.x-.1||t.x>=preview.box.x+preview.box.w||preview.pageHeight-t.y<preview.box.y||preview.pageHeight-t.y>preview.box.y+preview.box.h))continue;
  const face=t.font==="F1"?"'Courier New', monospace":t.font==="F3"?"Arial, sans-serif":t.font==="F5"?"'Yu Mincho', 'Hiragino Mincho ProN', serif":"Georgia, serif";
  ctx.font=(t.font==="F2"?"bold ":"")+t.size+"px "+face;
  if(t.font==="F1"){
   // Courier's PDF advance is exactly 0.6 em.
   for(let i=0;i<t.text.length;i++)if(t.text[i]!==" ")ctx.fillText(t.text[i],t.x+i*t.size*.6,preview.pageHeight-t.y)
  }else ctx.fillText(t.text,t.x,preview.pageHeight-t.y);
 }
 ctx.restore()
}
function draw(){if(!width||!height)return;ctx.clearRect(0,0,width,height);ctx.strokeStyle="#1b3039";ctx.lineWidth=.6;for(let x=0;x<width;x+=25){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}for(let y=0;y<height;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
if(!solution){ctx.fillStyle="#6f929d";ctx.font="13px monospace";ctx.textAlign="center";ctx.fillText("NO GEOMETRY LOADED",width/2,height/2);return}
const mix=(a,b,t)=>a+(b-a)*t,clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const outerPieces=pieces.filter(m=>C.isOuter(m));
const ordered=[...outerPieces,...pieces.filter(m=>!C.isOuter(m))],orderedIndex=new Map(ordered.map((m,i)=>[m,i]));
function gridPos(i,top,h){
 const n=ordered.length,aspect=Math.max(.2,width/Math.max(h,1));
 let cols=Math.min(n,Math.max(1,Math.ceil(Math.sqrt(n*aspect)))),rows=Math.ceil(n/cols);
 let slot=Math.max(1,Math.min((width-20)/cols,(h-4)/rows)),size=slot*.76;
 return {x:width/2+(i%cols-(cols-1)/2)*slot,y:top+(h-rows*slot)/2+(Math.floor(i/cols)+.5)*slot,s:size}
}
function scattered(i){return gridPos(i,32,height-56)}
function facePos(i){let cols=width<450?2:3,rows=Math.ceil(6/cols),s=Math.min((width-30)/cols,(height-48)/rows)-20;return{x:(width-cols*(s+20))/2+i%cols*(s+20),y:32+Math.floor(i/cols)*(s+20),s}}
function label(t,x,y){ctx.font="10px monospace";ctx.fillStyle="#91aeb8";ctx.textAlign="center";ctx.fillText(t,x,y)}
function rotationOf(original,target){let variants=C.rots(original);return variants.findIndex(m=>m.every((r,y)=>r.every((v,x)=>v===target[y][x])))}
// Draw the actual polygon (including internal voids), not a rectangular
// approximation. Side walls are extruded from the same contour segments.
function pathLoops(m,fn){
 ctx.beginPath();
 for(const loop of getContours(m)){loop.forEach(([x,y],i)=>{const p=fn(x,y);if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1])});ctx.closePath()}
}
function surface(m,fn,color,opacity,stroke=true){
 ctx.save();ctx.globalAlpha*=opacity;pathLoops(m,fn);ctx.fillStyle=color;ctx.fill("evenodd");
 if(stroke){ctx.strokeStyle=color;ctx.lineWidth=.85;ctx.stroke()}ctx.restore()
}
function solidBoard(m,front,back,color,opacity=.25){
 // The back and side walls provide subtle thickness while retaining the
 // wireframe character. Every interior hole stays open.
 surface(m,back,color,opacity*.45,false);
 ctx.save();ctx.globalAlpha*=Math.min(.85,opacity*1.8);ctx.fillStyle="#38545b";
 // Batch side faces into a single path per board instead of one draw call
 // per grid edge. This matters when dozens of internal plates are visible.
 ctx.beginPath();
 for(const loop of getContours(m))for(let i=1;i<loop.length;i++){
  const a=front(...loop[i-1]),b=front(...loop[i]),c=back(...loop[i]),d=back(...loop[i-1]);
  ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(d[0],d[1]);ctx.closePath()
 }
 ctx.fill();ctx.restore();
 surface(m,front,color,opacity,false);strokeContours(m,front,color,1,1.05);
}
function tiltedBoard(m,x,y,s,angle,color,opacity=.22){
 const n=m.length,ca=Math.cos(angle),sa=Math.sin(angle);
 const front=(u,v)=>{let a=(u/n-.5)*s,b=(v/n-.5)*s,U=a*ca-b*sa,V=a*sa+b*ca;return [x+U+V*.16,y+V*.84]};
 const back=(u,v)=>{let p=front(u,v);return [p[0]+s*.018,p[1]+Math.max(1.2,s*.045)]};
 solidBoard(m,front,back,color,opacity);
}
function rotateGrid(m,x,y,s,angle,color){tiltedBoard(m,x,y,s,angle,color)}
if(stage===0){
 const scanMs=Math.ceil(pageGroups.length/batchSize)*batchMs,elapsed=progress*(scanMs+settleMs);
 const settling=elapsed>=scanMs,settle=settling?ease((elapsed-scanMs)/settleMs):0;
 const batch=Math.min(Math.ceil(pageGroups.length/batchSize)-1,Math.floor(elapsed/batchMs));
 const local=settling?1:clamp((elapsed-batch*batchMs)/batchMs);
 const groups=pageGroups.slice(batch*batchSize,(batch+1)*batchSize);
 const trayTop=height*.69,trayH=height-trayTop-22;
 const active=new Map(),done=new Set(pageGroups.slice(0,batch*batchSize).flat());
 const displayCount=groups.length,sourcePages=groups.map(g=>previews.get(g[0]));
 const totalWidth=sourcePages.reduce((n,p)=>n+p.pageWidth,0),maxHeight=Math.max(...sourcePages.map(p=>p.pageHeight));
 const pageScale=Math.max(.01,Math.min((width-20-(displayCount-1)*8)/totalWidth,(trayTop-58)/maxHeight));
 const startX=(width-totalWidth*pageScale-(displayCount-1)*8)/2;
 const pageY=37;
 function slot(m){const i=orderedIndex.get(m),a=gridPos(i,trayTop,trayH),b=scattered(i);return{x:mix(a.x,b.x,settle),y:mix(a.y,b.y,settle),s:mix(a.s,b.s,settle)}}
 function maskPath(m,x,y,w,h){
  ctx.beginPath();for(const loop of getContours(m)){loop.forEach(([u,v],i)=>{let X=x+u*w/m.length,Y=y+v*h/m.length;if(i)ctx.lineTo(X,Y);else ctx.moveTo(X,Y)});ctx.closePath()}
 }
 // First draw all complete source pages in document order, including their
 // headers, footers, and non-carrier text.
 groups.forEach((group,j)=>{
  let page=sourcePages[j],pageW=page.pageWidth*pageScale,pageH=page.pageHeight*pageScale,x=startX+sourcePages.slice(0,j).reduce((n,p)=>n+p.pageWidth*pageScale+8,0),y=pageY;
  ctx.save();ctx.globalAlpha=1-settle;
  documentText(page,x,y,pageScale,pageScale);
  for(const m of group){
   let v=previews.get(m),b=v.box;
   let sx=x+b.x*pageScale,sy=y+b.y*pageScale,sw=b.w*pageScale,sh=b.h*pageScale;
   let delay=j*.035,trace=ease((local-.10-delay)/.40),cut=ease((local-.60-delay)/.24);
   const color=C.isOuter(m)?"#a5c8dc":"#8ce9d4";
   // Remove just the traced text region from the preview when it is cut.
   // Non-carrier text and holes are untouched; the source PDF is not edited.
   if(cut>0){
    ctx.save();ctx.globalAlpha*=Math.min(1,cut*6);maskPath(m,sx,sy,sw,sh);ctx.fillStyle="#f9f8f4";ctx.fill("evenodd");ctx.restore();
    ctx.save();ctx.setLineDash([2,2]);outline(m,sx,sy,sw,sh,"#839a99",1,.7);ctx.restore()
   }else if(trace>0){
    outline(m,sx,sy,sw,sh,"#087d72",trace,1.2,true);
    ctx.save();ctx.shadowColor="#22e9c3";ctx.shadowBlur=4;outline(m,sx,sy,sw,sh,"#35e9be",trace,.85,true);ctx.restore()
   }
   active.set(m,{v,sx,sy,sw,sh,cut,trace,color})
  }
  ctx.restore();
  if(!settling)label("P."+String(page.page).padStart(3,"0"),x+pageW/2,y+pageH+13)
 });
 // Collected pieces stay visible; no 36-piece cap.
 for(const m of ordered){
  let target=slot(m),a=active.get(m);
  if(settling||done.has(m)||a?.cut>=1){
   outline(m,target.x-target.s/2,target.y-target.s/2,target.s,target.s,C.isOuter(m)?"#a5c8dc":"#8ce9d4",1,1.05);
   continue
  }
  if(!a||a.cut<=0)continue;
  // The very same text and geometry travel out of their source page.
  let t=a.cut,w=mix(a.sw,target.s,t),h=mix(a.sh,target.s,t);
  let x=mix(a.sx,target.x-target.s/2,t),y=mix(a.sy,target.y-target.s/2,t)-Math.sin(Math.PI*t)*18;
  let b=a.v.box,scaleX=w/b.w,scaleY=h/b.h;
  ctx.save();maskPath(m,x,y,w,h);ctx.clip("evenodd");
  documentText(a.v,x-b.x*scaleX,y-b.y*scaleY,scaleX,scaleY,1-ease((t-.15)/.6),true);ctx.restore();
  outline(m,x,y,w,h,a.color,1,1.35)
 }
 if(!settling){
  ctx.strokeStyle="#344a53";ctx.beginPath();ctx.moveTo(12,trayTop-4);ctx.lineTo(width-12,trayTop-4);ctx.stroke()
 }
 const traced=settling?pieces.length:done.size+[...active.values()].filter(a=>a.trace>=1).length;
 const extracted=settling?pieces.length:done.size+[...active.values()].filter(a=>a.cut>=1).length;
 const pagesDone=settling?pageGroups.length:batch*batchSize+groups.filter(g=>g.every(m=>active.get(m).cut>=1)).length;
 const status=settling?"OUTLINES / "+pieces.length+" PIECES READY":local<.1?"READING DOCUMENT":local<.60?"TRACING TEXT BOUNDARIES":"CUTTING OUT TEXT REGIONS";
 label(status,width/2,height-26);label("PAGES "+pagesDone+"/"+pageGroups.length+"  ·  TRACED "+traced+"/"+pieces.length+"  ·  CUT "+extracted+"/"+pieces.length,width/2,height-10);
 $("canvasLabel").textContent="DOCUMENT / "+(settling?"EXTRACTION COMPLETE":"PAGE "+groups.map(g=>previews.get(g[0]).page).join(", "));
 return
}
if(stage===1){
 for(let i=0;i<6;i++){let f=facePos(i),face=solution.faces[i];
  ctx.strokeStyle="#38515d";ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(f.x-f.s*.08,f.y+f.s*.08);ctx.lineTo(f.x+f.s*.92,f.y+f.s*.08);ctx.lineTo(f.x+f.s*1.08,f.y+f.s*.92);ctx.lineTo(f.x+f.s*.08,f.y+f.s*.92);ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  const bodySize=face.mat.length===32?32:face.mat.length-2;
  face.tiles.forEach((t,q)=>{
   let start=scattered(t.id),endX=f.x+(q%2+.5)*f.s/2+((q>>1)-.5)*f.s*.08,endY=f.y+f.s/2+((q>>1)-.5)*f.s*.42;
   let p=ease(progress*1.6-i*.075-q*.045),angle=rotationOf(outerPieces[t.id],t.mat)*Math.PI/2;if(angle>Math.PI)angle-=2*Math.PI;
   rotateGrid(outerPieces[t.id],mix(start.x,endX,p),mix(start.y,endY,p),mix(start.s,f.s*t.mat.length/bodySize,p),angle*p,colors[i]);
  });
  if(progress>.9){ctx.globalAlpha=ease((progress-.9)*10);label("FACE "+String(i+1).padStart(2,"0"),f.x+f.s/2,f.y+f.s+13);ctx.globalAlpha=1}
 }
 return
}
// Before insertion, animate the four actual page-derived quarters into
// their original sheet positions. Registration tabs fade out after alignment.
const splitSheets=solution.sheets.some(s=>s.parts),joinEnd=splitSheets?(solution.geometry ? .36 : .53):0,chainEnd=solution.socket?joinEnd:solution.geometry ? .68 : joinEnd;
if(stage===3&&splitSheets&&progress<joinEnd){
 const p=clamp(progress/joinEnd),sheets=solution.sheets,n=sheets.length;
 const cols=Math.max(1,Math.ceil(Math.sqrt(n*width/Math.max(1,height-60)))),rows=Math.ceil(n/cols);
 const slot=Math.max(1,Math.min((width-28)/cols,(height-60)/rows)),size=slot*.78;
 for(let i=0;i<n;i++){
  const sh=sheets[i],cx=width/2+(i%cols-(cols-1)/2)*slot,cy=32+(height-60-rows*slot)/2+(Math.floor(i/cols)+.5)*slot;
  if(!sh.parts){tiltedBoard(sh.mat,cx,cy,size,0,"#8ce9d4");continue}
  let t=ease((p-i/Math.max(1,n-1)*.24)/.76),fade=ease((t-.72)/.28);
  for(const part of sh.parts){
   const start=scattered(orderedIndex.get(part.source)),q=part.q,step=size/sh.mat.length,cellCount=part.source.length;
   const localX=-size/2+(solution.geometry?((q&1)*(cellCount-2)+cellCount/2):((q&1)*15+6.5))*step;
   const localY=-size/2+(solution.geometry?((q>>1)*(cellCount-2)+cellCount/2):((q>>1)*15+6.5))*step;
   const endX=cx+localX+localY*.16,endY=cy+localY*.84;
   let angle=part.rotation*Math.PI/2;if(angle>Math.PI)angle-=2*Math.PI;
   ctx.save();ctx.globalAlpha=1-fade;
   rotateGrid(part.source,mix(start.x,endX,t),mix(start.y,endY,t),mix(start.s,cellCount*step,t),angle*t,"#8ce9d4");
   ctx.restore();
  }
  ctx.save();ctx.globalAlpha=fade;tiltedBoard(sh.mat,cx,cy,size,0,"#a5f0db",.26);ctx.restore();
 }
 $("canvasLabel").textContent="INTERNAL SHEETS / FOUR-PIECE ASSEMBLY";
 label("4 PIECES → 1 SHEET  ·  "+n+" SHEETS",width/2,height-12);return
}
if(stage===3&&solution.geometry&&!solution.socket&&progress<chainEnd){
 const chainP=clamp((progress-joinEnd)/(chainEnd-joinEnd)),n=solution.sheets.length;
 const k=Math.min(n,Math.floor(chainP*(n+1)));
 const before=k?solution.sheets[k-1]:solution.faces[4],after=k<n?solution.sheets[k]:solution.faces[5];
 const leftLabel=k?"SHEET "+k:"LID",rightLabel=k<n?"SHEET "+(k+1):"BASE";
 const w=Math.max(20,Math.min((width-64)/2,(height-155)*.8)),x1=width/2-w-12,x2=width/2+12,y=42;
 tiltedBoard(before.mat,x1+w/2,y+w/2,w,0,"#8ce9d4",.2);
 tiltedBoard(after.mat,x2+w/2,y+w/2,w,0,"#a5c8dc",.2);
 label(leftLabel,x1+w/2,y+w+14);label(rightLabel,x2+w/2,y+w+14);
 const key=k?before.exit:solution.chain.start;
 // Two magnified complementary edge profiles, calculated from the actual
 // matched boundary: tabs above, matching socket below. No plate index key.
 const cell=Math.max(3,Math.min((width-50)/12,18)),start=(width-12*cell)/2,base=Math.min(height-69,y+w+38);
 ctx.save();ctx.strokeStyle="#a5c8dc";ctx.lineWidth=1.5;ctx.beginPath();
 for(let j=0;j<12;j++){const X=start+j*cell,off=(key&(1<<j))?cell*.68:0;
  if(j===0)ctx.moveTo(X,base+off);else ctx.lineTo(X,base+off);ctx.lineTo(X+cell,base+off)}
 ctx.stroke();ctx.strokeStyle="#8ce9d4";ctx.beginPath();
 for(let j=0;j<12;j++){const X=start+j*cell,off=(key&(1<<j))?cell*.68:0;
  if(j===0)ctx.moveTo(X,base+off+3);else ctx.lineTo(X,base+off+3);ctx.lineTo(X+cell,base+off+3)}
 ctx.stroke();ctx.restore();
 label("COMPLEMENTARY EDGE PROFILE",width/2,base-8);
 $("canvasLabel").textContent="INTERNAL SHEETS / COMPLEMENTARY CHAIN";
 label("PROFILE MATCH "+(k+1)+" / "+(n+1)+"  ·  "+leftLabel+" → "+rightLabel,width/2,height-12);
 return
}
if(stage===3&&(splitSheets||solution.geometry))$("canvasLabel").textContent="INTERNAL SHEETS / INSERTION";
const insertionProgress=stage===3?clamp((progress-chainEnd)/(1-chainEnd)):progress;
// Orthographic 3D scene with thickness, depth-aware translucent faces,
// and a lid parked beside the opening so a sheet never passes through it.
const scale=Math.min(width/5.9,height*(stage===3 ? .195:.225));
function project(v){let[x,y,z]=v,ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch),X=x*ca+z*sa,Z=-x*sa+z*ca,Y=y*cb-Z*sb,D=y*sb+Z*cb;return[width/2+(X-.30*opening)*scale,height*(stage===3 ? .57:.45)+Y*scale,D]}
const maps=[(u,v)=>[u,v,1],(u,v)=>[-u,v,-1],(u,v)=>[-1,v,u],(u,v)=>[1,v,-u],(u,v)=>[u,-1,v],(u,v)=>[u,1,-v]];
const normals=[[0,0,1],[0,0,-1],[-1,0,0],[1,0,0],[0,-1,0],[0,1,0]];
const add3=(a,b,k)=>a.map((v,i)=>v+b[i]*k);
const items=[],sheetTotal=solution.sheets.length;
const opening=stage===4?1-ease(progress*(solution.geometry?4:1.8)):1;
const socketClosing=solution.socket&&stage>=3?(stage===4?1:ease((insertionProgress-.78)/.22)):0;
const socketGap=solution.socket?(1-socketClosing)*.23:0;
// Side and rear faces approach the matching edges from outside the box,
// rather than moving through the already assembled panels.
for(let i=0;i<6;i++){
 const map=maps[i],normal=normals[i],pos=facePos(i);
 const p=stage===2?ease((progress-i*.055)/.725):1;
 const depart=stage===2?(1-p)*.9:0;
 function world(u,v,depth=0){
  let a=add3(map(u,v),normal,depth+depart+(i<2?socketGap:0));
  if(i===4){a[0]+=opening*2.16;a[1]-=opening*.45;a[2]-=opening*.10}
  return a
 }
 function xy(u,v,depth=0){
  const a=project(world(u,v,depth));
  if(stage!==2)return a;
  const b=[pos.x+pos.s/2+u*pos.s/2+v*pos.s*.08,pos.y+pos.s/2+v*pos.s*.42+depth*pos.s*.25,a[2]];
  return [mix(b[0],a[0],p),mix(b[1],a[1],p),a[2]]
 }
 const d=project(world(0,0))[2],facing=project(add3([0,0,0],normal,1))[2];
 items.push({kind:"face",xy,d,facing,color:colors[i],i,mat:solution.faces[i].mat,p});
}
// Place one plate at a time above its own slot, then lower it vertically.
// The remaining plates wait offscreen, keeping the insertion readable.
if(stage>=3){
 for(let k=0;k<sheetTotal;k++){
  const x=solution.socket?solution.sheets[k].mount.x:-.84+1.68*(k+.5)/sheetTotal,local=stage===3?clamp((solution.socket?Math.min(1,insertionProgress/.78):insertionProgress)*sheetTotal-k):1;
  if(local<=0)continue;
  const p=ease(local),lift=(1-p)*2.08;
  const map=(u,v,depth=0)=>[x+depth, v*(solution.socket?40*solution.gridScale/solution.grid:.91)-lift,u*(solution.socket?1:.91)],xy=(u,v,depth=0)=>project(map(u,v,depth));
  items.push({kind:"sheet",xy,d:project(map(0,0))[2],s:solution.sheets[k],index:k,p,local})
 }
}
if(stage>=3){
 // The top opening and a target rail guide indicate where the active
 // sheet is moving. They are visual guides, not extra encoded geometry.
 const active=items.find(o=>o.kind==="sheet"&&o.p<.999);
 if(active){
  const x=solution.socket?active.s.mount.x:-.84+1.68*(active.index+.5)/sheetTotal;
  const a=project([x,-1.015,-.92]),b=project([x,-1.015,.92]);
  ctx.save();ctx.strokeStyle="#91edcf";ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.setLineDash([]);
  const A=project([x,-1.8,1.06]),B=project([x,-.95,1.06]);ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.stroke();
  const ang=Math.atan2(B[1]-A[1],B[0]-A[0]);ctx.beginPath();ctx.moveTo(B[0]-9*Math.cos(ang-.45),B[1]-9*Math.sin(ang-.45));ctx.lineTo(B[0],B[1]);ctx.lineTo(B[0]-9*Math.cos(ang+.45),B[1]-9*Math.sin(ang+.45));ctx.stroke();ctx.restore()
 }
}
items.sort((a,b)=>a.d-b.d);
for(const it of items){
 if(it.kind==="face"){
  const f=solution.faces[it.i],n=f.mat.length===32?32:f.mat.length-2,step=2/n,half=n/2;
  // Near-side faces are translucent so the inserted layers remain visible.
  const opacity=it.facing>.05?(stage===2 ? .23:.075):.28;
  for(let j=0;j<4;j++){
   const t=f.tiles[j],ox=(j%2)*half-1,oy=(j>>1)*half-1;
   const front=(x,y)=>it.xy((ox+x)*step-1,(oy+y)*step-1,.025);
   const back=(x,y)=>it.xy((ox+x)*step-1,(oy+y)*step-1,-.025);
   solidBoard(t.mat,front,back,it.color,opacity);
  }
 }else{
  const half=solution.socket?20:it.s.mat.length/2,offset=solution.socket?1:0,thickness=solution.socket?1/solution.grid:.012;
  const front=(x,y)=>it.xy((x-offset)/half-1,(y-offset)/half-1,thickness);
  const back=(x,y)=>it.xy((x-offset)/half-1,(y-offset)/half-1,-thickness);
  const active=stage===3&&it.p<.999;
  solidBoard(it.s.mat,front,back,active?"#b2ffe6":"#68bcae",active ? .38:Math.max(.035,.17-Math.min(.13,sheetTotal*.004)));
  let glow=stage===4?ease((progress-.24)*1.5):0;
  if(stage===3&&it.local>.86&&it.local<1){glow=(1-it.local)*3}
  for(const [x,y] of it.s.holes){
   let p=it.xy((x+.5-offset)/half-1,(y+.5-offset)/half-1);
   if(glow<=0)continue;ctx.beginPath();ctx.fillStyle="rgba(116,255,216,"+(.15+glow*.7)+")";ctx.arc(p[0],p[1],1.25+glow*.65,0,Math.PI*2);ctx.fill();
   if(glow>.15){ctx.beginPath();ctx.fillStyle="rgba(90,247,205,"+(glow*.14)+")";ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fill()}
  }
 }
}
if(solution.socket&&stage>=2){
 // Highlight the real cut-outs on the opposed walls and matching
 // protrusions on the active plate. Closing the wall moves the holes onto
 // the tabs; no extra decorative holes are generated.
 const active=items.find(a=>a.kind==="sheet"&&a.p<.999);
 const matching=stage===3&&insertionProgress>=.78,showAll=matching||stage===4;
 const shown=active?[active.index]:showAll?solution.sheets.map((_,i)=>i):[];
 const shownSet=new Set(shown),grid=solution.grid,half=grid/2;
 for(const item of items.filter(a=>a.kind==="face"&&a.i<2)){
  const f=solution.faces[item.i];
  for(const h of f.socketHoles){
   const on=shownSet.has(h.sheet),color=on?"#f5c979":"#588c93";
   const point=(x,y)=>item.xy((x-1)/half-1,(y-1)/half-1,.028);
   const p=[point(h.x,h.y),point(h.x+1,h.y),point(h.x+1,h.y+h.h),point(h.x,h.y+h.h)];
   ctx.save();ctx.strokeStyle=color;ctx.lineWidth=on?1.9:.65;ctx.beginPath();p.forEach((a,i)=>i?ctx.lineTo(a[0],a[1]):ctx.moveTo(a[0],a[1]));ctx.closePath();ctx.stroke();ctx.restore()
  }
 }
 for(const it of items.filter(a=>a.kind==="sheet"&&shownSet.has(a.index))){
  for(const [side,ys] of [[-1,it.s.tabs.left],[1,it.s.tabs.right]])for(const y of ys){
   const u=side*1.025,v=(y+.5)/20-1,p=it.xy(u,v,0);
   ctx.save();ctx.fillStyle="#f5c979";ctx.shadowColor="#f5c979";ctx.shadowBlur=5;
   ctx.beginPath();ctx.arc(p[0],p[1],2,0,Math.PI*2);ctx.fill();ctx.restore()
  }
 }
 if(stage===3&&matching){
  $("canvasLabel").textContent="WALL SOCKETS / TAB ENGAGEMENT";
  label(socketClosing<.99?"PRESSING WALLS ONTO TABS":"ALL TABS SEATED",width/2,20)
 }else if(stage===3&&active){
  label("MATCHING WALL SOCKET / "+(active.index+1)+" OF "+sheetTotal,width/2,20)
 }
}
if(stage===2){label(progress<.97?"ALIGNING COMPLEMENTARY EDGES":solution.socket?"WALLS OPEN / READY FOR INSERTION":"OPEN FRAME / READY FOR INSERTION",width/2,height-14)}
if(stage===4&&solution.geometry){
 const pp=clamp((progress-.25)/.65),n=solution.readings.length;
 const i=Math.min(n-1,Math.floor(pp*n)),reading=solution.readings[i];
 const sheetIndex=Math.floor(i/solution.sheets[0].holes.length),holeIndex=i%solution.sheets[0].holes.length;
 const face=items.find(a=>a.kind==="face"&&a.i===reading.face),sheet=items.find(a=>a.kind==="sheet"&&a.index===sheetIndex);
 // Show all exterior reference apertures on the actual assembled faces.
 for(const item of items.filter(a=>a.kind==="face")){
  for(const [x,y] of solution.faces[item.i].referenceHoles){
   const half=solution.socket?solution.grid/2:16;
   let p=item.xy((x-.5)/half-1,(y-.5)/half-1);
   ctx.fillStyle="rgba(245,192,108,"+(.15+pp*.55)+")";ctx.beginPath();ctx.arc(p[0],p[1],1.35,0,Math.PI*2);ctx.fill();
  }
 }
 if(progress>=.25&&progress<.99&&face&&sheet){
  const [fx,fy]=solution.faces[reading.face].referenceHoles[reading.referenceIndex],h=solution.socket?20:sheet.s.mat.length/2,[ix,iy]=sheet.s.holes[holeIndex],faceHalf=solution.socket?solution.grid/2:16,offset=solution.socket?1:0;
  const a=face.xy((fx-.5)/faceHalf-1,(fy-.5)/faceHalf-1),b=sheet.xy((ix+.5-offset)/h-1,(iy+.5-offset)/h-1);
  ctx.save();ctx.strokeStyle="#f3c578";ctx.lineWidth=1.4;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.setLineDash([]);
  for(const p of [a,b]){ctx.beginPath();ctx.arc(p[0],p[1],4,0,Math.PI*2);ctx.stroke()}ctx.restore();
  const axis=["+Z","-Z","-X","+X","-Y","+Y"][reading.face],cell=Math.min(9,(width-36)/18),w=4*cell;
  const left=width/2-1.5*w-22,y=height-85;
  ctx.save();ctx.fillStyle="#0a141b";ctx.fillRect(left-8,y-15,3*w+60,80);
  function lattice(x,value,title,color){
   label(title,x+w/2,y-4);ctx.strokeStyle="#38515d";ctx.lineWidth=.7;
   for(let j=0;j<16;j++)ctx.strokeRect(x+(j%4)*cell,y+Math.floor(j/4)*cell,cell,cell);
   ctx.fillStyle=color;ctx.fillRect(x+(value&3)*cell+1,y+(value>>2)*cell+1,cell-2,cell-2)
  }
  lattice(left,reading.position,"INNER","#8ce9d4");
  label("−",left+w+10,y+w/2+3);
  lattice(left+w+22,reading.reference,axis+" REF","#f3c578");
  label("=",left+2*w+32,y+w/2+3);
  lattice(left+2*w+44,reading.value,"HEX "+reading.value.toString(16).toUpperCase(),"#8ce9d4");
  label("OFFSET (MOD 4)   "+(i+1)+"/"+n,width/2,y+w+13);ctx.restore();
 }
 $("canvasLabel").textContent=progress<.25?"CLOSING FRAME":progress<.99?"3D REFERENCE / OFFSET SCAN":"GEOMETRY DECODED";
}
if(stage>=3){ctx.font="11px monospace";ctx.fillStyle="#90b2bd";ctx.textAlign="right";let count=stage===3?items.filter(a=>a.kind==="sheet"&&a.p>.99).length:solution.sheets.length;ctx.fillText(count+" / "+solution.sheets.length+" SHEETS  ·  "+solution.holes+" VOIDS"+(solution.geometry?"  ·  96 REFS":""),width-12,height-12)}
}
let drag=null;canvas.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw+=(e.clientX-drag.x)*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-drag.y)*.008));drag={x:e.clientX,y:e.clientY};draw()});for(const e of ["pointerup","pointercancel"])canvas.addEventListener(e,()=>drag=null);$("resetView").addEventListener("click",()=>{yaw=-.65;pitch=.45;draw()});resize();
})();