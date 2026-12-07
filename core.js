// GeoCipher v1.1 — geometry-only document codec
globalThis.GeoCipher = (function coreFactory(){
const N=30,T=16,P=18,MAX=128,types=["text","url","program"];
const fail=s=>{throw Error(s)},mat=(n,v=0)=>Array.from({length:n},()=>Array(n).fill(v)),rot=m=>m[0].map((_,x)=>m.map(r=>r[x]).reverse()),rots=m=>[m,rot(m),rot(rot(m)),rot(rot(rot(m)))];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const utf8=s=>Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0)),ascii=a=>{let s="";for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.slice(i,i+8192));return s},unutf8=a=>decodeURIComponent(escape(ascii(a)));
function crc(a){let c=-1;for(let b of a){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^-1)>>>0}
function packet(s,t){let b=utf8(s),k=types.indexOf(t);if(k<0||!b.length||b.length>1591)fail("データは1〜1591 UTF-8バイトです");let a=new Uint8Array(b.length+9),v=new DataView(a.buffer);a.set([71,67,16+k]);v.setUint16(3,b.length);v.setUint32(5,crc(b));a.set(b,9);return a}
function unpack(a){if(a.length<9||a[0]!==71||a[1]!==67||a[2]<16||a[2]>18)fail("識別子が不正です");let v=new DataView(a.buffer,a.byteOffset,a.byteLength),n=v.getUint16(3),b=a.slice(9,9+n);if(!n||b.length!==n||crc(b)!==v.getUint32(5))fail("データ長またはCRCが不正です");return{type:types[a[2]-16],text:unutf8(b),bytes:n,crc:v.getUint32(5).toString(16).padStart(8,"0")}}
function xy(s,p,out){return s===0?[p,out?0:1]:s===1?[out?17:16,p]:s===2?[p,out?17:16]:[out?0:1,p]}
function seam(m,s,k){for(let i=0;i<12;i++)if(Math.abs(k)&(1<<i)){let[x,y]=xy(s,i+3,k>0);m[y][x]=k>0?1:0}}
function edges(m){return [0,1,2,3].map(s=>{let a=0,b=0;for(let i=0;i<12;i++){let[x,y]=xy(s,i+3,true),[u,v]=xy(s,i+3,false);if(m[y][x])a|=1<<i;if(!m[v][u])b|=1<<i}if(a&&b)fail("接合部が不正です");return a||-b})}
function marker(m){if(m[4][4]||m[4][5]||m[5][4])return -1;let a=[];for(let i=0;i<6;i++)if(!m[8][5+i])a.push(i);return a.length===1?a[0]:-1}
function outer(){let keys=[];for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)for(let c=b+1;c<12;c++)keys.push((1<<a)|(1<<b)|(1<<c));keys=shuffle(keys);let out=[];for(let f=0;f<6;f++){let[a,b,c,d]=keys.slice(f*4,f*4+4),e=[[0,a,b,0],[0,0,c,-a],[-b,d,0,0],[-c,0,0,-d]];for(let q=0;q<4;q++){let m=mat(P);for(let y=1;y<=16;y++)for(let x=1;x<=16;x++)m[y][x]=1;e[q].forEach((k,s)=>{if(k)seam(m,s,k)});if(q===0){m[4][4]=m[4][5]=m[5][4]=0;m[8][5+f]=0}out.push(m)}}return out}
const groups=c=>c?[[1,1],[3,1],[1,3],[3,3]]:Array.from({length:25},(_,i)=>[i%5,Math.floor(i/5)]);
function sheet(index,c,vs){let m=mat(N,1);m[0][1]=m[0][2]=m[0][4]=0;for(let i=0;i<7;i++)if(index&(1<<i))m[0][7+i]=0;if(c)m[0][16]=0;groups(c).forEach(([x,y],i)=>{let n=vs[i]||0;m[3+y*5+(n>>2)][3+x*5+(n&3)]=0});return m}
// v1.6: each internal sheet can be represented by four smaller text shapes.
 // The visible top tab carries the layer and quadrant. It is a registration
 // key only; the underlying 15x15 data region is retained unchanged.
 function quarter(index,q,m){
  let a=mat(17),code=index*4+q;
  a[0][2]=a[0][16]=1;
  for(let bit=0;bit<9;bit++)a[0][4+bit]=(code>>bit)&1;
  for(let x=2;x<17;x++)a[1][x]=1;
  for(let y=0;y<15;y++)for(let x=0;x<15;x++)a[y+2][x+2]=m[y+15*(q>>1)][x+15*(q&1)];
  return a;
 }
 function readQuarter(m){
  const variants=rots(m),ok=variants.map((a,rotation)=>({a,rotation})).filter(({a})=>
   a.every(row=>!row[0]&&!row[1])&&a[0][2]&&a[0][16]&&a[1].slice(2).every(Boolean)&&
   [3,13,14,15].every(x=>!a[0][x]));
  if(ok.length!==1)fail("分割ピースの位置キーが不正です");
  let {a,rotation}=ok[0],code=0;
  for(let bit=0;bit<9;bit++)code|=a[0][4+bit]<<bit;
  return {index:code>>2,q:code&3,rotation,source:m,mat:a,body:a.slice(2).map(r=>r.slice(2))};
 }
 function joinQuarters(pieces){
  const groups=new Map();
  for(const m of pieces){
   let t=readQuarter(m);
   if(!groups.has(t.index))groups.set(t.index,Array(4).fill(null));
   let a=groups.get(t.index);
   if(a[t.q])fail("分割ピースが重複しています");
   a[t.q]=t;
  }
  return [...groups].map(([index,parts])=>{
   if(parts.some(p=>!p))fail("内部の板 "+(index+1)+" に必要な4枚が揃っていません");
   let m=mat(30);
   for(let q=0;q<4;q++)for(let y=0;y<15;y++)for(let x=0;x<15;x++)m[y+15*(q>>1)][x+15*(q&1)]=parts[q].body[y][x];
   let sheet=readSheet(m);
   if(sheet.index!==index||sheet.mat!==m)fail("分割キーと元の板の方向・番号が一致しません");
   return {...sheet,parts};
  });
 }
 function generate(s,t="text",classic=false,split=false,geometry=false){if(geometry==="direct")return generateSocket(s,t,classic,split,true);if(geometry==="socket")return generateSocket(s,t,classic,split);if(geometry)return generateV2(s,t,classic,split);let p=packet(s,t),ns=Array.from(p).flatMap(b=>[b>>4,b&15]),g=classic?4:25,count=classic?11:Math.ceil(ns.length/g);if(ns.length>count*g||count>MAX)fail(classic?"44穴モードは最大13バイトです":"容量上限です");let pieces=outer();for(let i=0;i<count;i++){let m=sheet(i,classic,ns.slice(i*g,i*g+g));if(split)for(let q=0;q<4;q++)pieces.push(quarter(i,q,m));else pieces.push(m)}return{pieces:shuffle(pieces.map(m=>rots(m)[Math.floor(Math.random()*4)])),bytes:p.length-9,layers:count,holes:count*g,classic}}
