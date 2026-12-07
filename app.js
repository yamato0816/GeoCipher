(() => {
"use strict";
const C=globalThis.GeoCipher,$=id=>document.getElementById(id);
let generated=null,selected=null,demo=null,pieces=null,solution=null,stage=0,yaw=-.65,pitch=.45,timer=null,decoded=false,progress=1,previews=new Map(),contourCache=new WeakMap(),pageGroups=[];
const canvas=$("canvas"),ctx=canvas.getContext("2d"),modelCanvas=$("canvas3d");
let renderer=null,modelError="",zoom=1,opaque=false,paused=false,elapsedMs=0,lastFrame=null;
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
function stop(){if(timer!==null)cancelAnimationFrame(timer);timer=null;paused=false;lastFrame=null;$("pausePlayback").disabled=true;$("pausePlayback").textContent="一時停止"}
function reset(){stop();$("analysisPanel").dataset.focus="false";elapsedMs=0;if(renderer)renderer.reset();$("saveModel").disabled=true;progress=1;solution=null;pieces=null;previews.clear();contourCache=new WeakMap();pageGroups=[];decoded=false;$("result").hidden=true;$("logs").textContent="";for(const b of document.querySelectorAll("[data-stage]"))b.disabled=true;$("play").disabled=true;$("traceReplay").disabled=true;draw()}
function load(bytes,auto=true){reset();const doc=C.parseDocument(bytes);pieces=doc.pieces;previews=new Map(pieces.map((m,i)=>[m,doc.previews[i]]));solution=C.solve(pieces);$("saveModel").disabled=false;const groups=new Map();for(const m of pieces){let v=previews.get(m);if(!groups.has(v.page))groups.set(v.page,[]);groups.get(v.page).push(m)}pageGroups=[...groups.values()];decoded=true;for(const b of document.querySelectorAll("[data-stage]"))b.disabled=false;$("play").disabled=false;$("traceReplay").disabled=false;setStage(0);if(auto)play()}
function setStage(n,p=1){stage=n;progress=p;document.querySelectorAll("[data-stage]").forEach(b=>b.classList.toggle("active",+b.dataset.stage===n));$("canvasLabel").textContent=stageNames[n];$("viewHint").textContent=["最初の1ページだけ外周と穴をなぞり、残りのページは一斉に輪郭を抽出して一覧表示します。元のPDFは変更しません。","テキストの輪郭と同じ位置で厚みを持たせ、実際の3Dパーツへ変換してから6面を組み立てます。",solution.geometry?"6面の12辺を相補的な輪郭で照合し、立方体を構成します。蓋は開いたままです。":"6面が立体に移動します。上面は挿入口として開いたままです。",solution.socket?"板の左右の突起が前後の外壁の穴に一致する位置を探索し、板を挿入して外壁をはめ込みます。":solution.geometry?"内部ピースの接合境界を照合し、蓋から底へ連続する凹凸から順番を決めます。":"分割された内部ピースを4枚ずつ復元し、切り欠きの順序に従って上から差し込みます。",solution.direct?"外壁と内部板の穴の絶対位置を直接読み取ります。相対座標の計算は不要です。":solution.geometry?"旧形式の基準空洞と内部空洞の位置差を読み、データを復元します。":"空洞の座標からデータを復元。ドラッグで回転できます。"][n];
let logs=["[ OK ] "+pieces.length+" TEXT REGION CONTOURS EXTRACTED","[ OK ] SIX FACES / COMPLEMENTARY SEAMS",solution.geometry?"[ OK ] 12 CUBE EDGES MATCHED":"[ OK ] FRAME ORIENTATION RESOLVED",solution.socket?"[ OK ] "+solution.mounts.length+" UNIQUE WALL SLOTS / "+solution.sheets.length+" SHEETS / "+(solution.mounts.length*6)+" TAB CELLS":solution.geometry?"[ OK ] "+solution.chain.links+" PROFILE LINKS / "+solution.sheets.length+" SHEETS":"[ OK ] "+solution.sheets.length+" KEYED SHEETS / "+solution.holes+" DATA VOIDS",(solution.direct?"[ OK ] "+solution.outerDataCount+" OUTER DATA HOLES / "+solution.holes+" INTERIOR VOIDS / DIRECT READ\n":solution.geometry?"[ OK ] 96 SURFACE REFERENCES / "+solution.holes+" INTERIOR VOIDS\n":"")+"[ OK ] CRC32 "+solution.crc.toUpperCase()+" VERIFIED"];
$("logs").textContent=logs.slice(0,n+1).join("\n");$("result").hidden=n!==4||p<1;if(n===4&&p===1)renderResult();draw()}
const traceMs=2500,overviewMs=1700;
function traceDuration(){return traceMs+overviewMs}
function durations(){const n=solution.sheets.length;return [traceDuration(),9500,6500,Math.min(98000,4200+n*(solution.sheets.some(s=>s.parts)?1500:850)),4700]}
function playbackFrame(now){
 if(!solution||paused)return;
 const ds=durations(),total=ds.reduce((a,b)=>a+b,0);
 if(lastFrame!==null)elapsedMs=Math.min(total,elapsedMs+Math.max(0,now-lastFrame));lastFrame=now;
 let remain=elapsedMs,n=0;while(n<4&&remain>=ds[n])remain-=ds[n++];
 let p=Math.min(1,remain/ds[n]);
 if(stage!==n)setStage(n,p);else{progress=p;draw()}
 if(elapsedMs>=total){stop();setStage(4);return}
 timer=requestAnimationFrame(playbackFrame)
}
function setFocus(on){
 // Desktop keeps its original two-column layout; CSS activates the
 // viewport-sized decoder only at mobile breakpoints.
 $("analysisPanel").dataset.focus=String(!!on&&!!solution);
 resize();
}
$("closeFocus").addEventListener("click",()=>setFocus(false));
$("openFocus").addEventListener("click",()=>setFocus(true));
function play(){
 if(!solution)return;stop();elapsedMs=0;
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(4);setFocus(true);return}
 setStage(0,0);setFocus(true);$("pausePlayback").disabled=false;timer=requestAnimationFrame(playbackFrame)
}
$("pausePlayback").addEventListener("click",()=>{
 if(!solution||$("pausePlayback").disabled)return;
 if(paused){paused=false;lastFrame=null;$("pausePlayback").textContent="一時停止";timer=requestAnimationFrame(playbackFrame)}
 else{paused=true;if(timer!==null)cancelAnimationFrame(timer);timer=null;lastFrame=null;$("pausePlayback").textContent="再開";draw()}
});
$("skipPlayback").addEventListener("click",()=>{if(solution){stop();setStage(4);setFocus(true)}});
function replayTrace(){
 if(!solution)return;stop();
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setStage(0);return}
 let start=null;setStage(0,0);
 function frame(now){if(start===null)start=now;progress=Math.min(1,(now-start)/traceDuration());draw();if(progress<1)timer=requestAnimationFrame(frame);else{timer=null;setStage(0)}}
 timer=requestAnimationFrame(frame)
}
$("traceReplay").addEventListener("click",replayTrace);
$("play").addEventListener("click",play);document.querySelectorAll("[data-stage]").forEach(b=>b.addEventListener("click",()=>{stop();if(solution){setStage(+b.dataset.stage);if(+b.dataset.stage===4)setFocus(true)}}));
$("generate").addEventListener("click",()=>{try{$("encodeError").textContent="";let g=C.generate($("payload").value,$("type").value,$("classic").checked,$("splitSheets").checked,"direct");let b=C.pdf(g.pieces,$("cover").value,"",{language:$("coverLanguage").value,strict:!$("repeatCover").checked});load(b,false);generated=b;$("download").disabled=false;$("lastBtn").disabled=false;$("encodeError").textContent="";play()}catch(e){fail("encodeError",e)}});
$("download").addEventListener("click",()=>generated&&save(generated,"geocipher-research.pdf"));
async function selectFile(file){if(!file)return;try{if(file.size>60e6)throw Error("PDFは60 MB以下にしてください");selected=new Uint8Array(await file.arrayBuffer());$("filename").textContent=file.name+" / "+Math.ceil(file.size/1024)+" KB";$("decodeBtn").disabled=false;$("decodeError").textContent=""}catch(e){selected=null;$("decodeBtn").disabled=true;fail("decodeError",e)}}
$("file").addEventListener("change",e=>selectFile(e.target.files[0]));for(const e of ["dragenter","dragover"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.add("drag")});for(const e of ["dragleave","drop"])$("drop").addEventListener(e,x=>{x.preventDefault();$("drop").classList.remove("drag")});$("drop").addEventListener("drop",e=>selectFile(e.dataTransfer.files[0]));
$("decodeBtn").addEventListener("click",()=>{try{$("decodeError").textContent="";if(selected)load(selected)}catch(e){fail("decodeError",e)}});
$("lastBtn").addEventListener("click",()=>{try{if(generated)load(generated)}catch(e){fail("decodeError",e)}});
function demoPDF(){if(!demo){const g=C.generate("HELLO VIVANT","text",true,true,"direct");demo=C.pdf(g.pieces,"","THEORETICAL NOTES ON ENERGY SYSTEMS")}return demo}
$("demoDownload").addEventListener("click",()=>{try{save(demoPDF(),"research-notes-01.pdf")}catch(e){fail("demoError",e)}});$("demoRun").addEventListener("click",()=>{try{load(demoPDF())}catch(e){fail("demoError",e)}});
function renderResult(){let d=solution;$("resultBytes").textContent=d.bytes+" B";$("resultType").textContent=({text:"テキスト",url:"URL",program:"プログラム"})[d.type]||d.type.toUpperCase();$("resultCRC").textContent=d.crc.toUpperCase();$("resultMeta").textContent=(d.direct?"DIRECT 3D GEOMETRY / ":d.geometry?"3D REFERENCE / ":"")+d.type.toUpperCase()+" / "+d.bytes+" B / CRC32 "+d.crc;$("resultText").textContent=d.text;$("output").hidden=true;$("urlLink").hidden=true;$("urlLink").removeAttribute("href");if(d.type==="url"){try{let u=new URL(d.text);if(["https:","http:"].includes(u.protocol)){$("urlLink").href=u.href;$("urlLink").hidden=false}}catch{}}$("runCode").hidden=d.type!=="program"}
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
// Shared document-space rectangles: both the 2D outline and the first
// 3D frame use this exact layout, including legacy multi-piece pages.
function pageLayout(){
 if(!width||!height||!pageGroups.length)return [];
 const n=pageGroups.length,areaW=width-24,areaH=height-80;
 const cols=Math.max(1,Math.min(n,Math.ceil(Math.sqrt(n*areaW/Math.max(areaH,1))))),rows=Math.ceil(n/cols);
 const cell=Math.max(.1,Math.min(areaW/cols,areaH/rows)),pad=Math.min(5,cell*.09),x0=(width-cols*cell)/2,y0=34+(areaH-rows*cell)/2;
 return pageGroups.map((group,i)=>{
  const page=previews.get(group[0]),px=x0+(i%cols)*cell+pad,py=y0+Math.floor(i/cols)*cell+pad;
  const avail=cell-2*pad,sc=Math.min(avail/page.pageWidth,avail/page.pageHeight),pw=page.pageWidth*sc,ph=page.pageHeight*sc,x=px+(avail-pw)/2,y=py+(avail-ph)/2;
  return {page,x,y,pw,ph,sc,cell,items:group.map(m=>{const b=previews.get(m).box;return {m,x:x+b.x*sc,y:y+b.y*sc,w:b.w*sc,h:b.h*sc}})}
 })
}
function updateStatus(){
 const loaded=!!solution,complete=loaded&&stage===4&&progress>=1;
 const root=$("analysisPanel");
 root.dataset.state=complete?"complete":loaded?"working":"idle";
 $("openFocus").hidden=!loaded;
 $("skipPlayback").disabled=!loaded||complete;
 $("decodeState").textContent=complete?"解読成功":loaded?(paused?"一時停止":"解析・組み立て中"):"PDFを待機中";
 $("decodeHeading").textContent=complete?"データの復元が完了しました":loaded?["文書から形状を抽出","輪郭を3D化・6面を接合","立方体の外枠を組み立て","内部板を配置・接合","穴からデータを読み取り"][stage]:"図形から情報を復元する";
 const pct=loaded?Math.round((stage+progress)*20):0;
 $("decodeProgress").value=complete?100:pct;$("progressValue").textContent=(complete?100:pct)+"%";
 $("pieceCount").textContent=loaded?String(pieces.length):"—";
 $("holeCount").textContent=loaded?String(solution.holes+(solution.outerDataCount||0)):"—";
 $("verifyState").textContent=complete?"一致":"—";
 if(!loaded||stage===0){$("placedCount").textContent=loaded?"0 / "+solution.sheets.length:"—";$("waitingCount").textContent=loaded?String(solution.sheets.length):"—";$("meshCount").textContent="—"}
 for(const b of document.querySelectorAll("[data-stage]")){b.classList.toggle("done",loaded&&(complete||+b.dataset.stage<stage));b.setAttribute("aria-current",loaded&&+b.dataset.stage===stage?"step":"false")}
}
function draw(){
 updateStatus();
 const inModel=!!solution&&stage>0;
 canvas.hidden=inModel;modelCanvas.hidden=!inModel;$("modelStatus").hidden=!inModel;$("inventoryLabel").hidden=!inModel||stage===4;
 for(const id of ["shellMode","zoomIn","zoomOut"])$(id).disabled=!inModel||!renderer||stage===1;
 if(inModel){
  if(!renderer){$("modelStatus").textContent="3D描画を利用できません："+modelError+"。PDFの復号・OBJ保存は利用できます。";return}
  try{let frame=renderer.render(solution,stage,progress,yaw,pitch,zoom,opaque,stage===1?pageLayout().flatMap(g=>g.items.map(o=>({m:o.m,x:o.x/width,y:o.y/height,w:o.w/width,h:o.h/height}))):null);
   $("canvasLabel").textContent=frame.label;
   $("modelStatus").textContent=frame.detail;
   $("inventoryLabel").hidden=stage===4||frame.pageLayout;
   $("inventoryLabel").textContent="待機パーツ  "+frame.waiting+" / "+frame.total+" 板";
   $("placedCount").textContent=frame.placed+" / "+frame.total;
   $("waitingCount").textContent=String(frame.waiting);
   $("meshCount").textContent=String(frame.meshes);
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
 const elapsed=progress*traceDuration(),overview=elapsed>=traceMs;
 function maskPath(m,x,y,w,h){
  ctx.beginPath();
  for(const loop of getContours(m)){loop.forEach(([u,v],i)=>{let X=x+u*w/m.length,Y=y+v*h/m.length;if(i)ctx.lineTo(X,Y);else ctx.moveTo(X,Y)});ctx.closePath()}
 }
 if(!overview){
  const group=pageGroups[0],page=previews.get(group[0]),p=clamp(elapsed/traceMs);
  // Keep the first document large and stationary; trace once, then hold.
  const scale=Math.min((width-44)/page.pageWidth,(height-100)/page.pageHeight),pw=page.pageWidth*scale,ph=page.pageHeight*scale,x=(width-pw)/2,y=34;
  documentText(page,x,y,scale,scale);
  const trace=ease((p-.08)/.50),cut=ease((p-.70)/.17);
  for(const m of group){
   const v=previews.get(m),b=v.box,sx=x+b.x*scale,sy=y+b.y*scale,sw=b.w*scale,sh=b.h*scale;
   if(cut>0){
    ctx.save();ctx.globalAlpha=cut*.10;maskPath(m,sx,sy,sw,sh);ctx.fillStyle="#0c8a73";ctx.fill("evenodd");ctx.restore()
   }
   outline(m,sx,sy,sw,sh,"#087d72",trace,1.5,trace<1);
  }
  $("canvasLabel").textContent="DOCUMENT / FIRST PAGE";
  label("P."+String(page.page).padStart(3,"0")+" / "+pageGroups.length+" · "+(trace<1?"TRACING CONTOUR":"CONTOUR EXTRACTED"),width/2,height-33);
  label("REMAINING PAGES ARE PROCESSED TOGETHER",width/2,height-15);
  return
 }
 // One simultaneous reveal, in original PDF page order. All carrier pages
 // remain on screen. Dense documents use geometric thumbnails, not a
 // succession of hundreds of animated pages.
 const p=ease((elapsed-traceMs)/460),n=pageGroups.length;
 const flatten=ease((elapsed-traceMs-850)/650);
 ctx.save();ctx.globalAlpha=.2+.8*p;
 for(const g of pageLayout()){
  const {page,x,y,pw,ph,sc,cell}=g;
  ctx.save();ctx.globalAlpha*=1-flatten;ctx.fillStyle="#eff0ea";ctx.fillRect(x,y,pw,ph);
  if(cell>=76)documentText(page,x,y,sc,sc);ctx.restore();
  for(const o of g.items){
   const {m,x:sx,y:sy,w:sw,h:sh}=o;
   ctx.save();maskPath(m,sx,sy,sw,sh);ctx.fillStyle=C.isOuter(m)?"#5d899e":"#58a895";ctx.globalAlpha*=mix(cell>=76?.20:.78,1,flatten);ctx.fill("evenodd");ctx.restore();
   if(cell>=22)outline(m,sx,sy,sw,sh,C.isOuter(m)?"#436b80":"#287e6e",1,Math.max(.35,Math.min(.8,cell/55)));
  }
 }
 ctx.restore();
 $("canvasLabel").textContent="DOCUMENT / ALL PAGES";
 label(pageGroups.length+" / "+pageGroups.length+" PAGES · "+pieces.length+" PIECES",width/2,height-27);
 label(flatten>.6?"SAME POSITIONS → 3D MESHES":"ALL CONTOURS EXTRACTED TOGETHER",width/2,height-12);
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