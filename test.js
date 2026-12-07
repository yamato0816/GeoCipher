require("./core.js");
const assert=require("node:assert/strict");
const C=globalThis.GeoCipher;
let passed=0;
for(let i=0;i<24;i++){
 const classic=i%4===0,type=["text","url","program"][i%3];
 const payload=classic?"HELLO VIVANT":i%3===0?"こんにちは、幾何学の世界！".repeat(i+1):i%3===1?"https://example.com/"+"a".repeat(i*3):"PRINT hello\nADD 2 3\n".repeat(i+1);
 const g=C.generate(payload,type,classic),pdf=C.pdf(g.pieces,"A report (experimental) on geometry and energy. A new analysis of research.");
 const p=C.parsePDF(pdf),d=C.solve(p);
 assert.equal(p.length,g.pieces.length);assert.equal((new TextDecoder().decode(pdf).match(/\/Type \/Page\b/g)||[]).length,g.pieces.length);
 assert.equal(d.text,payload);assert.equal(d.type,type);assert.equal(d.holes,g.holes);assert.equal(d.faces.length,6);assert.equal(d.sheets.length,g.layers);passed++;
}
for(const payload of ["a","😀", "x".repeat(1591),"https://example.com/?a=1&b=2"]){
 const g=C.generate(payload,"text");assert.equal(C.solve(C.parsePDF(C.pdf(g.pieces))).text,payload);passed++;
}
assert.throws(()=>C.generate("x".repeat(14),"text",true));
assert.throws(()=>C.generate("x".repeat(1592),"text"));
assert.throws(()=>C.parsePDF(new Uint8Array([1,2,3])));
const p=C.generate("test","text").pieces;
assert.throws(()=>C.solve(p.slice(1)));
for(const cover of ["a","A short note. This document presents a comparison.","a verylongunbrokenwordwithmanyletters and a b c d e f g","Research (a) with backslash \\ and data."]){
 const g=C.generate("layout test");assert.equal(C.solve(C.parsePDF(C.pdf(g.pieces,cover))).text,"layout test");passed++;
}
console.log(passed+" roundtrip tests passed; invalid inputs rejected.");

 // Closed contour loops must represent exactly the occupied area.
 function checkContour(m){
  let area=0,count=0,expected=0,seen=new Set();
  for(const loop of C.contours(m)){
   assert.deepEqual(loop[0],loop.at(-1));
   for(let i=1;i<loop.length;i++){
    let [x,y]=loop[i-1],[u,v]=loop[i];
    area+=(x*v-y*u)/2;count++;
    let key=[String(loop[i-1]),String(loop[i])].sort().join("|");
    assert(!seen.has(key));seen.add(key);
   }
  }
  for(let y=0;y<m.length;y++)for(let x=0;x<m[y].length;x++)if(m[y][x])expected+=[m[y-1]?.[x],m[y+1]?.[x],m[y][x-1],m[y][x+1]].filter(v=>!v).length;
  assert.equal(count,expected);assert.equal(area,m.flat().filter(Boolean).length);
 }
 let outlineCount=0;
 for(let i=0;i<20;i++){
  let g=C.generate("HELLO VIVANT","text",true),doc=C.parseDocument(C.pdf(g.pieces));
  assert.equal(doc.previews.length,g.pieces.length);
  assert.equal(C.solve(doc.pieces).text,"HELLO VIVANT");
  doc.pieces.forEach(m=>{checkContour(m);outlineCount++});
 }
 for(let i=0;i<100;i++)checkContour(Array.from({length:8},()=>Array.from({length:8},()=>Math.random()>.5?1:0)));
 console.log(outlineCount+" generated contours and 100 random masks verified.");