function solveFaces(tiles){if(tiles.length!==24)fail("外枠は24枚必要です");let vv=tiles.flatMap((m,id)=>rots(m).map(mat=>({id,mat,e:edges(mat),f:marker(mat)}))),used=new Set(),faces=[];
for(let f=0;f<6;f++){let ss=[];for(let a of vv.filter(p=>p.f===f&&!used.has(p.id)&&!p.e[0]&&!p.e[3]&&p.e[1]>0&&p.e[2]>0))for(let b of vv.filter(p=>!used.has(p.id)&&p.id!==a.id&&!p.e[0]&&!p.e[1]&&p.e[3]===-a.e[1]&&p.e[2]>0))for(let c of vv.filter(p=>!used.has(p.id)&&![a.id,b.id].includes(p.id)&&!p.e[2]&&!p.e[3]&&p.e[0]===-a.e[2]&&p.e[1]>0))for(let d of vv.filter(p=>!used.has(p.id)&&![a.id,b.id,c.id].includes(p.id)&&!p.e[1]&&!p.e[2]&&p.e[0]===-b.e[2]&&p.e[3]===-c.e[1])){let m=mat(32),ok=true;[a,b,c,d].forEach((p,q)=>p.mat.forEach((r,y)=>r.forEach((v,x)=>{if(!v)return;let X=x-1+(q%2)*16,Y=y-1+(q>>1)*16;if(X<0||X>=32||Y<0||Y>=32||m[Y][X])ok=false;else m[Y][X]=1})));if(ok&&m.flat().filter(v=>!v).length===4)ss.push({face:f,mat:m,tiles:[a,b,c,d]})}if(ss.length!==1)fail("面"+(f+1)+"の接合が一意ではありません ("+ss.length+")");let s=ss[0];s.tiles.forEach(p=>used.add(p.id));faces.push(s)}return faces}
function readSheet(m){let a=rots(m).filter(r=>!r[0][1]&&!r[0][2]&&!r[0][4]&&r[29].every(Boolean)&&r.every(row=>row[0]&&row[29]));if(a.length!==1)fail("内部ピースの向きが不明です");m=a[0];let index=0;for(let i=0;i<7;i++)if(!m[0][7+i])index|=1<<i;let classic=!m[0][16],values=[],holes=[],expected=sheet(index,classic,[]);for(let[gx,gy]of groups(classic)){let found=[];for(let n=0;n<16;n++){let x=3+gx*5+(n&3),y=3+gy*5+(n>>2);if(!m[y][x])found.push(n);expected[y][x]=1}if(found.length!==1)fail("空洞が破損しています");let n=found[0],x=3+gx*5+(n&3),y=3+gy*5+(n>>2);expected[y][x]=0;values.push(n);holes.push([x,y])}if(expected.some((r,y)=>r.some((v,x)=>v!==m[y][x])))fail("規格外の空白があります");return{index,classic,values,holes,mat:m}}
function solve(pieces){if(pieces.some(m=>[22,24,42,44,64,84].includes(m.length)))return solveSocket(pieces);if(pieces.some(m=>m.length===20||m.length===38))return solveV2(pieces);let faces=solveFaces(pieces.filter(m=>m.length===18)),sheets=[...pieces.filter(m=>m.length===30).map(readSheet),...joinQuarters(pieces.filter(m=>m.length===17))].sort((a,b)=>a.index-b.index);if(!sheets.length||sheets.some((s,i)=>s.index!==i||s.classic!==sheets[0].classic)||sheets[0].classic&&sheets.length!==11)fail("内部ピースの順序が不正です");let n=sheets.flatMap(s=>s.values),a=Uint8Array.from(Array.from({length:Math.floor(n.length/2)},(_,i)=>n[i*2]*16+n[i*2+1]));return{faces,sheets,holes:sheets.reduce((n,s)=>n+s.holes.length,0),...unpack(a)}}

