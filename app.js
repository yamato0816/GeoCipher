(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false,progress=1,previews=new Map(),contourCache=new WeakMap(),pageGroups=[];
const canvas=$("canvas"),ctx=canvas.getContext("2d"),modelCanvas=$("canvas3d");
let renderer=null,modelError="",zoom=1,opaque=false;
try{renderer=globalThis.GeoModel3D.create(modelCanvas)}catch(e){modelError=e.message}
const stageNames=["DOCUMENT / CONTOUR TRACE","SIX PLANAR FACES","CUBE FRAME","INTERNAL SHEETS","GEOMETRY DECODED"];
const colors=["#507b9d","#679a87","#b99b68","#9480ac","#6b99a0","#a77979"];
function showTab(name){for(const b of document.querySelectorAll("[data-tab]"))b.setAttribute("aria-selected",String(b.dataset.tab===name));for(const n of ["encode","decode","challenge"])$(n).hidden=n!==name}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
const fmt=n=>n.toLocaleString("ja-JP");
function stats(){
 let n=C.utf8($("payload").value).length,c=$("classic").checked,language=$("coverLanguage").value||"en",q=C.requirements(n,c,language,$("splitSheets").checked,"direct"),max=c?13:1591,cover=$("cover").value,count=C.coverCount(cover,language);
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
function reset(){stop();if(renderer)renderer.reset();$("saveModel").disabled=true;progress=1;solution=null;pieces=null;previews.clear();contourCache=new WeakMap();pageGroups=[];decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;$("traceReplay").disabled=true;draw()}
function load(bytes,auto=true){reset();const doc=C.parseDocument(bytes);pieces=doc.pieces;previews=new Map(pieces.map((m,i)=>[m,doc.previews[i]]));solution=C.solve(pieces);$("saveModel").disabled=false;const groups=new Map();for(const m of pieces){let v=previews.get(m);if(!groups.has(v.page))groups.set(v.page,[]);groups.get(v.page).push(m)}pageGroups=[...groups.values()];decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;$("traceReplay").disabled=false;setStage(0);if(auto)play()}
function setStage(n,p=1){stage=n;progress=p;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["文書の全ページを順番に表示し、該当する本文の外周と穴をなぞって切り出します。符号化された本文だけを抽出し、元のPDFは変更しません。","凹凸の一致するピースが回転・移動して6面を作ります。",solution.geometry?"6面の12辺を相補的な輪郭で照合し、立方体を構成します。蓋は開いたままです。":"6面が立体に移動します。上面は挿入口として開いたままです。",solution.socket?"板の左右の突起が前後の外壁の穴に一致する位置を探索し、板を挿入して外壁をはめ込みます。":solution.geometry?"内部ピースの接合境界を照合し、蓋から底へ連続する凹凸から順番を決めます。":"分割された内部ピースを4枚ずつ復元し、切り欠きの順序に従って上から差し込みます。",solution.direct?"外壁と内部板の穴の絶対位置を直接読み取ります。相対座標の計算は不要です。":solution.geometry?"旧形式の基準空洞と内部空洞の位置差を読み、データを復元します。":"空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" TEXT REGION CONTOURS EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS",solution.geometry?"[ OK ] 12 CUBE EDGES MATCHED":"[ OK ] FRAME ORIENTATION RESOLVED",solution.socket?"[ OK ] "+solution.mounts.length+" UNIQUE WALL SLOTS / "+solution.sheets.length+" SHEETS / "+(solution.mounts.length*6)+" TAB CELLS":solution.geometry?"[ OK ] "+solution.chain.links+" PROFILE LINKS / "+solution.sheets.length+" SHEETS":"[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS",(solution.direct?"[ OK ] "+solution.outerDataCount+" OUTER DATA HOLES / "+solution.holes+" INTERIOR VOIDS / DIRECT READ\n":solution.geometry?"[ OK ] 96 SURFACE REFERENCES / "+solution.holes+" INTERIOR VOIDS\n":"")+"[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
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
$("generate").addEventListener("click",()=>{try{$("encodeError").textContent="";let g=C.generate($("payload").value,$("type").value,$("classic").checked,$("splitSheets").checked,"direct");let b=C.pdf(g.pieces,$("cover").value,"",{language:$("coverLanguage").value,strict:!$("repeatCover").checked});load(b,false);generated=b;$("download").disabled=false;$("lastBtn").disabled=false;$("encodeError").textContent="";play()}catch(e){fail("encodeError",e)}});
$("download").addEventListener("click",()=>generated&&save(generated,"geocipher-research.pdf"));
async function selectFile(file){if(!file)return;try{if(file.size>60e6)throw Error("PDFは60 MB以下にしてください");selected=new Uint8Array(await file.arrayBuffer());$("filename").textContent=file.name+" / "+Math.ceil(file.size/1024)+" KB";$("decodeBtn").disabled=false;$("decodeError").textContent=""}catch(e){selected=null;$("decodeBtn").disabled=true;fail("decodeError",e)}}
$("file").addEventListener("change",e=>selectFile(e.target.files[0]));for(const e of ["dragenter","dragover"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.add("drag")});for(const e of ["dragleave","drop"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.remove("drag")});$("drop").addEventListener("drop",e=>selectFile(e.dataTransfer.files[0]));
$("decodeBtn").addEventListener("click",()=>{try{$("decodeError").textContent="";if(selected)load(selected)}catch(e){fail("decodeError",e)}});
$("lastBtn").addEventListener("click",()=>{try{if(generated)load(generated)}catch(e){fail("decodeError",e)}});
function demoPDF(){if(!demo){const g=C.generate("HELLO VIVANT","text",true,true,"direct");demo=C.pdf(g.pieces,"","THEORETICAL NOTES ON ENERGY SYSTEMS")}return demo}
$("demoDownload").addEventListener("click",()=>{try{save(demoPDF(),"research-notes-01.pdf")}catch(e){fail("demoError",e)}});$("demoRun").addEventListener("click",()=>{try{load(demoPDF())}catch(e){fail("demoError",e)}});
function renderResult(){let d=solution;$("resultMeta").textContent=(d.direct?"DIRECT 3D GEOMETRY / ":d.geometry?"3D REFERENCE / ":"")+d.type.toUpperCase()+" / "+d.bytes+" B / CRC32 "+d.crc;$("resultText").textContent=d.text;$("output").hidden=true;$("urlLink").hidden=true;$("urlLink").removeAttribute("href");if(d.type==="url"){try{let u=new URL(d.text);if(["https:","http:"].includes(u.protocol)){$("urlLink").href=u.href;$("urlLink").hidden=false}}catch{}}$("runCode").hidden=d.type!=="program"}
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(solution.text);$("copy").textContent="コピー済み";setTimeout(()=>$("copy").textContent="コピー",1000)}catch{ $("copy").textContent="コピー不可（文字を選択）"}});
$("saveData").addEventListener("click",()=>save(C.utf8(solution.text),solution.type==="program"?"recovered-code.txt":"recovered-data.txt","text/plain;charset=utf-8"));
$("runCode").addEventListener("click",()=>{let output=[];try{for(let line of solution.text.split(/\r?\n/)){if(!line.trim())continue;if(line.startsWith("PRINT "))output.push(line.slice(6));else{let m=line.match(/^ADD (-?\d{1,9}) (-?\d{1,9})$/);if(!m)throw Error("対応する命令は PRINT 文字列 と ADD 整数 整数 のみです。任意のJavaScriptは実行しません。");output.push(String(+m[1]+ +m[2]))}}$("output").textContent=output.join("\n")||"(出力なし)"}catch(e){$("output").textContent=e.message}$("output").hidden=false});
let width=0,height=0;
function resize(){
 const visible=solution&&stage>0?modelCanvas:canvas,r=visible.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
 if(!r.width||!r.height)return;
 width=r.width;height=r.height;
 const w=Math.round(width*d),h=Math.round(height*d);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.setTransform(d,0,0,d,0,0)}
 if(modelCanvas.width!==w||modelCanvas.height!==h){modelCanvas.width=w;modelCanvas.height=h}
 draw()
}
new ResizeObserver(resize).observe(canvas.parentElement);
$("saveModel").addEventListener("click",()=>{if(!solution)return;try{const obj=globalThis.GeoModel3D.obj(solution);save(C.utf8(obj),"geocipher-assembled.obj","text/plain;charset=utf-8")}catch(e){$("modelStatus").textContent=e.message}});
$("shellMode").addEventListener("click",()=>{opaque=!opaque;$("shellMode").textContent=opaque?"外壁：実体":"外壁：透過";$("shellMode").setAttribute("aria-pressed",String(opaque));draw()});
function setZoom(z){zoom=Math.max(.55,Math.min(2.5,z));draw()}
$("zoomIn").addEventListener("click",()=>setZoom(zoom*1.2));$("zoomOut").addEventListener("click",()=>setZoom(zoom/1.2));
modelCanvas.addEventListener("wheel",e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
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
function draw(){
 const inModel=!!solution&&stage>0;
 canvas.hidden=inModel;modelCanvas.hidden=!inModel;$("modelStatus").hidden=!inModel;
 for(const id of ["shellMode","zoomIn","zoomOut"])$(id).disabled=!inModel||!renderer;
 if(inModel){
  if(!renderer){$("modelStatus").textContent="3D描画を利用できません："+modelError+"。PDFの復号・OBJ保存は利用できます。";return}
  try{let frame=renderer.render(solution,stage,progress,yaw,pitch,zoom,opaque);
   $("canvasLabel").textContent=frame.label;$("modelStatus").textContent=frame.detail+" · "+frame.meshes+" MESHES / "+frame.triangles.toLocaleString()+" TRIANGLES";
  }catch(e){$("modelStatus").textContent="3D描画エラー："+e.message}
  return
 }
 if(!width||!height)return;ctx.clearRect(0,0,width,height);ctx.strokeStyle="#1b3039";ctx.lineWidth=.6;for(let x=0;x<width;x+=25){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}for(let y=0;y<height;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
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
}

let pointers=new Map(),pinch=0;
modelCanvas.addEventListener("pointerdown",e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);modelCanvas.setPointerCapture(e.pointerId);if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}});
modelCanvas.addEventListener("pointermove",e=>{
 const old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch>0&&dist>0)setZoom(zoom*dist/pinch);pinch=dist}
 else{yaw+=(e.clientX-old[0])*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-old[1])*.008));draw()}
});
for(const e of ["pointerup","pointercancel","lostpointercapture"])modelCanvas.addEventListener(e,x=>{pointers.delete(x.pointerId);pinch=0});
$("resetView").addEventListener("click",()=>{yaw=-.65;pitch=.45;zoom=1;draw()});
modelCanvas.addEventListener("webglcontextlost",e=>{e.preventDefault();renderer=null;modelError="WebGLコンテキストが失われました";draw()});
modelCanvas.addEventListener("webglcontextrestored",()=>{try{renderer=globalThis.GeoModel3D.create(modelCanvas);modelError=""}catch(e){modelError=e.message}draw()});
resize();
})();