for(let i=0;i<12;i++){
 const classic=i%3===0, g=C.generate(classic?"HELLO VIVANT":"日本語の復元テスト"+i,"text",classic),q=C.requirements(g.bytes,classic,"ja");
 assert.equal(q.slots,g.pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0));
 const pdf=C.pdf(g.pieces,"観測と理論の比較を行う。".repeat(Math.ceil(q.slots/11)+10),"研究資料",{language:"ja"});
 const doc=C.parseDocument(pdf);
 assert.equal(doc.pieces.length,q.pages);assert.equal(doc.previews[0].carrierFont,"F5");assert.equal(C.solve(doc.pieces).text,classic?"HELLO VIVANT":"日本語の復元テスト"+i);
}
assert.throws(()=>C.pdf(C.generate("a").pieces,"短文","研究資料",{language:"ja",strict:true}));
console.log("Japanese source documents and exact character requirements verified.");

for(const language of ["en","ja"]){
 const g=C.generate("HELLO VIVANT","text",true);
 const cover=language==="ja"?"研究資料。":"Research notes about observation and theory.";
 const doc=C.parseDocument(C.pdf(g.pieces,cover,"NEVER PRINT TITLE",{language}));
 assert.equal(C.solve(doc.pieces).text,"HELLO VIVANT");
 assert.equal(doc.previews.length,35);
 for(const v of doc.previews){
  assert.equal(v.rules.length,0);
  assert(v.runs.every(t=>t.font===v.carrierFont));
  assert(v.runs.every(t=>!t.text.includes("NEVER PRINT TITLE")));
  assert.equal(v.pageWidth,426);assert.equal(v.pageHeight,426);
  assert(v.box.x>=23.99&&v.box.y>=23.99);
  assert(Math.abs(2*v.box.x+v.box.w-426)<.02);
  assert(Math.abs(2*v.box.y+v.box.h-426)<.02);
 }
}
console.log("Body-only pages, uniform dimensions and centered margins verified.");

for(const language of ["en","ja"]){
 for(const classic of [false,true]){
  const g=C.generate("HELLO VIVANT","text",classic,true),req=C.requirements(g.bytes,classic,language,true);
  assert.equal(req.pages,g.pieces.length);assert.equal(req.cells,g.pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0));
  const doc=C.parseDocument(C.pdf(g.pieces,"","",{language})),result=C.solve(doc.pieces);
  assert.equal(result.text,"HELLO VIVANT");assert(result.sheets.every(s=>s.parts.length===4));
  const k=doc.pieces.findIndex(m=>m.length===17);
  assert.throws(()=>C.solve(doc.pieces.filter((m,i)=>i!==k)));
  assert.throws(()=>C.solve([...doc.pieces,doc.pieces[k]]));
  assert(doc.previews.every(p=>p.pageWidth===426&&p.pageHeight===426));
 }
}
console.log("Split internal sheet geometry, character counts and missing/duplicate rejection verified.");

for(const language of ["en","ja"])for(const split of [false,true]){
 const g=C.generate("paper size test","text",false,split),q=C.requirements(g.bytes,false,language,split);
 const cover=language==="ja"?"観測結果。".repeat(Math.ceil((q.slots+1000)/5)):"A".repeat(q.slots+1000);
 const pdf=C.pdf(g.pieces,cover,"",{language}),raw=new TextDecoder().decode(pdf),pages=[...raw.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
 assert(pages.length>q.pages);
 assert(pages.every(m=>m[1]==="426"&&m[2]==="426"));
 assert.equal(C.solve(C.parsePDF(pdf)).text,"paper size test");
}
console.log("Continuation pages use the same square paper size.");

for(const split of [false,true])for(const classic of [false,true])for(const language of ["en","ja"]){
 const payload=classic?"HELLO VIVANT":"幾何学の立体参照";
 const g=C.generate(payload,"text",classic,split,true),q=C.requirements(g.bytes,classic,language,split,true);
 assert.equal(q.cells,g.pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0));
 const doc=C.parseDocument(C.pdf(g.pieces,"","",{language})),d=C.solve(doc.pieces);
 assert.equal(doc.pieces.length,q.pages);assert.equal(d.text,payload);assert.equal(d.referenceCount,96);
 assert.equal(d.chain.links,g.layers+1);
 assert.equal(d.sheets[0].entry,d.chain.start);assert.equal(d.sheets.at(-1).exit,d.chain.end);
 assert(d.sheets.every((s,i)=>!i||d.sheets[i-1].exit===s.entry));
 assert.equal(new Set(d.readings.slice(0,72).map(r=>r.face+":"+r.referenceIndex)).size,Math.min(72,d.readings.length));
 assert.throws(()=>C.solve(doc.pieces.filter(m=>m.length!==18)));
 assert.throws(()=>C.solve(doc.pieces.slice(1)));
 assert.throws(()=>C.solve([...doc.pieces,doc.pieces[0]]));
 // Alter a reference hole but retain all matching seams. The payload must fail.
 let outer=doc.pieces.filter(m=>m.length===18),face=d.faces[2],hole=face.referenceHoles[0],tile=face.tiles[0];
 let damaged=doc.pieces.slice(),canonical=tile.mat.map(r=>r.slice()),[x,y]=hole,nx=x===4?5:4;
 assert.equal(canonical[y][x],0);assert.equal(canonical[y][nx],1);
 canonical[y][x]=1;canonical[y][nx]=0;
 damaged[doc.pieces.indexOf(outer[tile.id])]=C.rots(canonical)[(4-tile.rotation)%4];
 assert.throws(()=>C.solve(damaged));
}
console.log("v2: cube seams, internal chain, exterior reference dependence and legacy regression checks passed.");