// v2 geometric assembly. Profiles are never interpreted as ordinal IDs.
// They are compared as complementary, oriented boundary shapes.
const pop=k=>Math.abs(k).toString(2).replace(/0/g,"").length;
function rev(k){let n=Math.abs(k),r=0;for(let i=0;i<12;i++)r=(r<<1)|((n>>i)&1);return Math.sign(k)*r}
function profilePool(weights){
 let keys=[];for(let i=1;i<4096;i++)if(weights.includes(pop(i))&&i<rev(i))keys.push(i);
 return shuffle(keys);
}
const take=(p)=>{if(!p.length)fail("接合形状が不足しています");return p.pop()};
const pointMaps=[(u,v)=>[u,v,1],(u,v)=>[-u,v,-1],(u,v)=>[-1,v,u],(u,v)=>[1,v,-u],(u,v)=>[u,-1,v],(u,v)=>[u,1,-v]];
const sidePoints=[[-1,-1,1,-1],[1,-1,1,1],[-1,1,1,1],[-1,-1,-1,1]];
function cubePairs(){
 let map=new Map(),pairs=[];
 for(let f=0;f<6;f++)for(let e=0;e<4;e++){
  let [x,y,u,v]=sidePoints[e],a=pointMaps[f](x,y).join(","),b=pointMaps[f](u,v).join(","),key=[a,b].sort().join("|"),side={f,e,a,b};
  if(map.has(key)){let other=map.get(key);pairs.push({a:other,b:side,reverse:other.a===side.b})}else map.set(key,side);
 }return pairs
}
const cubeLinks=cubePairs();
const flipProfile=p=>[-rev(p[1]),-rev(p[0])];
const oppositeProfile=p=>p.map(k=>-k);
const mate=(p,reverse)=>reverse?flipProfile(p):oppositeProfile(p);
const same=(a,b)=>a.every((v,i)=>v===b[i]);
function sideProfiles(tiles){return [[tiles[0].e[0],tiles[1].e[0]],[tiles[1].e[1],tiles[3].e[1]],[tiles[2].e[2],tiles[3].e[2]],[tiles[0].e[3],tiles[2].e[3]]]}
function boundaryCell(n,s,p,out){return s===0?[p,out?0:1]:s===1?[out?n-1:n-2,p]:s===2?[p,out?n-1:n-2]:[out?0:1,p]}
const profileOffset=n=>[22,24,42,44,64,84].includes(n)?(n-12)/2:3;
function putProfile(m,s,k){for(let i=0;i<12;i++)if(Math.abs(k)&(1<<i)){let [x,y]=boundaryCell(m.length,s,i+profileOffset(m.length),k>0);m[y][x]=k>0?1:0}}
function getProfiles(m){return [0,1,2,3].map(s=>{
 let a=0,b=0;for(let i=0;i<12;i++){let p=i+profileOffset(m.length),[x,y]=boundaryCell(m.length,s,p,true),[u,v]=boundaryCell(m.length,s,p,false);if(m[y][x])a|=1<<i;if(!m[v][u])b|=1<<i}
 if(a&&b)return null;return a||-b;
})}
function tileSet(base,inner,outerSides){
 const n=base.length/2+2,[a,b,c,d]=inner,profiles=[
 [outerSides[0][0],a,b,outerSides[3][0]],
 [outerSides[0][1],outerSides[1][0],c,-a],
 [-b,d,outerSides[2][0],outerSides[3][1]],
 [-c,outerSides[1][1],outerSides[2][1],-d]];
 return profiles.map((ee,q)=>{
  let m=mat(n),h=n-2;
  for(let y=0;y<h;y++)for(let x=0;x<h;x++)m[y+1][x+1]=base[y+(q>>1)*h][x+(q&1)*h];
  ee.forEach((k,e)=>putProfile(m,e,k));return m
 })
}
function assembleTiles(ts){
 let h=ts[0].mat.length-2,m=mat(2*h+2);
 for(let q=0;q<4;q++)for(let y=0;y<h+2;y++)for(let x=0;x<h+2;x++)if(ts[q].mat[y][x]){
  let X=x+(q&1)*h,Y=y+(q>>1)*h;if(m[Y][X])fail("接合部が重なっています");m[Y][X]=1
 }return m
}
// Match four corners by complementary seam contours. Each profile is unique
// up to reversal, and the distinction between seam and exterior is geometric.
function groupTiles(input,kind){
 const planar=k=>k!==null&&k!==0&&(kind!=="sheet"?pop(k)===3:pop(k)>=3&&pop(k)<=5);
 const ext=k=>k!==null&&!planar(k);
 const vv=input.flatMap((m,id)=>rots(m).map((a,rotation)=>({id,source:m,mat:a,rotation,e:getProfiles(a)}))).filter(t=>t.e.every(k=>k!==null));
 const lists=[new Map(),new Map(),new Map()];
 const add=(map,key,t)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(t)};
 const starts=[];
 for(const t of vv){let [a,b,c,d]=t.e;
  if(ext(a)&&ext(d)&&planar(b)&&b>0&&planar(c)&&c>0)starts.push(t);
  if(ext(a)&&ext(b)&&planar(c)&&c>0&&planar(d)&&d<0)add(lists[0],d,t);
  if(planar(a)&&a<0&&planar(b)&&b>0&&ext(c)&&ext(d))add(lists[1],a,t);
  if(planar(a)&&a<0&&ext(b)&&ext(c)&&planar(d)&&d<0)add(lists[2],a+","+d,t);
 }
 const used=new Set(),out=[];
 for(const a of starts){if(used.has(a.id))continue;let matches=[];
  for(const b of lists[0].get(-a.e[1])||[])for(const c of lists[1].get(-a.e[2])||[])for(const d of lists[2].get(-b.e[2]+","+(-c.e[1]))||[]){
   let ts=[a,b,c,d];if(new Set(ts.map(t=>t.id)).size!==4||ts.some(t=>used.has(t.id)))continue;
   let m;try{m=assembleTiles(ts)}catch{continue}
   let sides=sideProfiles(ts);
   if(kind==="face"){
    let refs;try{refs=faceReference(m)}catch{continue}
    let expected=tileSet(faceBody(refs),[a.e[1],a.e[2],b.e[2],c.e[1]],sides);
    if(ts.some((t,q)=>t.mat.some((row,y)=>row.some((v,x)=>v!==expected[q][y][x]))))continue;
   }
   matches.push({tiles:ts,mat:m,sides});
  }
  if(matches.length!==1)fail("平面の接合候補が一意ではありません ("+matches.length+")");
  let f=matches[0];f.tiles.forEach(t=>used.add(t.id));out.push(f)
 }
 if(used.size!==input.length)fail("組み立てられないピースがあります");
 return out
}
function rotateFace(f){
 let ts=Array(4);for(let q=0;q<4;q++){let t=f.tiles[q],r=rot(t.mat);ts[(q&1)*2+1-(q>>1)]={...t,mat:r,rotation:(t.rotation+1)%4,e:getProfiles(r)}}
 return {...f,tiles:ts,mat:rot(f.mat),sides:sideProfiles(ts)}
}
// Every face supplies a visible 4x4 array of reference apertures.
const faceGroups=Array.from({length:16},(_,i)=>[[3,9,19,25][i%4],[3,9,19,25][i>>2]]);
function faceBody(values){
 let m=mat(32,1);
 faceGroups.forEach(([x,y],i)=>{let n=values[i];m[y+(n>>2)][x+(n&3)]=0});return m
}
function faceReference(m){
 return faceGroups.map(([x,y])=>{
  let a=[];for(let k=0;k<16;k++)if(!m[y+1+(k>>2)][x+1+(k&3)])a.push(k);
  if(a.length!==1)fail("外枠の基準空洞が破損しています");return a[0]
 })
}
function randomReferences(){
 let a=new Uint8Array(96);
 if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(a);
 else for(let i=0;i<a.length;i++)a[i]=Math.floor(Math.random()*256);
 return Array.from({length:6},(_,i)=>Array.from(a.slice(i*16,i*16+16),n=>n&15))
}
// Read the actual reference position on the assembled cube in opposing
// axis pairs (-X,+X,-Y,+Y,-Z,+Z), in row-major order on each face.
// The first 12 positions of every face are NEVER reused. Later symbols
// use the last four positions cyclically, without revealing the early ones.
const axisFaces=[2,3,4,5,1,0];
function referenceAt(refs,i){
 let row=Math.floor(i/6);if(row>=12)row=12+(row-12)%4;
 return refs[axisFaces[i%6]][row]
}
function offsetHole(value,reference,sign){
 return (((value>>2)+sign*(reference>>2)+4)%4)*4+((value&3)+sign*(reference&3)+4)%4
}
function makeCube(socketBodies=null){
 let sides=Array.from({length:6},()=>Array.from({length:4},()=>[0,0]));
 const planar=profilePool([3]),regular=profilePool([4]),lid=profilePool([5]),start=take(profilePool([7])),end=take(profilePool([8]));
 for(const link of cubeLinks){
  let {a,b,reverse}=link,from=a,to=b;
  if(b.f===4||b.f===5&&a.f!==4){from=b;to=a}
  let pool=from.f===4?lid:regular,p=[take(pool),take(pool)];
  if(from.f===4&&from.e===0)p[0]=start;
  if(from.f===5&&from.e===0)p[0]=-end;
  sides[from.f][from.e]=p;sides[to.f][to.e]=mate(p,reverse)
 }
 let refs=randomReferences(),tiles=[];for(let f=0;f<6;f++)tiles.push(...tileSet(socketBodies?socketBodies[f]:faceBody(refs[f]),Array.from({length:4},()=>take(planar)),sides[f]));
 return {tiles,start,end,refs}
}
function solveCube(tiles,socket=false){
 let faces=groupTiles(tiles,socket?"socketFace":"face");
 if(faces.length!==6)fail("6面が必要です");
 let variants=faces.map((f,id)=>{let a={...f,id},v=[a];for(let i=1;i<4;i++)v.push(rotateFace(v[i-1]));return v}).flat();
 const lid=v=>v.sides.flat().every(k=>[5,7].includes(pop(k)))&&pop(v.sides[0][0])===7&&v.sides[0][0]>0;
 let slots=Array(6).fill(null),used=new Set(),answers=[],order=[4,0,1,2,3,5];
 function search(i){
  if(i===6){answers.push(slots.slice());return}
  let f=order[i];
  for(const v of variants){if(used.has(v.id)||f===4&&!lid(v))continue;
   let ok=cubeLinks.every(({a,b,reverse})=>{
    if(a.f===f&&slots[b.f])return same(mate(v.sides[a.e],reverse),slots[b.f].sides[b.e]);
    if(b.f===f&&slots[a.f])return same(mate(slots[a.f].sides[a.e],reverse),v.sides[b.e]);
    return true
   });if(!ok)continue;
   slots[f]=v;used.add(v.id);search(i+1);used.delete(v.id);slots[f]=null;
   if(answers.length>1)return;
  }
 }
 search(0);if(answers.length!==1)fail("立方体の辺が一意に接合しません ("+answers.length+")");
 let result=answers[0].map((f,i)=>({...f,face:i}));
 let start=result[4].sides[0][0],end=-result[5].sides[0][0];
 if(pop(start)!==7||pop(end)!==8||end<0)fail("蓋と底の接合形状が不正です");
 if(socket)return {faces:result,start,end};
 let refs=result.map(f=>faceReference(f.mat));
 return {faces:result.map((f,i)=>({...f,references:refs[i],referenceHoles:faceGroups.map(([x,y],j)=>[x+1+(refs[i][j]&3),y+1+(refs[i][j]>>2)])})),start,end,refs}
}
const v2Groups=classic=>classic?[[7,7],[25,7],[7,25],[25,25]]:Array.from({length:25},(_,i)=>{let x=i%6,y=Math.floor(i/6);return [2+5*(x%3)+18*(x>=3),2+5*(y%3)+18*(y>=3)]});
function sheetBody(classic,values){let m=mat(36,1);v2Groups(classic).forEach(([x,y],i)=>{let n=values[i]||0;m[y+(n>>2)][x+(n&3)]=0});return m}
function makeSheetV2(body,entry,exit,split,planar){
 let sides=[[-entry,0],[0,0],[exit,0],[0,0]];
 if(split)return tileSet(body,Array.from({length:4},()=>take(planar)),sides);
 let m=mat(38);for(let y=0;y<36;y++)for(let x=0;x<36;x++)m[y+1][x+1]=body[y][x];
 putProfile(m,0,-entry);putProfile(m,2,exit);return [m]
}
function generateV2(s,t="text",classic=false,split=true){
 let p=packet(s,t),ns=Array.from(p).flatMap(b=>[b>>4,b&15]),g=classic?4:25,count=classic?11:Math.ceil(ns.length/g);
 if(ns.length>count*g||count>MAX)fail("容量上限です");
 let cube=makeCube(),pieces=cube.tiles.slice(),chain=profilePool([6]),planar=profilePool([3,4,5]),entry=cube.start;
 for(let i=0;i<count;i++){let exit=i===count-1?cube.end:take(chain);
  let encoded=Array.from({length:g},(_,j)=>offsetHole(ns[i*g+j]||0,referenceAt(cube.refs,i*g+j),1));
  pieces.push(...makeSheetV2(sheetBody(classic,encoded),entry,exit,split,planar));entry=exit}
 return{pieces:shuffle(pieces.map(m=>rots(m)[Math.floor(Math.random()*4)])),bytes:p.length-9,layers:count,holes:count*g,classic,geometry:true}
}
function readSheetV2(m){
 // A geometric chain has one complementary socket on top and one tab
 // below. Try every rotation and verify the rest of the border and holes.
 let candidates=[];
 for(const a of rots(m)){
  let [entry,b,exit,d]=getProfiles(a);
  if(!(entry<0&&exit>0&&[6,7].includes(pop(entry))&&[6,8].includes(pop(exit))&&b===0&&d===0))continue;
  let body=a.slice(1,37).map(r=>r.slice(1,37));
  // Restore the socket to a solid edge before testing the hole lattice.
  for(let i=0;i<12;i++)if((-entry)&(1<<i))body[0][i+2]=1;
  let valid=[];
  for(const classic of [true,false]){
   let expected=mat(36,1),values=[],holes=[],ok=true;
   for(let [x,y] of v2Groups(classic)){let found=[];for(let i=0;i<16;i++)if(!body[y+(i>>2)][x+(i&3)])found.push(i);
    if(found.length!==1){ok=false;break}let n=found[0],X=x+(n&3),Y=y+(n>>2);values.push(n);holes.push([X+1,Y+1]);expected[Y][X]=0
   }
   if(ok&&expected.every((r,y)=>r.every((v,x)=>v===body[y][x])))valid.push({classic,values,holes})
  }
  if(valid.length!==1)continue;
  let canonical=mat(38);for(let y=0;y<36;y++)for(let x=0;x<36;x++)canonical[y+1][x+1]=body[y][x];putProfile(canonical,0,entry);putProfile(canonical,2,exit);
  if(!canonical.every((r,y)=>r.every((v,x)=>v===a[y][x])))continue;
  candidates.push({...valid[0],mat:a,entry:-entry,exit});
 }
 if(candidates.length!==1)fail("内部板の輪郭・空洞が不正です ("+candidates.length+")");
 return candidates[0]
}
function solveV2(pieces){
 if(pieces.some(m=>![18,20,38].includes(m.length)))fail("異なる規格のピースが混在しています");
 let cube=solveCube(pieces.filter(m=>m.length===18)),raw=pieces.filter(m=>m.length===38).map(readSheetV2);
 let divided=pieces.filter(m=>m.length===20);
 for(let f of groupTiles(divided,"sheet")){
  let sh=readSheetV2(f.mat);
  let turns=0;while(!f.mat.every((r,y)=>r.every((v,x)=>v===sh.mat[y][x]))){if(turns++>=3)fail("内部板の回転を復元できません");f=rotateFace(f)}
  raw.push({...sh,parts:f.tiles.map((t,q)=>({...t,q}))})
 }
 let byEntry=new Map();for(let sh of raw){if(byEntry.has(sh.entry))fail("内部板の接合が分岐しています");byEntry.set(sh.entry,sh)}
 let sheets=[],key=cube.start;
 while(byEntry.has(key)){let sh=byEntry.get(key);byEntry.delete(key);sheets.push({...sh,index:sheets.length});key=sh.exit}
 if(byEntry.size||key!==cube.end||!sheets.length||sheets.some(sh=>sh.classic!==sheets[0].classic)||sheets[0].classic&&sheets.length!==11)fail("内部板が蓋から底まで連続して接合しません");
 let encoded=sheets.flatMap(sh=>sh.values),n=encoded.map((value,i)=>offsetHole(value,referenceAt(cube.refs,i),-1)),a=Uint8Array.from(Array.from({length:Math.floor(n.length/2)},(_,i)=>n[i*2]*16+n[i*2+1]));
 return {faces:cube.faces,sheets,holes:n.length,referenceCount:96,geometry:true,chain:{start:cube.start,end:cube.end,links:sheets.length+1},readings:encoded.map((value,i)=>({face:axisFaces[i%6],referenceIndex:Math.floor(i/6)<12?Math.floor(i/6):12+(Math.floor(i/6)-12)%4,reference:referenceAt(cube.refs,i),position:value,value:n[i]})),...unpack(a)}
}


