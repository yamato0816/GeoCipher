/* GeoCipher v4 — real 3D meshes, native WebGL, no external dependency.
 * Cell geometry is extruded into triangles. Blank cells stay open.
 * Renderer and OBJ export share the same model-space scene.
 */
globalThis.GeoModel3D=(()=>{
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t;
const mix3=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function mul(a,b){let c=Array(16).fill(0);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c}
function T(x,y,z){let a=I();a[12]=x;a[13]=y;a[14]=z;return a}
function S(x,y,z){let a=I();a[0]=x;a[5]=y;a[10]=z;return a}
function RX(a){let c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]}
function RY(a){let c=Math.cos(a),s=Math.sin(a);return[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]}
function RZ(a){let c=Math.cos(a),s=Math.sin(a);return[c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]}
function point(m,p){return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]]}
const mirror=S(1,-1,1);
const pose=(pos,rx=0,ry=0,rz=0)=>mul(T(...pos),mul(RY(ry),mul(RX(rx),RZ(rz))));
const local=(parent,x,y,z,sx,sy,sz)=>mul(parent,mul(T(x,y,z),S(sx,sy,sz)));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l)};
function view(eye,target){let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]}
function projection(fov,aspect,near,far){let f=1/Math.tan(fov/2);return[f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]}
const colors=[[.34,.64,.79],[.35,.72,.65],[.78,.65,.41],[.61,.52,.78],[.40,.68,.72],[.72,.48,.48]];
const teal=[.33,.79,.68],gold=[1,.73,.33],ring=[[1,1,1],[1,0,1],[1,1,1]],lightCell=[[1]];
// Greedy rectangles cover only filled cells. Every exposed boundary
// segment gets a side wall, including the walls of all internal apertures.
// Position/normal vertices use cell units, local thickness is 1.
function meshData(m){
 const n=m.length,vertices=[],covered=Array.from({length:n},()=>Array(n).fill(false));
 const tri=(a,b,c,no)=>{for(let p of [a,b,c])vertices.push(...p,...no)};
 const quad=(a,b,c,d,no)=>{tri(a,b,c,no);tri(a,c,d,no)};
 const solid=(x,y)=>x>=0&&y>=0&&x<n&&y<n&&!!m[y][x];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(solid(x,y)&&!covered[y][x]){
  let w=1,h=1;while(x+w<n&&solid(x+w,y)&&!covered[y][x+w])w++;
  while(y+h<n&&Array.from({length:w},(_,i)=>solid(x+i,y+h)&&!covered[y+h][x+i]).every(Boolean))h++;
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)covered[j][i]=true;
  quad([x,y,.5],[x+w,y,.5],[x+w,y+h,.5],[x,y+h,.5],[0,0,1]);
  quad([x,y,-.5],[x,y+h,-.5],[x+w,y+h,-.5],[x+w,y,-.5],[0,0,-1]);
 }
 // Merge collinear boundary runs, rather than emitting a wall per cell.
 for(let y=0;y<=n;y++)for(let x=0;x<n;){
  let a=solid(x,y),b=solid(x,y-1);if(a===b){x++;continue}
  let end=x+1;while(end<n&&solid(end,y)===a&&solid(end,y-1)===b)end++;
  if(a)quad([x,y,-.5],[end,y,-.5],[end,y,.5],[x,y,.5],[0,-1,0]);
  else quad([x,y,-.5],[x,y,.5],[end,y,.5],[end,y,-.5],[0,1,0]);
  x=end;
 }
 for(let x=0;x<=n;x++)for(let y=0;y<n;){
  let a=solid(x,y),b=solid(x-1,y);if(a===b){y++;continue}
  let end=y+1;while(end<n&&solid(x,end)===a&&solid(x-1,end)===b)end++;
  if(a)quad([x,y,-.5],[x,y,.5],[x,end,.5],[x,end,-.5],[-1,0,0]);
  else quad([x,y,-.5],[x,end,-.5],[x,end,.5],[x,y,.5],[1,0,0]);
  y=end;
 }
 return new Float32Array(vertices)
}
const faceCenters=[[0,0,1],[0,0,-1],[-1,0,0],[1,0,0],[0,-1,0],[0,1,0]],faceRot=[[0,0],[0,Math.PI],[0,-Math.PI/2],[0,Math.PI/2],[Math.PI/2,0],[-Math.PI/2,0]];
const faceNames=["front","back","left","right","lid","base"];
const axes=[2,3,4,5,1,0];
const gallery=(i,aspect=1.4)=>{const cols=aspect<1.05?2:3,rows=6/cols;return [(i%cols-(cols-1)/2)*2.38,(Math.floor(i/cols)-(rows-1)/2)*2.38,0]};
function sheetMetrics(d,sh){
 if(d.socket){const wallHalf=Math.min(.048,3.2/d.grid)/2,sx=(1-wallHalf)/20;return {sx,sy:2*d.gridScale/d.grid,ox:-21*sx,oy:-42*d.gridScale/d.grid,thickness:1.6/d.grid}}
 let n=sh.mat.length;return {sx:1.82/n,sy:1.82/n,ox:-.91,oy:-.91,thickness:Math.min(.026,1.3/d.sheets.length)}
}
function scene(d,stage,progress,options={}){
 const out=[],waiting=[],n=d.sheets.length,geometry=d.geometry,split=d.sheets.some(s=>s.parts),exporting=!!options.exporting;
 const joinEnd=split?.36:0,insert=stage===3?clamp((progress-joinEnd)/(1-joinEnd)):stage===4?1:0;
 const close=d.socket?(stage===4?1:stage===3?ease((insert-.80)/.16):0):1;
 const lidOpen=stage===4?1-ease(progress/.30):1;
 // Keep every aperture dark until assembly AND the reading demonstration finish.
 const glow=stage===4?ease((progress-.80)/.16):0;
 const exteriorPhase=stage===4&&d.direct&&progress>=.34&&progress<.55;
 const extIndex=10,activeFace=exteriorPhase?axes[extIndex/2]:null;
 const scanIndex=stage===4&&!exteriorPhase&&progress>=.55&&progress<.80?Math.floor((n-1)/2):null;
 const add=(m,model,color,alpha,name,emissive=false)=>out.push({m,model:mul(mirror,model),color,alpha,name,emissive});
 function light(parent,x,y,z,sx,sy,thick,active=false){
  if(exporting||glow<=0)return;
  // A small luminous cell inside the actual aperture, with soft larger
  // translucent halos. Light geometry is visual only and never exported.
  const c=active?[1,.85,.39]:[.30,1,.79],size=active?.72:.50;
  add(lightCell,local(parent,x+(1-size)*sx/2,y+(1-size)*sy/2,z,sx*size,sy*size,Math.max(.001,thick*.32)),c,1,"hole_light",true);
  add(lightCell,local(parent,x-.18*sx,y-.18*sy,z,sx*1.36,sy*1.36,Math.max(.001,thick*.08)),c,.12,"hole_halo",true)
 }
 function face(i,parent,spread=0,p=1,alpha=1){
  const f=d.faces[i],h=f.tiles[0].mat.length-2,size=h*2,step=2/size,thick=d.socket?Math.min(.048,3.2/d.grid):.044;
  for(let q=0;q<4;q++){
   const t=f.tiles[q],m=t.mat,w=m.length,dx=(q&1)*h-1,dy=(q>>1)*h-1,cx=-1+(dx+w/2)*step,cy=-1+(dy+w/2)*step;
   const v=mul(parent,pose([cx+((q&1)?1:-1)*spread,cy+((q>>1)?1:-1)*spread,-spread*.2]));
   add(m,local(v,-w*step/2,-w*step/2,0,step,step,thick),colors[i],alpha,faceNames[i]+"_piece_"+(q+1));
   // Light data apertures on their own moving quarter, not on the whole face.
   if(!exporting){
    const holes=f.dataHoles?.length?f.dataHoles.map(h=>[h.x,h.y]):(f.referenceHoles||[]);
    for(const [x,y] of holes){
     const qx=x-(q&1)*h,qy=y-(q>>1)*h;
     if(qx<1||qx>h||qy<1||qy>h)continue;
     light(v,-w*step/2+qx*step,-w*step/2+qy*step,0,step,step,thick,activeFace===i)
    }
   }
  }
 }
 function board(sh,k,par,alpha=1,active=false,partsProgress=1){
  const m=sheetMetrics(d,sh);
  if(sh.parts&&partsProgress<1){
   for(const part of sh.parts){
    const q=part.q,w=part.mat.length,h=w-2;
    const x=geometry?m.ox+(q&1)*h*m.sx:m.ox+((q&1)*15-2)*m.sx;
    const y=geometry?m.oy+(q>>1)*h*m.sy:m.oy+((q>>1)*15-2)*m.sy;
    const cx=x+w*m.sx/2,cy=y+w*m.sy/2,p=ease(partsProgress),gap=.21*(1-p);
    const t=mul(par,pose([cx+((q&1)?1:-1)*gap,cy+((q>>1)?1:-1)*gap,.04*(1-p)]));
    add(part.mat,local(t,-w*m.sx/2,-w*m.sy/2,0,m.sx,m.sy,m.thickness),active?gold:teal,alpha,"sheet_"+(k+1)+"_piece_"+(q+1));
    if(geometry&&!exporting)for(const [hx,hy] of sh.holes){
     const x=hx-(q&1)*h,y=hy-(q>>1)*h;
     if(x>=1&&x<=h&&y>=1&&y<=h)light(t,-w*m.sx/2+x*m.sx,-w*m.sy/2+y*m.sy,0,m.sx,m.sy,m.thickness,active)
    }
   }
   return
  }
  add(sh.mat,local(par,m.ox,m.oy,0,m.sx,m.sy,m.thickness),active?gold:teal,alpha,"sheet_"+String(k+1).padStart(3,"0"));
  if(!exporting)for(const [hx,hy] of sh.holes)light(par,m.ox+hx*m.sx,m.oy+hy*m.sy,0,m.sx,m.sy,m.thickness,k===scanIndex)
 }
 // A separately framed inventory viewport holds every waiting object.
 // Objects are never scaled into or deleted from the actual assembly scene.
 function waitSheet(k,partsProgress=1,active=false){waiting.push({k,partsProgress,active})}
 function finish(mode,label,detail,placed,active=-1){
  return {objects:out,waiting,mode,label,detail,placed,total:n,active,glow}
 }
 if(stage===1){
  // All six faces stay visible. Complete their joins one face at a time.
  for(let i=0;i<6;i++){let p=ease(clamp(progress*7-i));face(i,pose(gallery(i,options.aspect)),.19*(1-p),p,1)}
  for(let k=0;k<n;k++)waitSheet(k,split?0:1);
  return finish("gallery","3D / FACE ASSEMBLY","外枠 "+Math.min(6,Math.floor(progress*7))+" / 6 面",0)
 }
 const assembling=stage===3&&split&&progress<joinEnd;
 const joinIndex=assembling?Math.min(n-1,Math.floor(progress/joinEnd*n)):n;
 const joinP=assembling?clamp(progress/joinEnd*n-joinIndex):1;
 // Frame stays in place during all internal joins and insertions.
 const order=[5,2,3,1,0,4];
 for(let i=0;i<6;i++){
  let p=stage===2?ease(clamp(progress*7-order.indexOf(i))):1;
  let target=faceCenters[i].slice(),gap=d.socket&&i<2?.25*(1-close):0;
  if(i<2)target[2]+=Math.sign(target[2])*gap;
  if(i===4){target[0]+=2.18*lidOpen;target[1]-=.45*lidOpen;target[2]-=.1*lidOpen}
  const [rx,ry]=faceRot[i],pos=target.slice();
  if(stage===2)for(let j=0;j<3;j++)pos[j]+=faceCenters[i][j]*.42*(1-p);
  const alpha=options.opaque?1:stage===2?.64:i===4&&lidOpen>.1?.7:.30;
  face(i,pose(pos,rx,ry),0,1,alpha)
 }
 let placed=0,active=-1;
 if(stage===2||assembling){
  for(let k=0;k<n;k++)waitSheet(k,stage===2?(split?0:1):k<joinIndex?1:k===joinIndex?joinP:0,assembling&&k===joinIndex);
  return finish("cube",assembling?"3D / INTERNAL PIECE ASSEMBLY":"3D / CUBE FRAME",assembling?"内部板 "+(joinIndex+1)+" / "+n+" を接合中":"外枠を順番に接合",0,assembling?joinIndex:-1)
 }
 if(stage>=3){
  const insertion=d.socket?Math.min(1,insert/.80):insert;
  for(let k=0;k<n;k++){
   const p=stage===4?1:clamp(insertion*n-k);
   if(p<=0){waitSheet(k);continue}
   if(p>=.999)placed++;else active=k;
   const sh=d.sheets[k],x=d.socket?sh.mount.x:-.84+1.68*(k+.5)/n;
   const lift=(1-ease(p))*1.25,par=pose([x,-lift,0],0,-Math.PI/2);
   board(sh,k,par,options.opaque?1:p<.999?.88:.40,p<.999||k===scanIndex)
  }
 }
 let label=stage===3?"3D / SHEET INSERTION":"3D / ASSEMBLED MODEL",detail="内部板 "+placed+" / "+n+" 枚";
 if(stage===3&&d.socket&&insert>=.80){label="3D / WALL SOCKET ENGAGEMENT";detail=close>.999?"すべての突起を接合":"外壁の穴に突起をはめ込む"}
 else if(stage===3&&active>=0)detail="内部板 "+(active+1)+" / "+n+" を挿入中";
 if(stage===4){
  if(progress<.34){label="3D / CLOSING FRAME";detail="立方体を閉じる"}
  else if(progress<.80){
   if(exteriorPhase){label="3D / DIRECT SURFACE READ";detail="外壁のデータ穴 · HEX "+d.faces[activeFace].dataHoles[extIndex%2].value.toString(16).toUpperCase()}
   else if(d.direct&&scanIndex!==null){label="3D / DIRECT HOLE READ";detail="内部のデータ穴 · HEX "+d.sheets[scanIndex].values[0].toString(16).toUpperCase()}
   else{label=geometry?"3D / LEGACY OFFSET READ":"3D / HOLE READ";detail=d.holes+" 個のデータ穴を読み取り"}
  }else{label=progress<.96?"3D / FINAL ILLUMINATION":"3D / GEOMETRY DECODED";detail=(d.direct?d.outerDataCount+" 外壁 + ":"")+d.holes+" 内部の穴 · CRC 検証済み"}
 }
 return finish("cube",label,detail,placed,active)
}
// Screen-aligned orthographic 3D scene. At t=0 the front of every mesh
// occupies exactly its extracted PDF rectangle (no rearrangement).
function pageScene(d,source,progress,aspect){
 const out=[],outer=source.filter(o=>globalThis.GeoCipher.isOuter(o.m)),inner=source.filter(o=>!globalThis.GeoCipher.isOuter(o.m));
 const targets=new Map(),used=new Set(),C=globalThis.GeoCipher;
 const find=(t,list)=>{
  let o=list.find(o=>o.m===t.source&&!used.has(o));
  if(!o&&Number.isInteger(t.id)&&list===outer)o=outer[t.id];
  if(!o)o=list.find(o=>!used.has(o)&&o.m.length===t.mat.length&&C.rots(o.m).some(m=>m.every((r,y)=>r.every((v,x)=>v===t.mat[y][x]))));
  if(!o||used.has(o))throw Error("3Dピースの元ページを特定できません");
  used.add(o);return o
 };
 const turn=(m,target)=>C.rots(m).findIndex(a=>a.every((r,y)=>r.every((v,x)=>v===target[y][x])));
 const lift=ease(progress/.23),sort=ease((progress-.25)/.30),join=clamp((progress-.55)/.40);
 const cols=aspect/.71<1.05?2:3,rows=6/cols,faceSlot=Math.min((2*aspect-.10)/cols,1.19/rows),faceSize=faceSlot*.79;
 for(let i=0;i<6;i++){
  const f=d.faces[i],h=f.tiles[0].mat.length-2,step=faceSize/(2*h),cx=(i%cols-(cols-1)/2)*faceSlot,cy=-.27+(Math.floor(i/cols)-(rows-1)/2)*faceSlot;
  const gap=faceSlot*.055*(1-ease(clamp(join*7-i)));
  f.tiles.forEach((t,q)=>{
   const o=find(t,outer),n=t.mat.length,offsetX=(q&1)*h-1,offsetY=(q>>1)*h-1;
   targets.set(o,{x:cx-faceSize/2+(offsetX+n/2)*step+((q&1)?gap:-gap),y:cy-faceSize/2+(offsetY+n/2)*step+((q>>1)?gap:-gap),w:n*step,h:n*step,rotation:turn(o.m,t.mat),color:colors[i]})
  })
 }
 const trayAspect=aspect/.29,tc=Math.max(1,Math.ceil(Math.sqrt(d.sheets.length*trayAspect))),tr=Math.ceil(d.sheets.length/tc),slot=Math.min(.50/tr,(2*aspect-.12)/tc);
 d.sheets.forEach((sh,k)=>{
  const cx=(k%tc-(tc-1)/2)*slot,cy=.71+(Math.floor(k/tc)-(tr-1)/2)*slot,bs=slot*.68;
  if(sh.parts){
   for(const part of sh.parts){
    const o=find(part,inner),q=part.q,n=part.mat.length,ss=bs*.45;
    targets.set(o,{x:cx+((q&1)?1:-1)*bs*.26,y:cy+((q>>1)?1:-1)*bs*.26,w:ss,h:ss,rotation:turn(o.m,part.mat),color:teal})
   }
  }else{
   const o=find({mat:sh.mat},inner);
   targets.set(o,{x:cx,y:cy,w:bs,h:bs,rotation:turn(o.m,sh.mat),color:teal})
  }
 });
 for(const o of source){
  const dest=targets.get(o),n=o.m.length,ox=(o.x+o.w/2-.5)*2*aspect,oy=(o.y+o.h/2-.5)*2;
  if(!dest)throw Error("元の輪郭に対応する3Dパーツがありません");
  let rot=dest.rotation*Math.PI/2;if(rot>Math.PI)rot-=2*Math.PI;
  const x=mix(ox,dest.x,sort),y=mix(oy,dest.y,sort),w=mix(o.w*2*aspect,dest.w,sort),h=mix(o.h*2,dest.h,sort);
  const angle=.16*lift*(1-sort),par=pose([x,y,0],angle,angle*.5,rot*sort);
  const color=mix3(C.isOuter(o.m)?[.365,.537,.620]:[.345,.659,.584],dest.color,sort);
  out.push({m:o.m,model:mul(mirror,local(par,-w/2,-h/2,0,w/n,h/n,Math.min(w,h)*.035*lift+.00001)),color,alpha:1,name:"source_piece",emissive:false})
 }
 const label=progress<.25?"3D / OUTLINE EXTRUSION":progress<.55?"3D / ARRANGING PIECES":"3D / FACE ASSEMBLY";
 const detail=progress<.25?"輪郭の位置を保ったまま厚みを生成":progress<.55?"元ページの形状から接合先へ移動":"外枠 "+Math.min(6,Math.floor(join*7))+" / 6 面";
 return {objects:out,waiting:d.sheets.map((_,k)=>({k})),mode:"source",label,detail,placed:0,total:d.sheets.length}
}
// The model is built around world origin (0,0,0). Orbit around that fixed
// point, rather than an offset chosen to frame the temporary open lid.
function orbitCamera(mode,aspect,yaw,pitch,zoom=1,open=false){
 const angle=.76,galleryDistance=aspect<1.05?Math.max(10.5,6.6/aspect):Math.max(8.0,10.4/aspect);
 const cubeDistance=open?Math.max(8.5,8.8/aspect):Math.max(6.7,7.3/aspect),boardDistance=Math.max(4.6,4.6/aspect);
 const dist=(mode==="gallery"?galleryDistance:mode==="board"?boardDistance:cubeDistance)/zoom;
 const target=[0,0,0],a=mode==="gallery"||mode==="board"?yaw*.42:yaw,b=mode==="gallery"||mode==="board"?pitch*.58:pitch;
 const eye=[Math.sin(a)*Math.cos(b)*dist,Math.sin(b)*dist,Math.cos(a)*Math.cos(b)*dist];
 return {eye,target,dist,vp:mul(projection(angle,aspect,.03,100),view(eye,target))}
}
function shader(gl,kind,src){
 let s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s
}
function create(canvas){
 let gl=canvas.getContext("webgl",{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true});
 if(!gl)throw Error("WebGLを利用できません");
 const vs=shader(gl,gl.VERTEX_SHADER,"attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uVP;varying vec3 vN;void main(){vN=normalize(mat3(uM)*aN);gl_Position=uVP*uM*vec4(aP,1.0);}");
 const fs=shader(gl,gl.FRAGMENT_SHADER,"precision mediump float;varying vec3 vN;uniform vec3 uC;uniform float uA;uniform float uE;void main(){vec3 n=normalize(vN);float l=mix(0.50+0.50*abs(dot(n,normalize(vec3(-0.4,0.8,0.65)))),1.0,uE);gl_FragColor=vec4(uC*l,uA);}");
 let prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.deleteShader(vs);gl.deleteShader(fs);
 const ap=gl.getAttribLocation(prog,"aP"),an=gl.getAttribLocation(prog,"aN"),um=gl.getUniformLocation(prog,"uM"),uvp=gl.getUniformLocation(prog,"uVP"),uc=gl.getUniformLocation(prog,"uC"),ua=gl.getUniformLocation(prog,"uA"),ue=gl.getUniformLocation(prog,"uE");
 // Batched screen-space light sprites at true 3D hole centers. Drawn after
 // the translucent shell so the interior points remain visible through it.
 const pvs=shader(gl,gl.VERTEX_SHADER,"attribute vec3 aP;attribute vec3 aC;uniform mat4 uVP;uniform float uSize;varying vec3 vC;void main(){vC=aC;gl_Position=uVP*vec4(aP,1.0);gl_PointSize=uSize;}");
 const pfs=shader(gl,gl.FRAGMENT_SHADER,"precision mediump float;varying vec3 vC;uniform float uGlow;void main(){float r=length(gl_PointCoord-vec2(.5))*2.0;float halo=exp(-r*r*5.0)*.65;float core=1.0-smoothstep(.18,.42,r);float a=max(halo,core)*uGlow;if(r>1.0)discard;gl_FragColor=vec4(mix(vC,vec3(1.0),core*.65),a);}");
 const pp=gl.createProgram();gl.attachShader(pp,pvs);gl.attachShader(pp,pfs);gl.linkProgram(pp);if(!gl.getProgramParameter(pp,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pp));gl.deleteShader(pvs);gl.deleteShader(pfs);
 const pa=gl.getAttribLocation(pp,"aP"),pc=gl.getAttribLocation(pp,"aC"),pvp=gl.getUniformLocation(pp,"uVP"),psz=gl.getUniformLocation(pp,"uSize"),pglow=gl.getUniformLocation(pp,"uGlow"),pb=gl.createBuffer();
 let cache=new Map(),current=null;
 function reset(){for(let b of cache.values())gl.deleteBuffer(b.buffer);cache.clear();current=null}
 function buffer(m){
  if(cache.has(m))return cache.get(m);
  const data=meshData(m),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  const info={buffer:b,count:data.length/6};cache.set(m,info);return info
 }
 function render(d,stage,p,yaw,pitch,zoom=1,opaque=false,source=null){
  if(current!==d){reset();current=d}
  const fullW=canvas.width,fullH=canvas.height,fromPages=stage===1&&source?.length,hasTray=stage<4&&!fromPages,inventoryH=hasTray?Math.round(fullH*.29):0,mainH=fullH-inventoryH;
  const aspect=Math.max(.1,fullW/Math.max(1,mainH)),sc=fromPages?pageScene(d,source,p,aspect):scene(d,stage,p,{opaque,aspect}),angle=.76;
  const cam=orbitCamera(sc.mode,aspect,yaw,pitch,zoom,stage<4),eye=cam.eye;
  const vp=fromPages?[1/aspect,0,0,0,0,1,0,0,0,0,-.1,0,0,0,0,1]:cam.vp;
  gl.viewport(0,0,fullW,fullH);gl.clearColor(.035,.065,.088,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.viewport(0,inventoryH,fullW,mainH);
  gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniformMatrix4fv(uvp,false,new Float32Array(vp));
  function draw(o){
   const b=buffer(o.m);gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(an);
   gl.vertexAttribPointer(ap,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(an,3,gl.FLOAT,false,24,12);
   gl.uniformMatrix4fv(um,false,new Float32Array(o.model));gl.uniform3fv(uc,new Float32Array(o.color));gl.uniform1f(ua,o.alpha);gl.uniform1f(ue,o.emissive?1:0);gl.drawArrays(gl.TRIANGLES,0,b.count)
  }
  const opaqueObjects=sc.objects.filter(o=>o.alpha>=.999&&!o.emissive),trans=sc.objects.filter(o=>o.alpha<.999&&!o.emissive);
  function distance(o){let n=o.m.length,p=point(o.model,[n/2,n/2,0]),r=sub(eye,p);return dot(r,r)}
  gl.depthMask(true);opaqueObjects.forEach(draw);
  gl.depthMask(false);trans.sort((a,b)=>distance(b)-distance(a)).forEach(draw);
  gl.depthMask(true);
  const lights=sc.objects.filter(o=>o.name==="hole_light");
  if(lights.length){
   const data=new Float32Array(lights.length*6);
   lights.forEach((o,i)=>{data.set(point(o.model,[.5,.5,0]),i*6);data.set(o.color,i*6+3)});
   gl.useProgram(pp);gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
   gl.enableVertexAttribArray(pa);gl.enableVertexAttribArray(pc);gl.vertexAttribPointer(pa,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(pc,3,gl.FLOAT,false,24,12);
   gl.uniformMatrix4fv(pvp,false,new Float32Array(vp));
   const dpr=fullW/Math.max(1,canvas.getBoundingClientRect().width),size=Math.max(4.5,Math.min(11,120/Math.sqrt(lights.length)));
   gl.uniform1f(psz,size*dpr);gl.uniform1f(pglow,sc.glow??1);
   gl.depthMask(false);if(!opaque)gl.disable(gl.DEPTH_TEST);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.drawArrays(gl.POINTS,0,lights.length);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.useProgram(prog);
  }
  // Inventory is a fixed-camera, model-based overview. No scrolling or
  // hiding of unplaced sheets. Every waiting piece has its own grid slot.
  const tray=sc.waiting;
  if(hasTray){
   gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,fullW,inventoryH);gl.clearColor(.055,.095,.12,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
   gl.viewport(0,0,fullW,inventoryH);
   const ar=fullW/Math.max(1,inventoryH),cols=Math.max(1,Math.ceil(Math.sqrt(d.sheets.length*ar))),rows=Math.ceil(d.sheets.length/cols),slot=Math.min(2.7/rows,2.7*ar/cols);
   const proj=[1/(1.35*ar),0,0,0,0,1/1.35,0,0,0,0,-.1,0,0,0,0,1];
   gl.uniformMatrix4fv(uvp,false,new Float32Array(proj));
   for(const w of tray){
    const sh=d.sheets[w.k],m=sheetMetrics(d,sh),x=(w.k%cols-(cols-1)/2)*slot,y=((rows-1)/2-Math.floor(w.k/cols))*slot,ss=slot*.37;
    const parent=mul(T(x,y,0),mul(RX(-.20),S(ss,-ss,ss))),color=w.active?gold:teal;
    if(sh.parts&&w.partsProgress<1){
     for(const part of sh.parts){
      const q=part.q,n=part.mat.length,h=n-2,gap=.16*(1-ease(w.partsProgress));
      const px=d.geometry?m.ox+(q&1)*h*m.sx:m.ox+((q&1)*15-2)*m.sx,py=d.geometry?m.oy+(q>>1)*h*m.sy:m.oy+((q>>1)*15-2)*m.sy;
      draw({m:part.mat,model:local(parent,px+((q&1)?gap:-gap),py+((q>>1)?gap:-gap),0,m.sx,m.sy,m.thickness),color,alpha:1});
     }
    }else draw({m:sh.mat,model:local(parent,m.ox,m.oy,0,m.sx,m.sy,m.thickness),color,alpha:1});
   }
  }
  return {label:sc.label,detail:sc.detail,meshes:sc.objects.filter(o=>!o.emissive).length,triangles:sc.objects.filter(o=>!o.emissive).reduce((n,o)=>n+buffer(o.m).count/3,0),waiting:sc.waiting.length,placed:sc.placed,total:sc.total,active:sc.active,pageLayout:!!fromPages&&p<.55}

 }
 return {render,reset,dispose(){reset();gl.deleteBuffer(pb);gl.deleteProgram(pp);gl.deleteProgram(prog)}}
}
// Same 3D geometry as the rendered scene, in final assembled position.
// Separate OBJ objects retain the individual pieces and sheets.
function obj(d){
 let lines=["# GeoCipher assembled geometry","# Units: normalized cube (side length 2)"],base=1;
 for(const o of scene(d,4,1,{opaque:true,exporting:true}).objects){
  const a=meshData(o.m);lines.push("o "+o.name);
  for(let i=0;i<a.length;i+=6){let p=point(o.model,[a[i],a[i+1],a[i+2]]);lines.push("v "+p.map(v=>v.toFixed(6)).join(" "))}
  // Mirror to Y-up flips winding; reverse every triangle in OBJ.
  for(let i=0;i<a.length/6;i+=3)lines.push("f "+(base+i)+" "+(base+i+2)+" "+(base+i+1));
  base+=a.length/6
 }
 return lines.join("\n")+"\n"
}
return {create,meshData,scene,pageScene,obj,point,orbitCamera}
})();