for(const classic of [true,false])for(const split of [true,false])for(const language of ["en","ja"]){
 const payload=classic?"HELLO VIVANT":"外壁の穴と内部の突起";
 const g=C.generate(payload,"text",classic,split,"socket"),q=C.requirements(g.bytes,classic,language,split,"socket");
 assert.equal(q.cells,g.pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0));
 const doc=C.parseDocument(C.pdf(g.pieces,"","",{language})),d=C.solve(doc.pieces);
 assert.equal(d.text,payload);assert.equal(d.mounts.length,g.layers);assert.equal(d.referenceCount,96);
 assert(d.socket);assert(d.sheets.every((s,i)=>s.mount.column===d.mounts[i].column&&(!i||s.mount.column>d.mounts[i-1].column)));
 assert.equal(d.faces[0].socketHoles.length,4*g.layers);
 assert.equal(d.faces[1].socketHoles.length,2*g.layers);
 assert.throws(()=>C.solve(doc.pieces.filter(m=>!C.isOuter(m))));
 assert.throws(()=>C.solve(doc.pieces.filter(C.isOuter)));
 assert.throws(()=>C.solve(doc.pieces.slice(1)));
 assert.throws(()=>C.solve([...doc.pieces,doc.pieces[0]]));
 const outer=doc.pieces.filter(C.isOuter),f=d.faces[0],h=f.socketHoles[0],half=d.grid/2,k=(h.x>half?1:0)+(h.y>half?2:0),tile=f.tiles[k];
 const x=h.x-(k&1)*half,y=h.y-(k>>1)*half,canonical=tile.mat.map(r=>r.slice()),damaged=doc.pieces.slice();
 assert.equal(canonical[y][x],0);canonical[y][x]=1;
 damaged[doc.pieces.indexOf(outer[tile.id])]=C.rots(canonical)[(4-tile.rotation)%4];
 assert.throws(()=>C.solve(damaged));
}
console.log("v3: opposite wall sockets and asymmetric tab matching verified.");

require("./model3d.js");
const M=globalThis.GeoModel3D;
for(const split of [true,false])for(const language of ["en","ja"])for(const payload of ["a","HELLO VIVANT","外枠にも情報を置く"]){
 const classic=C.utf8(payload).length<=13;
 const g=C.generate(payload,"text",classic,split,"direct"),q=C.requirements(g.bytes,classic,language,split,"direct");
 assert.equal(q.cells,g.pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0));
 const d=C.solve(C.parsePDF(C.pdf(g.pieces,"","",{language})));
 assert.equal(d.text,payload);assert(d.direct);assert.equal(d.referenceCount,0);assert.equal(d.outerDataCount,12);
 assert(d.readings.every(r=>r.value===r.position));
 const completed=M.scene(d,4,1,{opaque:true,exporting:true});
 assert.equal(completed.objects.length,24+g.layers);
 assert(completed.objects.every(o=>o.model.every(Number.isFinite)));
 if(payload==="HELLO VIVANT"){const obj=M.obj(d);assert.equal((obj.match(/^o /gm)||[]).length,35);assert(obj.includes("\nf "))}
}
const ringMesh=M.meshData([[1,1,1],[1,0,1],[1,1,1]]);
assert.equal(ringMesh.length%18,0);
assert.equal(ringMesh.length/18,32);
console.log("v4: direct surface/interior payload, 3D mesh and OBJ export verified.");