// v3: actual tabs match apertures on two opposite cube walls.
const socketOuterSizes=[24,44,64,84],isOuter=m=>m.length===18||socketOuterSizes.includes(m.length);
const socketK=count=>Math.ceil((count+24)/40),socketN=k=>40*k+4;
const socketRefs=N=>Array.from({length:16},(_,i)=>[[3,8,N-12,N-7][i%4],[3,8,N-12,N-7][i>>2]]);
function slotColumns(N,count){
 const reserved=new Set(socketRefs(N).flatMap(([x])=>[x,x+1,x+2,x+3]));
 const available=Array.from({length:N},(_,i)=>i).filter(x=>x>=3&&x<N-3&&Math.abs(x-(N-1)/2)>1.5&&!reserved.has(x));
 if(available.length<count)fail("外壁の差し込み口が不足しています");
 return Array.from({length:count},(_,i)=>available[Math.floor((i+.5)*available.length/count)])
}
const tabsKey=t=>t.left.join(",")+"|"+t.right.join(",");
function randomTabs(count){
 const result=[],seen=new Set();
 while(result.length<count){
  const rand=n=>Math.floor(Math.random()*n),a=4+rand(12),b=24+rand(12),c=4+rand(11),d=24+rand(11),t={left:[a,b],right:[c,c+1,d,d+1]},key=tabsKey(t);
  if(!seen.has(key)){seen.add(key);result.push(t)}
 }return result
}
function socketFaceBody(N,refs,mounts=[],face=-1){
 const m=mat(N,1),k=(N-4)/40;
 socketRefs(N).forEach(([x,y],i)=>{let n=refs[i];if(n!==null)m[y+(n>>2)][x+(n&3)]=0});
 if(face===0||face===1)for(const mount of mounts){
  let x=face===0?mount.column:N-1-mount.column,t=face===0?mount.tabs.right:mount.tabs.left;
  for(const y of t)for(let j=0;j<k;j++)m[2+y*k+j][x]=0
 }return m
}
const socketGroups=classic=>classic?[[8,8],[28,8],[8,28],[28,28]]:Array.from({length:25},(_,i)=>[[3,8,13,23,28,33][i%6],[3,8,13,23,28,33][Math.floor(i/6)]]);
function socketSheetBody(classic,values){
 let m=mat(40,1);socketGroups(classic).forEach(([x,y],i)=>{let n=values[i]||0;m[y+(n>>2)][x+(n&3)]=0});return m
}
function socketSheetMatrix(body,tabs){
 const m=mat(42);
 for(let y=0;y<40;y++)for(let x=0;x<40;x++)m[y+1][x+1]=body[y][x];
 for(const y of tabs.left)m[y+1][0]=1;
 for(const y of tabs.right)m[y+1][41]=1;
 return m
}
function makeSocketSheet(body,tabs,split,pool){
 if(!split)return [socketSheetMatrix(body,tabs)];
 const mask=(a,half)=>a.filter(y=>Math.floor(y/20)===half).reduce((n,y)=>n|(1<<(y%20-4)),0);
 return tileSet(body,Array.from({length:4},()=>take(pool)),[[0,0],[mask(tabs.right,0),mask(tabs.right,1)],[0,0],[mask(tabs.left,0),mask(tabs.left,1)]])
}
function generateSocket(s,t="text",classic=false,split=true,direct=false){
 let p=packet(s,t),ns=Array.from(p).flatMap(b=>[b>>4,b&15]),g=classic?4:25,count=classic?11:Math.ceil(ns.length/g);
 if(ns.length>count*g||count>MAX)fail("容量上限です");
 const k=socketK(count),N=socketN(k),refs=randomReferences(),tabs=randomTabs(count),columns=slotColumns(N,count),mounts=tabs.map((tabs,i)=>({tabs,column:columns[i]}));
 // v4: six faces directly carry the first six payload bytes. No relative offsets.
 // The original packet header remains in the first 18 interior symbols.
 if(direct){const data=ns.slice(18,30);for(let f of axisFaces){refs[f]=Array(16).fill(null);refs[f][0]=data.shift()??0;refs[f][15]=data.shift()??0}ns=ns.slice(0,18).concat(ns.slice(30))}
 const cube=makeCube(refs.map((ref,i)=>socketFaceBody(N,ref,mounts,i))),pieces=cube.tiles.slice(),pool=profilePool([3,4,5]);
 for(let i=0;i<count;i++){
  const values=Array.from({length:g},(_,j)=>direct?(ns[i*g+j]||0):offsetHole(ns[i*g+j]||0,referenceAt(refs,i*g+j),1));
  pieces.push(...makeSocketSheet(socketSheetBody(classic,values),tabs[i],split,pool))
 }
 return {pieces:shuffle(pieces.map(m=>rots(m)[Math.floor(Math.random()*4)])),bytes:p.length-9,layers:count,holes:count*g,classic,geometry:true,socket:true}
}
function validTabs(t){
 return t.left.length===2&&t.right.length===4&&t.left[0]>=4&&t.left[0]<=15&&t.left[1]>=24&&t.left[1]<=35&&
 t.right[0]>=4&&t.right[1]===t.right[0]+1&&t.right[1]<=15&&t.right[2]>=24&&t.right[3]===t.right[2]+1&&t.right[3]<=35
}
function readSocketSheet(m){
 const found=[];
 for(const a of rots(m)){
  const tabs={left:[],right:[]};
  for(let y=0;y<40;y++){if(a[y+1][0])tabs.left.push(y);if(a[y+1][41])tabs.right.push(y)}
  if(!validTabs(tabs))continue;
  for(const classic of [true,false]){
   const values=[],holes=[];let ok=true;
   for(const [x,y] of socketGroups(classic)){
    let n=[];for(let i=0;i<16;i++)if(!a[y+1+(i>>2)][x+1+(i&3)])n.push(i);
    if(n.length!==1){ok=false;break}values.push(n[0]);holes.push([x+1+(n[0]&3),y+1+(n[0]>>2)])
   }
   if(ok&&socketSheetMatrix(socketSheetBody(classic,values),tabs).every((r,y)=>r.every((v,x)=>v===a[y][x])))found.push({classic,values,holes,tabs,mat:a})
  }
 }
 if(found.length!==1)fail("内部板の突起と空洞の形状が不正です ("+found.length+")");
 return found[0]
}
function readSocketCube(tiles){
 if(tiles.length!==24||tiles.some(m=>m.length!==tiles[0].length))fail("同じ格子の外枠24枚が必要です");
 const cube=solveCube(tiles,true),N=cube.faces[0].mat.length-2,k=(N-4)/40;
 if(!Number.isInteger(k)||k<1||k>4)fail("外壁の格子が不正です");
 const refs=[],mountSides=[new Map(),new Map()];let direct=null;
 for(const f of cube.faces){
  // Remove only known cube-edge notches from the aperture search.
  // The complete original contour is checked again below.
  const [a,b,c]=f.tiles,blank=assembleTiles(tileSet(mat(N,1),[a.e[1],a.e[2],b.e[2],c.e[1]],f.sides).map(mat=>({mat})));
  const body=f.mat.slice(1,N+1).map((r,y)=>r.slice(1,N+1).map((v,x)=>v||!blank[y+1][x+1]?1:0)),ref=[],holeSet=new Set();
  for(const [x,y] of socketRefs(N)){
   const holes=[];for(let i=0;i<16;i++)if(!body[y+(i>>2)][x+(i&3)])holes.push(i);
   if(holes.length>1)fail("外壁のデータ空洞が不正です");
   ref.push(holes.length?holes[0]:null);if(holes.length)holeSet.add((y+(holes[0]>>2))*N+x+(holes[0]&3))
  }
  const newFormat=ref.every((n,i)=>(i===0||i===15)?n!==null:n===null),oldFormat=ref.every(n=>n!==null);
  if(!newFormat&&!oldFormat||direct!==null&&direct!==newFormat)fail("外壁の読み取り形式が混在しています");direct=newFormat;refs.push(ref);
  for(let x=0;x<N;x++){
   const ys=[];for(let y=0;y<N;y++)if(!body[y][x]&&!holeSet.has(y*N+x))ys.push(y);
   if(!ys.length)continue;
   if(f.face>1||ys.some(y=>y<2||y>=N-2))fail("規格外の外壁穴があります "+f.face+" "+x);
   const rows=[];for(let t=0;t<40;t++){let count=0;for(let j=0;j<k;j++)if(ys.includes(2+t*k+j))count++;
    if(count&&count!==k)fail("差し込み口の幅が不正です");if(count)rows.push(t)}
   mountSides[f.face].set(f.face===0?x:N-1-x,rows)
  }
 }
 const columns=[...mountSides[0].keys()].sort((a,b)=>a-b);
 if(!columns.length||columns.length!==mountSides[1].size||columns.length>MAX||!same(columns,slotColumns(N,columns.length)))fail("前後の外壁の差し込み口が揃いません");
 const mounts=columns.map(column=>{
  const tabs={left:mountSides[1].get(column)||[],right:mountSides[0].get(column)};
  if(!validTabs(tabs))fail("外壁の突起受け形状が不正です");
  return {column,tabs,x:2*(column+.5)/N-1}
 });
 if(new Set(mounts.map(m=>tabsKey(m.tabs))).size!==mounts.length)fail("差し込み口の形状が重複しています");
 for(const f of cube.faces){
  const [a,b,c]=f.tiles;
  const expected=tileSet(socketFaceBody(N,refs[f.face],mounts,f.face),[a.e[1],a.e[2],b.e[2],c.e[1]],f.sides);
  if(f.tiles.some((t,q)=>t.mat.some((r,y)=>r.some((v,x)=>v!==expected[q][y][x]))))fail("外壁の輪郭が不正です");
  f.references=refs[f.face];f.referenceHoles=socketRefs(N).map(([x,y],i)=>refs[f.face][i]===null?null:[x+1+(refs[f.face][i]&3),y+1+(refs[f.face][i]>>2)]);
  f.dataHoles=direct?[0,15].map(i=>({x:f.referenceHoles[i][0],y:f.referenceHoles[i][1],value:refs[f.face][i],group:i})):[];
  if(direct)f.referenceHoles=[];
  f.socketHoles=[];
  if(f.face<2)for(let i=0;i<mounts.length;i++){
   const m=mounts[i],col=f.face===0?m.column:N-1-m.column,ys=f.face===0?m.tabs.right:m.tabs.left;
   for(const y of ys)f.socketHoles.push({sheet:i,x:col+1,y:2+y*k+1,h:k})
  }
 }
 return {faces:cube.faces,refs,mounts,N,k,direct}
}
function solveSocket(pieces){
 if(pieces.some(m=>!isOuter(m)&&![22,42].includes(m.length))||pieces.some(m=>m.length===18))fail("異なる規格のピースが混在しています");
 const cube=readSocketCube(pieces.filter(isOuter)),raw=pieces.filter(m=>m.length===42).map(readSocketSheet);
 for(let f of groupTiles(pieces.filter(m=>m.length===22),"sheet")){
  const sh=readSocketSheet(f.mat);let turns=0;
  while(!f.mat.every((r,y)=>r.every((v,x)=>v===sh.mat[y][x]))){if(turns++>=3)fail("内部板の方向が不正です");f=rotateFace(f)}
  raw.push({...sh,parts:f.tiles.map((t,q)=>({...t,q}))})
 }
 const byTabs=new Map();
 for(const sh of raw){const key=tabsKey(sh.tabs);if(byTabs.has(key))fail("同じ突起の内部板が重複しています");byTabs.set(key,sh)}
 const sheets=cube.mounts.map((mount,index)=>{
  const key=tabsKey(mount.tabs),sh=byTabs.get(key);
  if(!sh)fail("外壁の差し込み口に合う内部板がありません");
  byTabs.delete(key);return {...sh,index,mount}
 });
 if(byTabs.size||sheets.some(sh=>sh.classic!==sheets[0].classic)||sheets[0].classic&&sheets.length!==11)fail("内部板の配置が不正です");
 const encoded=sheets.flatMap(sh=>sh.values);
 const exterior=axisFaces.flatMap(f=>[cube.refs[f][0],cube.refs[f][15]]);
 const n=cube.direct?encoded.slice(0,18).concat(exterior,encoded.slice(18)):encoded.map((value,i)=>offsetHole(value,referenceAt(cube.refs,i),-1));
 const a=Uint8Array.from(Array.from({length:Math.floor(n.length/2)},(_,i)=>n[i*2]*16+n[i*2+1]));
 return {faces:cube.faces,sheets,holes:encoded.length,referenceCount:cube.direct?0:96,outerDataCount:cube.direct?12:0,direct:cube.direct,geometry:true,socket:true,mounts:cube.mounts,grid:cube.N,gridScale:cube.k,
 readings:cube.direct?encoded.map((value,i)=>({sheet:Math.floor(i/sheets[0].holes.length),hole:i%sheets[0].holes.length,position:value,value})):encoded.map((value,i)=>({face:axisFaces[i%6],referenceIndex:Math.floor(i/6)<12?Math.floor(i/6):12+(Math.floor(i/6)-12)%4,reference:referenceAt(cube.refs,i),position:value,value:n[i]})),...unpack(a)}
}

