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
const teal=[.33,.79,.68],gold=[1,.73,.33],ring=[[1,1,1],[1,0,1],[1,1,1]];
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
 const out=[],n=d.sheets.length,geometry=d.geometry,split=d.sheets.some(s=>s.parts);
 const joinEnd=split?.29:0,insert=stage===3?clamp((progress-joinEnd)/(1-joinEnd)):stage===4?1:0;
 const close=d.socket?(stage===4?1:stage===3?ease((insert-.72)/.20):0):1;
 const lidOpen=stage===4?1-ease(progress/.30):1;
 // Hold representative holes instead of jumping through hundreds of targets.
 const exteriorPhase=stage===4&&d.direct&&progress>=.34&&progress<.55;
 const extIndex=10,activeFace=exteriorPhase?axes[extIndex/2]:null;
 const scanIndex=stage===4&&!exteriorPhase&&progress>=.55&&progress<.80?Math.floor((n-1)/2):null;
 const scanHole=0;
 const add=(m,model,color,alpha,name)=>out.push({m,model:mul(mirror,model),color,alpha,name});
 function face(i,parent,spread=0,p=1,alpha=1){
  const f=d.faces[i],h=f.tiles[0].mat.length-2,size=h*2,step=2/size;
  const thick=d.socket?Math.min(.048,3.2/d.grid):.044;
  for(let q=0;q<4;q++){
   const t=f.tiles[q],m=t.mat,w=m.length,dx=(q&1)*h-1,dy=(q>>1)*h-1,cx=-1+(dx+w/2)*step,cy=-1+(dy+w/2)*step;
   const angle=0; // already oriented; only slide the matching edges together
   const v=mul(parent,pose([cx+((q&1)?1:-1)*spread,cy+((q>>1)?1:-1)*spread,-spread*.2],0,0,angle));
   add(m,local(v,-w*step/2,-w*step/2,0,step,step,thick),activeFace===i?gold:colors[i],alpha,faceNames[i]+"_piece_"+(q+1))
  }
  if(activeFace===i&&f.dataHoles?.length){const h=f.dataHoles[extIndex%2];add(ring,local(parent,-1+(h.x-2)*step,-1+(h.y-2)*step,thick/2+.003,step,step,.006),gold,1,"scan_marker")}
 }
 if(stage===1){
  for(let i=0;i<6;i++){let p=ease((progress-.08)/.64);face(i,pose(gallery(i,options.aspect)),.19*(1-p),p,1)}
  return {objects:out,mode:"gallery",label:"3D / FACE ASSEMBLY",detail:"24 PIECES → 6 FACES"}
 }
 if(stage===3&&split&&progress<joinEnd){
  const idx=d.sheets.findIndex(s=>s.parts),sh=d.sheets[idx],p=ease((progress/joinEnd-.08)/.65);
  const metric=sheetMetrics(d,sh);
  if(sh.parts){
   for(let part of sh.parts){
    let q=part.q,m=part.mat,w=m.length,h=w-2;
    // Legacy v1 quarters include removable registration tabs. Use their
    // original geometry until they align, then show the actual sheet.
    if(!geometry&&p>.92)continue;
    let x=geometry?metric.ox+(q&1)*h*metric.sx:metric.ox+((q&1)*15-2)*metric.sx;
    let y=geometry?metric.oy+(q>>1)*h*metric.sy:metric.oy+((q>>1)*15-2)*metric.sy;
    let cx=x+w*metric.sx/2,cy=y+w*metric.sy/2,angle=0;
    let par=pose([cx+((q&1)?1:-1)*.24*(1-p),cy+((q>>1)?1:-1)*.24*(1-p),.06*(1-p)],0,0,angle);
    add(m,local(par,-w*metric.sx/2,-w*metric.sy/2,0,metric.sx,metric.sy,metric.thickness),teal,1,"sheet_"+idx+"_piece_"+q)
   }
  }
  if(!sh.parts||!geometry&&p>.92)add(sh.mat,local(I(),metric.ox,metric.oy,0,metric.sx,metric.sy,metric.thickness),teal,1,"sheet_"+idx);
  return {objects:out,mode:"board",label:"3D / INTERNAL PIECE ASSEMBLY",detail:"ONE SHEET SHOWN · "+n+" SHEETS RECONSTRUCTED"}
 }
 for(let i=0;i<6;i++){
  let p=stage===2?ease((progress-.10)/.65):1;
  let target=faceCenters[i].slice(),gap=d.socket&&i<2?.25*(1-close):0;
  if(i<2)target[2]+=Math.sign(target[2])*gap;
  if(i===4){target[0]+=2.18*lidOpen;target[1]-=.45*lidOpen;target[2]-=.1*lidOpen}
  const [rx,ry]=faceRot[i],pos=target.slice();
  // Begin close to the final frame. Avoid flying panels and camera zooms.
  if(stage===2)for(let j=0;j<3;j++)pos[j]+=faceCenters[i][j]*.42*(1-p);
  const alpha=options.opaque?1:stage===2?.64:i===4&&lidOpen>.1?.7:.30;
  face(i,pose(pos,rx,ry),0,1,alpha);
 }
 let inserted=0,active=-1;
 if(stage>=3){
  const insertion=d.socket?Math.min(1,insert/.72):insert;
  for(let k=0;k<n;k++){
   // Demonstrate the first sheet, then lower the rest together.
   const firstEnd=n===1?1:.42;
   let p=stage===4?1:k===0?clamp(insertion/firstEnd):clamp((insertion-firstEnd)/(1-firstEnd));
   if(p<=0)continue;
   if(p>=.999)inserted++;else active=k;
   const sh=d.sheets[k],m=sheetMetrics(d,sh),x=d.socket?sh.mount.x:-.84+1.68*(k+.5)/n;
   const lift=(1-ease(p))*1.12,par=pose([x,-lift,0],0,-Math.PI/2);
   const selected=(p<.999&&k===0)||k===scanIndex;
   add(sh.mat,local(par,m.ox,m.oy,0,m.sx,m.sy,m.thickness),selected?gold:teal,options.opaque?1:selected?.95:.83,"sheet_"+String(k+1).padStart(3,"0"));
   if(k===scanIndex){const [hx,hy]=sh.holes[scanHole];add(ring,local(par,m.ox+(hx-1)*m.sx,m.oy+(hy-1)*m.sy,m.thickness/2+.003,m.sx,m.sy,.006),gold,1,"scan_marker")}
  }
 }
 let label=stage===2?"3D / CUBE FRAME":stage===3?"3D / SHEET INSERTION":"3D / ASSEMBLED MODEL";
 let detail=stage===2?"ALIGNING THE TWELVE CUBE EDGES":inserted+" / "+n+" SHEETS";
 if(stage===3&&d.socket&&insert>=.72){label="3D / WALL SOCKET ENGAGEMENT";detail=close>.999?"ALL TABS SEATED":"ALIGNING WALL HOLES WITH TABS"}
 else if(stage===3&&active>=0)detail=inserted===0?"INSERTING FIRST SHEET":"INSERTING REMAINING SHEETS TOGETHER";
 if(stage===4){
  if(progress<.34){label="3D / CLOSING FRAME";detail="ALL "+n+" SHEETS POSITIONED"}
  else if(progress<.80){
   if(exteriorPhase){label="3D / DIRECT SURFACE READ";detail="EXAMPLE SURFACE HOLE · HEX "+d.faces[activeFace].dataHoles[extIndex%2].value.toString(16).toUpperCase()}
   else if(d.direct&&scanIndex!==null){label="3D / DIRECT HOLE READ";detail="EXAMPLE INTERIOR HOLE · HEX "+d.sheets[scanIndex].values[scanHole].toString(16).toUpperCase()}
   else{label=geometry?"3D / LEGACY OFFSET READ":"3D / HOLE READ";detail=d.holes+" DATA HOLES"}
  }else{label="3D / GEOMETRY DECODED";detail=(d.direct?d.outerDataCount+" OUTER + ":"")+d.holes+" INTERIOR HOLES · CRC VERIFIED"}
 }
 return {objects:out,mode:"cube",label,detail}
}
function shader(gl,kind,src){
 let s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s
}
function create(canvas){
 let gl=canvas.getContext("webgl",{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true});
 if(!gl)throw Error("WebGLを利用できません");
 const vs=shader(gl,gl.VERTEX_SHADER,"attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uVP;varying vec3 vN;void main(){vN=normalize(mat3(uM)*aN);gl_Position=uVP*uM*vec4(aP,1.0);}");
 const fs=shader(gl,gl.FRAGMENT_SHADER,"precision mediump float;varying vec3 vN;uniform vec3 uC;uniform float uA;void main(){vec3 n=normalize(vN);float l=0.50+0.50*abs(dot(n,normalize(vec3(-0.4,0.8,0.65))));gl_FragColor=vec4(uC*l,uA);}");
 let prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.deleteShader(vs);gl.deleteShader(fs);
 const ap=gl.getAttribLocation(prog,"aP"),an=gl.getAttribLocation(prog,"aN"),um=gl.getUniformLocation(prog,"uM"),uvp=gl.getUniformLocation(prog,"uVP"),uc=gl.getUniformLocation(prog,"uC"),ua=gl.getUniformLocation(prog,"uA");
 let cache=new Map(),current=null;
 function reset(){for(let b of cache.values())gl.deleteBuffer(b.buffer);cache.clear();current=null}
 function buffer(m){
  if(cache.has(m))return cache.get(m);
  const data=meshData(m),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  const info={buffer:b,count:data.length/6};cache.set(m,info);return info
 }
 function render(d,stage,p,yaw,pitch,zoom=1,opaque=false){
  if(current!==d){reset();current=d}
  const aspect=Math.max(.1,canvas.width/Math.max(1,canvas.height)),sc=scene(d,stage,p,{opaque,aspect}),angle=.76;
  const galleryDistance=aspect<1.05?Math.max(10.5,6.6/aspect):Math.max(8.0,10.4/aspect),cubeDistance=Math.max(6.7,7.3/aspect),boardDistance=Math.max(4.6,4.6/aspect);
  const dist=(sc.mode==="gallery"?galleryDistance:sc.mode==="board"?boardDistance:cubeDistance)/zoom;
  const target=sc.mode==="cube"?[.45,.25,0]:[0,0,0];
  // Orbit camera moves in 3D; the model matrices never depend on screen coordinates.
  const a=sc.mode==="gallery"||sc.mode==="board"?yaw*.42:yaw,b=sc.mode==="gallery"||sc.mode==="board"?pitch*.58:pitch;
  const eye=[target[0]+Math.sin(a)*Math.cos(b)*dist,target[1]+Math.sin(b)*dist,target[2]+Math.cos(a)*Math.cos(b)*dist];
  const vp=mul(projection(angle,aspect,.03,100),view(eye,target));
  gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.035,.065,.088,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniformMatrix4fv(uvp,false,new Float32Array(vp));
  function draw(o){
   const b=buffer(o.m);gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(an);
   gl.vertexAttribPointer(ap,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(an,3,gl.FLOAT,false,24,12);
   gl.uniformMatrix4fv(um,false,new Float32Array(o.model));gl.uniform3fv(uc,new Float32Array(o.color));gl.uniform1f(ua,o.alpha);gl.drawArrays(gl.TRIANGLES,0,b.count)
  }
  const opaqueObjects=sc.objects.filter(o=>o.alpha>=.999),trans=sc.objects.filter(o=>o.alpha<.999);
  function distance(o){let n=o.m.length,p=point(o.model,[n/2,n/2,0]),r=sub(eye,p);return dot(r,r)}
  gl.depthMask(true);opaqueObjects.forEach(draw);
  gl.depthMask(false);trans.sort((a,b)=>distance(b)-distance(a)).forEach(draw);
  gl.depthMask(true);
  return {label:sc.label,detail:sc.detail,meshes:sc.objects.length,triangles:sc.objects.reduce((n,o)=>n+buffer(o.m).count/3,0)}
 }
 return {render,reset,dispose(){reset();gl.deleteProgram(prog)}}
}
// Same 3D geometry as the rendered scene, in final assembled position.
// Separate OBJ objects retain the individual pieces and sheets.
function obj(d){
 let lines=["# GeoCipher assembled geometry","# Units: normalized cube (side length 2)"],base=1;
 for(const o of scene(d,4,1,{opaque:true}).objects){
  const a=meshData(o.m);lines.push("o "+o.name);
  for(let i=0;i<a.length;i+=6){let p=point(o.model,[a[i],a[i+1],a[i+2]]);lines.push("v "+p.map(v=>v.toFixed(6)).join(" "))}
  // Mirror to Y-up flips winding; reverse every triangle in OBJ.
  for(let i=0;i<a.length/6;i+=3)lines.push("f "+(base+i)+" "+(base+i+2)+" "+(base+i+1));
  base+=a.length/6
 }
 return lines.join("\n")+"\n"
}
return {create,meshData,scene,obj,point}
})();