{
 const d=C.solve(C.generate("HELLO VIVANT","text",true,true,"direct").pieces);
 for(let stage=1;stage<=4;stage++)for(const p of [0,.1,.3,.5,.7,.9,1]){
  const sc=M.scene(d,stage,p);
  assert.equal(sc.objects.filter(o=>/^sheet_\d{3}$/.test(o.name)).length+sc.waiting.length,d.sheets.length);
  assert(sc.objects.every(o=>o.model.every(Number.isFinite)));
 }
 const sc=M.scene(d,4,1);
 assert.equal(sc.objects.filter(o=>o.name==="hole_light").length,56);
 assert.equal(M.scene(d,4,1,{opaque:true,exporting:true}).objects.length,35);
 assert(!M.obj(d).includes("hole_light"));
 console.log("v4.2: persistent inventory, emissive apertures, export isolation verified.");
}

{
 const g=C.generate("HELLO VIVANT","text",true,true,"direct"),d=C.solve(g.pieces),source=g.pieces.map((m,i)=>({m,x:.02+(i%10)*.095,y:.08+Math.floor(i/10)*.1,w:.075,h:.08}));
 const sc=M.pageScene(d,source,0,1.2);
 assert.equal(sc.objects.length,g.pieces.length);
 for(let i=0;i<source.length;i++){
  const o=source[i],a=M.point(sc.objects[i].model,[0,0,0]),b=M.point(sc.objects[i].model,[o.m.length,o.m.length,0]);
  assert(Math.abs(a[0]-(o.x-.5)*2*1.2)<1e-8&&Math.abs(a[1]+(o.y-.5)*2)<1e-8);
  assert(Math.abs(b[0]-(o.x+o.w-.5)*2*1.2)<1e-8&&Math.abs(b[1]+(o.y+o.h-.5)*2)<1e-8);
 }
 for(const p of [.1,.25,.4,.55,.8,1])assert.equal(M.pageScene(d,source,p,1.2).objects.length,g.pieces.length);
 console.log("v4.3: exact page-to-mesh position continuity verified.");
}

{
 const d=C.solve(C.generate("HELLO VIVANT","text",true,true,"direct").pieces);
 for(let stage=1;stage<=4;stage++)for(const p of [0,.3,.55,.79,.8,.81,.88,.96,1]){
  const sc=M.scene(d,stage,p),count=sc.objects.filter(o=>o.name==="hole_light").length;
  if(stage<4||p<=.8){assert.equal(count,0);assert.equal(sc.glow,0)}
  else{assert.equal(count,56);assert(sc.glow>0)}
 }
 assert.equal(M.scene(d,4,1).glow,1);
 for(const aspect of [.55,.82,1.4,2])for(const yaw of [-6,-1,0,1,3,6])for(const pitch of [-1.45,-.3,0,.45,1.45])for(const zoom of [.55,1,2.5])for(const open of [true,false]){
  const cam=M.orbitCamera("cube",aspect,yaw,pitch,zoom,open),v=cam.vp;
  assert.deepEqual(cam.target,[0,0,0]);
  assert(Math.abs(v[12]/v[15])<1e-10&&Math.abs(v[13]/v[15])<1e-10);
  assert(Math.abs(Math.hypot(...cam.eye)-cam.dist)<1e-8);
 }
 console.log("v4.4: final-only illumination and centered orbit verified.");
}