const CORPUS=["The following report examines the behavior of coupled systems under changing boundary conditions. The measurements are interpreted as observations rather than direct evidence of a particular physical mechanism. A consistent description requires the separation of experimental assumptions from the quantities that are actually recorded.","The theoretical framework considers the relationship between energy transport, material response, and the stability of a controlled environment. Each section develops an independent model and describes the conditions under which its conclusions may no longer apply. The objective is to establish a reproducible method of analysis.","A comparative investigation is proposed to evaluate the sensitivity of the model to variations in initial parameters. The results should be considered in the context of uncertainty, instrument resolution, and the limitations of the available computational resources.","Future work will examine alternative representations of the same experimental system. Geometrical methods may provide a convenient means of organizing information while preserving the distinction between measured quantities and their interpretation. This is a fictional research narrative prepared for a demonstration."];
const clean=s=>s.normalize("NFKD").replace(/[^\x20-\x7e]/g," ").replace(/\s+/g," ").trim(),esc=s=>s.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
const xs=[24,311],ys=[748,392],dy=10;
// v1.1: one piece per page, with a consistent editorial layout.
// The body is the only carrier. Header/footer are not consulted by the decoder.
const layout=n=>n===18?{x:111.2,y:667,dy:21,size:11.5,chars:3}:{x:108.5,y:710,dy:17,size:10.5,chars:2};
// v1.5: only carrier text, on paper fitted to its logical text block.
const compactLayout=(n,language="en")=>{
 const base=language==="ja"?jpLayout(n):layout(n),pitch=base.pitch||base.chars*base.size*.6,dy=n===18?18.5:14.5,margin=24;
 const width=Math.round((n*pitch+2*margin)*100)/100,height=n*dy+2*margin;
 return {...base,x:margin,y:Math.round((height-margin-dy*.78)*100)/100,dy,pitch,width,height};
};
// v1.7: one square paper size for every page, regardless of piece size.
const PAPER=426;
const unifiedLayout=(n,language="en")=>{
 const base=language==="ja"?jpLayout(n):layout(n);
 if([22,24,42,44,64,84].includes(n)){
  const size=language==="ja"?Math.floor(372/n*90)/100:Math.floor(372/n/1.2*100)/100,pitch=language==="ja"?Math.floor(372/n*100)/100:size*1.2,dy=Math.floor(372/n*100)/100;
  return {...base,chars:language==="ja"?1:2,size,pitch,dy,width:PAPER,height:PAPER,x:Math.round((PAPER-n*pitch)/2*100)/100,y:Math.round(((PAPER+n*dy)/2-dy*.78)*100)/100};
 }
 const size=n===20?(language==="ja"?15:15.5):n===38?(language==="ja"?9:8.25):n===17?15.5:base.size;
 const pitch=n===20?18.6:n===38?9.9:n===17?18.6:base.pitch||base.chars*size*.6;
 const dy=n===20?18.6:n===38?9.9:n===18?18.5:n===17?19.5:12.6;
 return {...base,size,pitch,dy,width:PAPER,height:PAPER,
 x:Math.round((PAPER-n*pitch)/2*100)/100,
 y:Math.round(((PAPER+n*dy)/2-dy*.78)*100)/100};
};
const isUnified=p=>p.width===PAPER&&p.height===PAPER;
const headings=["Research context","Model assumptions","Analytical framework","Boundary conditions","Experimental design","Observational methods","Parameter sensitivity","Interpretation","Validation and limitations","Further investigation"];
function makeCover(cover){
 let src=clean(cover||"");
 if(!src){
 const subjects=["The analytical model","The proposed framework","The observation protocol","The computational analysis","The experimental design","The comparative study","The reference system","The numerical procedure","The measurement process","The theoretical description"];
 const verbs=["examines the relationship between","provides a basis for comparing","is used to evaluate","considers the influence of","establishes a method for assessing"];
 const objects=["energy transport and material stability","the initial conditions and the measured response","the observed fluctuations and the reference state","the boundary conditions and the resulting uncertainty","the behavior of the system under controlled conditions"];
 const tails=["The interpretation remains conditional on the assumptions specified for the model.","The analysis distinguishes the measured quantities from the parameters used to describe them.","A comparison with independent observations is necessary before drawing general conclusions.","The limitations of the procedure should be considered in any subsequent investigation."];
 let paragraphs=CORPUS.slice();
 for(let i=0;i<120;i++)paragraphs.push(subjects[i%10]+" "+verbs[Math.floor(i/10)%5]+" "+objects[(i*3+Math.floor(i/5))%5]+". "+tails[(i+Math.floor(i/10))%4]);
 src=paragraphs.join(" ");
 }
 return (src+" ").repeat(2);
}

// Count occupied cells, independent of random edge shape and page order.
// English has 3/2 character slots per outer/inner cell; Japanese has one.
function requirements(bytes,classic=false,language="en",split=false,geometry=false){
 const layers=classic?11:Math.ceil((bytes+9)*2/25);
 if(!Number.isInteger(bytes)||bytes<1||bytes>(classic?13:1591))return null;
 if(geometry==="socket"||geometry==="direct"){const k=socketK(layers),N=socketN(k),outerCells=6*N*N-(geometry==="direct"?12:96)-6*k*layers,innerCells=layers*(1600-(classic?4:25)+6),cells=outerCells+innerCells;return {layers,pages:24+layers*(split?4:1),cells,slots:language==="ja"?cells:outerCells*2+innerCells*2,outerCells,innerCells}}
 if(geometry){let outerCells=24*256-96,innerCells=layers*(1296-(classic?4:25))+1,cells=outerCells+innerCells;return {layers,pages:24+layers*(split?4:1),cells,slots:language==="ja"?cells:outerCells*3+innerCells*2,outerCells,innerCells}}
 const outerCells=24*256-6*4;
 let innerCells=0;
 for(let i=0;i<layers;i++)innerCells+=900-(classic?4:25)-3-(classic?1:0)-i.toString(2).replace(/0/g,"").length;
 if(split)for(let i=0;i<layers*4;i++)innerCells+=17+i.toString(2).replace(/0/g,"").length;
 const cells=outerCells+innerCells,slots=language==="ja"?cells:outerCells*3+innerCells*2;
 return {layers,pages:24+layers*(split?4:1),cells,slots,outerCells,innerCells};
}
const jpChars=s=>Array.from(s.normalize("NFC").replace(/\s/g,""));
function coverCount(s,language="en"){return language==="ja"?jpChars(s).length:clean(s).replace(/ /g,"").length}
const jpLayout=n=>({...layout(n),font:"F5",size:n===18?14:11,chars:1,pitch:n===18?20.7:12.6});
const jpDefault="本報告書では、境界条件の変化が複合系の挙動に及ぼす影響を検討する。観測された量と理論モデルの仮定を区別し、結果の解釈における不確実性を整理する。解析手法の妥当性を確かめるため、独立した条件で比較を行う。得られた知見は測定精度と計算資源の制約を考慮して評価する必要がある。今後は異なる表現を用いた検証を進め、モデルの適用範囲を明確にする。";
function pdfJapanese(pieces,cover,title,options={}){
 let input=jpChars(cover||""),source=input.length?input:jpChars(jpDefault),at=0;
 if(source.some(c=>c.length!==1||/[\u0000-\u001f\u007f-\u009f\u0300-\u036f\ufe00-\ufe0f]/.test(c)))fail("日本語本文は一般的な漢字・かな・記号に対応します。絵文字や特殊な結合文字は除いてください。");
 
 let needed=pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length,0);
 if(input.length&&input.length<needed&&options.strict)fail("本文が不足しています。あと "+(needed-input.length)+" 文字必要です。");
 const hex=t=>Array.from(t,c=>c.charCodeAt(0).toString(16).padStart(4,"0")).join("");
 const tx=(z,x,y,t)=>"BT /F5 "+z+" Tf 1 0 0 1 "+x.toFixed(2)+" "+y.toFixed(2)+" Tm <"+hex(t)+"> Tj ET\n";
 // Fixed character positions: no reliance on proportional font advances.
 const line=(z,x,y,t,pitch)=>Array.from(t,(c,i)=>tx(z,x+i*pitch,y,c)).join("");
 const pages=[];
 // Retain surplus original text on plain, non-carrier continuation pages.
 const extra=input.slice(needed),extraCapacity=36*25;
 for(const m of pieces){
  let l=unifiedLayout(m.length,"ja"),body="";
  for(let y=0;y<m.length;y++)for(let x=0;x<m.length;x++)if(m[y][x])body+=tx(l.size,l.x+x*l.pitch,l.y-y*l.dy,source[at++%source.length]);
  pages.push({body,width:l.width,height:l.height});
 }
 for(let i=0;i<extra.length;i+=extraCapacity){
  let chunk=extra.slice(i,i+extraCapacity),rows=Math.ceil(chunk.length/36),body="";
  for(let y=0;y<rows;y++){let row=chunk.slice(y*36,(y+1)*36).join("");body+=line(10,24,PAPER-36-y*15,row,10.5)}
  pages.push({body,width:PAPER,height:PAPER});
 }
 let o=[null,"<< /Type /Catalog /Pages 2 0 R >>","",
 "<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiMin-W3 /Encoding /UniJIS-UTF16-H /DescendantFonts [4 0 R] >>",
 "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiMin-W3 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 6 >> /FontDescriptor 5 0 R /DW 1000 >>",
 "<< /Type /FontDescriptor /FontName /HeiseiMin-W3 /Flags 6 /FontBBox [-123 -257 1001 910] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>"],ids=[];
 for(let p of pages){let i=o.length;ids.push(i);o.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+p.width+" "+p.height+"] /Resources << /Font << /F5 3 0 R >> >> /Contents "+(i+1)+" 0 R >>","<< /Length "+p.body.length+" >>\nstream\n"+p.body+"endstream")}
 o[2]="<< /Type /Pages /Count "+ids.length+" /Kids ["+ids.map(i=>i+" 0 R").join(" ")+"] >>";
 let out="%PDF-1.4\n",offset=[0];for(let i=1;i<o.length;i++){offset.push(out.length);out+=i+" 0 obj\n"+o[i]+"\nendobj\n"}let xref=out.length;
 out+="xref\n0 "+o.length+"\n0000000000 65535 f \n"+offset.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+o.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return utf8(out)
}
function parsePageJP(runs,pageSize){
 let candidates=[];
 for(let n of (pageSize.width===595&&pageSize.height===842?[18,30]:[18,30,17,20,38,22,24,42,44,64,84])){
  let l=pageSize.width===595&&pageSize.height===842?jpLayout(n):isUnified(pageSize)?unifiedLayout(n,"ja"):compactLayout(n,"ja"),m=mat(n),seen=new Set();
  if(l.width&&(Math.abs(l.width-pageSize.width)>.01||Math.abs(l.height-pageSize.height)>.01))continue;
  if(([20,38,22,24,42,44,64,84].includes(n))&&!isUnified(pageSize))continue;
  for(let t of runs){if(t.font!=="F5"||t.size!==l.size)continue;
   let xx=(t.x-l.x)/l.pitch,yy=(l.y-t.y)/l.dy,x=Math.round(xx),y=Math.round(yy);
   if(Math.abs(xx-x)>.001||Math.abs(yy-y)>.001||x<0||x>=n||y<0||y>=n)continue;
   if(t.text.length!==1||!t.text.trim()||seen.has(y*n+x))fail("日本語本文の文字配置が不正です");
   seen.add(y*n+x);m[y][x]=1;
  }if(seen.size)candidates.push({m,l});
 }
 if(candidates.length>1)fail("複数の日本語ピースを検出しました");
 return candidates[0]||null;
}

function pdf(pieces,cover,title="GEOMETRIC SYSTEMS / RESEARCH NOTES",options={}){
 if((cover||"").length>1000000)fail("表向き本文は100万文字以内にしてください。");
 if(options.language==="ja")return pdfJapanese(pieces,cover,title,options);
 let custom=clean(cover||""),source=custom||makeCover(""),words=source.trim().split(/\s+/),wordIndex=0,pending="",pages=[],safe=clean(title).slice(0,72)||"RESEARCH NOTES";
 if(custom&&options.strict&&coverCount(custom)<pieces.reduce((n,m)=>n+m.flat().filter(Boolean).length*(m.length===18?3:2),0))fail("英語本文が推奨文字数に達していません。");
 const nextWord=()=>words[wordIndex++%words.length];
 // Fill each contiguous text run independently; avoid splitting words unless
 // required to preserve the geometry. A trailing space never consumes a cell.
 function run(cap,k){
  let out="";
  while(out.length<cap){
   if(!pending)pending=nextWord();
   let room=cap-out.length,sep=out?" ":"";
   if(pending.length+sep.length<=room){out+=sep+pending;pending="";continue}
   if(out&&room<k)return out.padEnd(cap," ");
   let available=room-sep.length;
   if(available<=0)return out.padEnd(cap," ");
   if(available===1){out+=sep+pending.slice(0,1);pending=pending.slice(1)}
   else{out+=sep+pending.slice(0,available-1)+"-";pending=pending.slice(available-1)}
  }
  return out
 }
 function line(row,k){
  let out="";
  for(let x=0;x<row.length;){
   if(!row[x]){out+=" ".repeat(k);x++;continue}
   let end=x+1;while(end<row.length&&row[end])end++;
   let text=run((end-x)*k,k);
   // Guard the exact occupancy invariant, including unusually short tokens.
   for(let i=0;i<text.length;i+=k)if(!text.slice(i,i+k).trim())fail("本文配置の生成に失敗しました");
   out+=text;x=end
  }
  return out
 }
 const tx=(font,z,x,y,s)=>"BT /"+font+" "+z+" Tf 1 0 0 1 "+x.toFixed(2)+" "+y.toFixed(2)+" Tm ("+esc(s)+") Tj ET\n";
 for(const m of pieces){
  let l=unifiedLayout(m.length),body="";
  for(let y=0;y<m.length;y++)body+=tx("F1",l.size,l.x,l.y-y*l.dy,line(m[y],l.chars));
  pages.push({body,width:l.width,height:l.height});
 }
 // If the custom source has not wrapped, preserve the unconsumed text
 // in ordinary appendix pages. These use F4 and do not encode a piece.
 if(custom&&wordIndex<=words.length){
  let remainder=[pending,...words.slice(wordIndex)].filter(Boolean).join(" ");
  if(remainder){
   let lines=[],row="";
   for(let word of remainder.split(/\s+/)){
    while(word.length>37){if(row){lines.push(row);row=""}lines.push(word.slice(0,37));word=word.slice(37)}
    if(!word)continue;
    if(row&&row.length+word.length+1>37){lines.push(row);row=word}else row+=(row?" ":"")+word;
   }if(row)lines.push(row);
   for(let i=0;i<lines.length;i+=26){
    let chunk=lines.slice(i,i+26),body="";
    chunk.forEach((text,j)=>body+=tx("F4",10,24,PAPER-35-j*14,text));
    pages.push({body,width:PAPER,height:PAPER});

   }
  }
 }
 let o=[null,"<< /Type /Catalog /Pages 2 0 R >>","","<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>"],ids=[];
 for(let p of pages){let i=o.length;ids.push(i);o.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+p.width+" "+p.height+"] /Resources << /Font << /F1 3 0 R /F4 6 0 R >> >> /Contents "+(i+1)+" 0 R >>","<< /Length "+p.body.length+" >>\nstream\n"+p.body+"endstream")}
 o[2]="<< /Type /Pages /Count "+ids.length+" /Kids ["+ids.map(i=>i+" 0 R").join(" ")+"] >>";
 let out="%PDF-1.4\n",offset=[0];for(let i=1;i<o.length;i++){offset.push(out.length);out+=i+" 0 obj\n"+o[i]+"\nendobj\n"}let xref=out.length;out+="xref\n0 "+o.length+"\n0000000000 65535 f \n"+offset.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+o.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return utf8(out)
}
function parsePageV11(s,pageSize){
 let candidates=[];
 for(let n of (pageSize.width===595&&pageSize.height===842?[18,30]:[18,30,17,20,38,22,24,42,44,64,84])){
  const l=pageSize.width===595&&pageSize.height===842?layout(n):isUnified(pageSize)?unifiedLayout(n):compactLayout(n),m=mat(n),seen=new Set();
  if(l.width&&(Math.abs(l.width-pageSize.width)>.01||Math.abs(l.height-pageSize.height)>.01))continue;
  if(([20,38,22,24,42,44,64,84].includes(n))&&!isUnified(pageSize))continue;
  for(let v of s.matchAll(/BT \/F1 ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm \(((?:\\.|[^\\)])*)\) Tj ET/g)){
   if(+v[1]!==l.size||Math.abs(+v[2]-l.x)>.01)continue;
   let rawY=(l.y- +v[3])/l.dy,y=Math.round(rawY);if(Math.abs(rawY-y)>.001||y<0||y>=n||seen.has(y))fail("PDFの行配置が不正です");
   let t=v[4].replace(/\\([\\()])/g,"$1");if(t.length!==n*l.chars)fail("PDFの行幅が不正です");
   seen.add(y);for(let x=0;x<n;x++)m[y][x]=t.slice(x*l.chars,(x+1)*l.chars).trim()?1:0;
  }
  if(seen.size){if(seen.size!==n)fail("PDFの行が不足しています");candidates.push({m,l})}
 }
 if(candidates.length>1)fail("1ページに複数のピースがあります");
 return candidates[0]||null;
}
// The same text operators used for decoding also supply the document preview.
function textRuns(stream){
 const runs=Array.from(stream.matchAll(/BT \/(F[1-4]) ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm \(((?:\\.|[^\\)])*)\) Tj ET/g),m=>({font:m[1],size:+m[2],x:+m[3],y:+m[4],text:m[5].replace(/\\([\\()])/g,"$1")}));
 for(const m of stream.matchAll(/BT \/F5 ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm <([0-9a-fA-F]+)> Tj ET/g)){
  let t="";for(let i=0;i<m[4].length;i+=4)t+=String.fromCharCode(parseInt(m[4].slice(i,i+4),16));
  runs.push({font:"F5",size:+m[1],x:+m[2],y:+m[3],text:t});
 }
 return runs;
}
function parseDocument(bytes){
 if(bytes.byteLength>60e6)fail("PDFが大きすぎます");
 let s=ascii(bytes),pieces=[],previews=[],page=0;
 if(!s.startsWith("%PDF-"))fail("PDFではありません");
 const sizes=Array.from(s.matchAll(/\/Type \/Page\b[^\r\n]*?\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g),m=>({width:+m[1],height:+m[2]}));
 function add(m,runs,l,rules,pageSize){
  pieces.push(m);
  previews.push({page,runs,rules,pageWidth:pageSize.width,pageHeight:pageSize.height,carrierFont:l.font||"F1",box:{x:l.x,y:pageSize.height-l.y-l.dy*(l.width ? .78 : .68),w:m.length*(l.pitch||l.chars*l.size*.6),h:m.length*l.dy}});
 }
 for(let p of s.matchAll(/(?:^|\n)stream\r?\n([\s\S]*?)\r?\nendstream/g)){
  page++;let pageSize=sizes[page-1]||{width:595,height:842},runs=textRuns(p[1]),single=parsePageV11(p[1],pageSize);
  let rules=Array.from(p[1].matchAll(/([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l S/g),r=>({x1:+r[1],y1:pageSize.height- +r[2],x2:+r[3],y2:pageSize.height- +r[4]}));
  if(single){add(single.m,runs,single.l,rules,pageSize);continue}
  let japanese=parsePageJP(runs,pageSize);if(japanese){add(japanese.m,runs,japanese.l,rules,pageSize);continue}
  let grids=Array.from({length:4},()=>mat(30));
  for(let t of runs){
   if(t.font!=="F1"||t.size!==7)continue;
   for(let c=0;c<2;c++)for(let r=0;r<2;r++){
    let yy=(ys[r]-t.y)/dy;if(Math.abs(t.x-xs[c])>.01||!Number.isInteger(yy)||yy<0||yy>=30)continue;
    if(t.text.length>60)fail("格子外の文字があります");
    for(let i=0;i<t.text.length;i++)if(t.text[i]!==" ")grids[r*2+c][yy][i>>1]=1;
   }
  }
  for(let j=0;j<grids.length;j++){
   let m=grids[j];if(!m.some(r=>r.some(Boolean)))continue;
   let big=m.some((r,y)=>r.some((v,x)=>v&&(x>=18||y>=18)));
   add(big?m:m.slice(0,18).map(r=>r.slice(0,18)),runs,{x:xs[j%2],y:ys[j>>1],dy,size:7,chars:2},rules,pageSize);
  }
 }
 if(pieces.length<25||pieces.length>536)fail("GeoCipher v1の文字配置が見つかりません");
 return {pieces,previews};
}
function parsePDF(bytes){return parseDocument(bytes).pieces}
// Directed boundary edges: solid cells remain on the right. Follow connected
// loops, including the boundaries of internal voids, without grid lines.
function contours(m){
 const edges=[],out=new Map(),key=(x,y)=>x+","+y;
 function add(x,y,u,v,d){let e={x,y,u,v,d,used:false};edges.push(e);let k=key(x,y);if(!out.has(k))out.set(k,[]);out.get(k).push(e)}
 for(let y=0;y<m.length;y++)for(let x=0;x<m[y].length;x++)if(m[y][x]){
  if(!m[y-1]?.[x])add(x,y,x+1,y,0);
  if(!m[y]?.[x+1])add(x+1,y,x+1,y+1,1);
  if(!m[y+1]?.[x])add(x+1,y+1,x,y+1,2);
  if(!m[y]?.[x-1])add(x,y+1,x,y,3);
 }
 const loops=[];
 for(let first of edges)if(!first.used){
  let loop=[[first.x,first.y]],e=first;
  for(;;){e.used=true;loop.push([e.u,e.v]);if(e.u===first.x&&e.v===first.y)break;
   let options=(out.get(key(e.u,e.v))||[]).filter(a=>!a.used);
   let preference=[1,0,3,2];options.sort((a,b)=>preference.indexOf((a.d-e.d+4)%4)-preference.indexOf((b.d-e.d+4)%4));
   if(!options.length)fail("輪郭が閉じていません");e=options[0];
  }
  loops.push(loop);
 }
 // Outer contour first; then inner holes in reading order.
 return loops.sort((a,b)=>b.length-a.length||a[0][1]-b[0][1]||a[0][0]-b[0][0]);
}
return{generate,solve,pdf,parsePDF,parseDocument,contours,rot,rots,crc,utf8,CORPUS,requirements,coverCount,isOuter}
})();
