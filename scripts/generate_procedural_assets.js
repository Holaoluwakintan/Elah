#!/usr/bin/env node
'use strict';
/*
 * Generate original procedural hero/enemy GLB prototypes.
 * Geometry, palette, hierarchy and animation keyframes are authored here;
 * no external model/texture/mocap/licence is used. Output is deterministic.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets/procedural');

const PRESETS = {
  hero: { height: 1.78, build: 1.0, skin: [0.60,0.41,0.27,1], hair: [0.11,0.07,0.05,1], tunic: [0.48,0.35,0.20,1], trim: [0.85,0.66,0.29,1], armour: [0.54,0.42,0.23,1], beard: 0.55, weapon: 'sword' },
  enemy: { height: 1.86, build: 1.12, skin: [0.54,0.35,0.24,1], hair: [0.07,0.05,0.04,1], tunic: [0.29,0.23,0.29,1], trim: [0.72,0.29,0.23,1], armour: [0.42,0.35,0.29,1], beard: 0.8, weapon: 'spear' },
};

function box(w, h, d) {
  const x=w/2,y=h/2,z=d/2;
  const faces=[
    [[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]],[0,0,1]],
    [[[x,-y,-z],[-x,-y,-z],[-x,y,-z],[x,y,-z]],[0,0,-1]],
    [[[x,-y,z],[x,-y,-z],[x,y,-z],[x,y,z]],[1,0,0]],
    [[[-x,-y,-z],[-x,-y,z],[-x,y,z],[-x,y,-z]],[-1,0,0]],
    [[[-x,y,z],[x,y,z],[x,y,-z],[-x,y,-z]],[0,1,0]],
    [[[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z]],[0,-1,0]],
  ];
  const pos=[],nor=[],idx=[];
  faces.forEach(([verts,n],f)=>{ verts.forEach(v=>{pos.push(...v);nor.push(...n);}); const b=f*4; idx.push(b,b+1,b+2,b,b+2,b+3); });
  return { pos, nor, idx };
}
function cylinder(rTop, rBottom, h, seg = 14) {
  const pos=[],nor=[],idx=[];
  for(let i=0;i<=seg;i++){
    const a=i/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
    pos.push(rBottom*c,-h/2,rBottom*s, rTop*c,h/2,rTop*s);
    nor.push(c,0,s,c,0,s);
  }
  for(let i=0;i<seg;i++){const b=i*2;idx.push(b,b+2,b+1,b+1,b+2,b+3);}
  const top=pos.length/3; pos.push(0,h/2,0); nor.push(0,1,0);
  const bot=pos.length/3; pos.push(0,-h/2,0); nor.push(0,-1,0);
  for(let i=0;i<seg;i++){idx.push(top,i*2+3,i*2+1);idx.push(bot,i*2,i*2+2);}
  return {pos,nor,idx};
}
function sphere(r, w=16, h=12) {
  const pos=[],nor=[],idx=[];
  for(let y=0;y<=h;y++){
    const v=y/h, phi=v*Math.PI;
    for(let x=0;x<=w;x++){
      const u=x/w, theta=u*Math.PI*2;
      const nx=-Math.cos(theta)*Math.sin(phi), ny=Math.cos(phi), nz=Math.sin(theta)*Math.sin(phi);
      pos.push(r*nx,r*ny,r*nz); nor.push(nx,ny,nz);
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=y*(w+1)+x,b=a+w+1; idx.push(a,b,a+1,b,b+1,a+1);
  }
  return {pos,nor,idx};
}
function cone(r,h,seg=14){ return cylinder(0.001,r,h,seg); }
function transform(geo, tx=0,ty=0,tz=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
  const cx=Math.cos(rx),sx2=Math.sin(rx),cy=Math.cos(ry),sy2=Math.sin(ry),cz=Math.cos(rz),sz2=Math.sin(rz);
  const rot=v=>{
    let [x,y,z]=v;
    [y,z]=[y*cx-z*sx2,y*sx2+z*cx];
    [x,z]=[x*cy+z*sy2,-x*sy2+z*cy];
    [x,y]=[x*cz-y*sz2,x*sz2+y*cz];
    return [x,y,z];
  };
  const pos=[],nor=[];
  for(let i=0;i<geo.pos.length;i+=3){
    const p=rot([geo.pos[i]*sx,geo.pos[i+1]*sy,geo.pos[i+2]*sz]);
    pos.push(p[0]+tx,p[1]+ty,p[2]+tz);
    const n=rot([geo.nor[i],geo.nor[i+1],geo.nor[i+2]]);
    const l=Math.hypot(...n)||1; nor.push(n[0]/l,n[1]/l,n[2]/l);
  }
  return {pos,nor,idx:[...geo.idx]};
}
function merge(parts){
  const pos=[],nor=[],idx=[];let base=0;
  for(const g of parts){pos.push(...g.pos);nor.push(...g.nor);idx.push(...g.idx.map(i=>i+base));base+=g.pos.length/3;}
  return {pos,nor,idx};
}

function buildActor(id){
  const spec=PRESETS[id], s=spec.height/1.78, b=spec.build;
  const materials=[
    {name:'skin',pbrMetallicRoughness:{baseColorFactor:spec.skin,roughnessFactor:.68,metallicFactor:.02}},
    {name:'hair',pbrMetallicRoughness:{baseColorFactor:spec.hair,roughnessFactor:.92,metallicFactor:0}},
    {name:'tunic',pbrMetallicRoughness:{baseColorFactor:spec.tunic,roughnessFactor:.94,metallicFactor:0}},
    {name:'trim',pbrMetallicRoughness:{baseColorFactor:spec.trim,roughnessFactor:.72,metallicFactor:.18}},
    {name:'armour',pbrMetallicRoughness:{baseColorFactor:spec.armour,roughnessFactor:.48,metallicFactor:.55}},
    {name:'dark',pbrMetallicRoughness:{baseColorFactor:[.14,.10,.07,1],roughnessFactor:.9,metallicFactor:0}},
  ];
  const M={skin:0,hair:1,tunic:2,trim:3,armour:4,dark:5};
  const nodes=[],meshes=[],geometries=[];
  const addNode=(name,parent,translation=[0,0,0])=>{
    const idx=nodes.length;nodes.push({name,translation,children:[]});
    if(parent!==null)nodes[parent].children.push(idx);
    return idx;
  };
  const addMesh=(node,parts)=>{
    const primitives=parts.map(([geo,mat])=>{
      const gi=geometries.length;geometries.push(geo);
      return {geometry:gi,material:mat};
    });
    const mi=meshes.length;meshes.push({name:nodes[node].name,primitives});
    nodes[node].mesh=mi;
  };
  const root=addNode('root',null);
  const pelvis=addNode('pelvis',root,[0,.96*s,0]);
  addMesh(pelvis,[
    [transform(sphere(.19*s),0,0,0,1.05*b,.72,.78),M.tunic],
    [transform(cylinder(.20*s*b,.27*s*b,.34*s,18),0,-.17*s,0),M.tunic],
    [transform(cylinder(.205*s*b,.205*s*b,.045*s,18),0,.08*s,0),M.trim],
  ]);
  const torso=addNode('torso',pelvis,[0,.10*s,0]);
  addMesh(torso,[
    [transform(sphere(.24*s,20,14),0,.25*s,0,1.08*b,1.18,.72),M.armour],
    [transform(cylinder(.13*s*b,.19*s*b,.24*s,16),0,.02*s,0),M.tunic],
    ...[-2,-1,0,1,2].map(i=>[transform(box(.055*s,.20*s,.018*s),i*.075*s*b,.28*s,.165*s),M.trim]),
  ]);
  const head=addNode('head',torso,[0,.56*s,0]);
  const headParts=[
    [transform(sphere(.145*s,24,18),0,.10*s,0,.88,1.08,.94),M.skin],
    [transform(sphere(.148*s,20,12),0,.16*s,-.018*s,.92,.78,.96),M.hair],
    [transform(cone(.085*s,.24*s*spec.beard,14),0,-.035*s,.085*s,1,1,1,Math.PI),M.hair],
    [transform(sphere(.018*s,10,8),-.052*s,.115*s,.128*s),M.dark],
    [transform(sphere(.018*s,10,8),.052*s,.115*s,.128*s),M.dark],
    [transform(cone(.026*s,.075*s,10),0,.075*s,.145*s,1,1,1,Math.PI/2),M.skin],
  ];
  if(id==='hero')headParts.push([transform(cylinder(.15*s,.15*s,.045*s,20),0,.17*s,0),M.trim]);
  else for(let i=-3;i<=3;i++)headParts.push([transform(cone(.028*s,.30*s,8),i*.045*s,.34*s,-.02*s,1,1,1,0,0,-i*.16),i%2?M.trim:M.armour]);
  addMesh(head,headParts);
  const jointIndex={root,pelvis,torso,head};
  for(const side of ['L','R']){
    const sign=side==='L'?-1:1;
    const upper=addNode(`upperArm${side}`,torso,[sign*.27*s*b,.43*s,0]);
    addMesh(upper,[
      [transform(sphere(.105*s,16,12),0,.01*s,0,1,.82,1),M.armour],
      [transform(cylinder(.062*s*b,.052*s*b,.30*s,14),0,-.16*s,0),M.skin],
    ]);
    const fore=addNode(`forearm${side}`,upper,[0,-.31*s,0]);
    const foreParts=[
      [transform(cylinder(.052*s*b,.043*s*b,.28*s,14),0,-.14*s,0),M.skin],
      [transform(cylinder(.062*s,.058*s,.10*s,14),0,-.20*s,0),M.armour],
    ];
    if(side==='L')foreParts.push(
      [transform(cylinder(.30*s,.30*s,.035*s,28),-.10*s,-.18*s,.08*s,1,1,1,0,0,Math.PI/2),M.armour],
      [transform(sphere(.075*s,16,12),-.13*s,-.18*s,.08*s),M.trim],
    );
    addMesh(fore,foreParts);
    const hand=addNode(`hand${side}`,fore,[0,-.30*s,0]);
    const handParts=[[transform(sphere(.055*s,14,10),0,-.025*s,0,.82,1.15,.9),M.skin]];
    if(side==='R'&&spec.weapon==='sword')handParts.push(
      [transform(cylinder(.018*s,.022*s,.18*s,10),0,-.08*s,0),M.dark],
      [transform(box(.16*s,.025*s,.035*s),0,-.17*s,0),M.trim],
      [transform(box(.045*s,.72*s,.012*s),0,-.55*s,0),M.armour],
    );
    if(side==='R'&&spec.weapon==='spear')handParts.push(
      [transform(cylinder(.018*s,.022*s,1.65*s,10),0,-.45*s,0),M.dark],
      [transform(cone(.045*s,.24*s,12),0,-1.38*s,0,1,1,1,Math.PI),M.armour],
    );
    addMesh(hand,handParts);
    const thigh=addNode(`thigh${side}`,pelvis,[sign*.11*s*b,-.05*s,0]);
    addMesh(thigh,[[transform(cylinder(.085*s*b,.066*s*b,.42*s,16),0,-.21*s,0),M.skin]]);
    const shin=addNode(`shin${side}`,thigh,[0,-.43*s,0]);
    addMesh(shin,[
      [transform(cylinder(.064*s*b,.047*s*b,.40*s,16),0,-.20*s,0),M.skin],
      [transform(cylinder(.072*s,.062*s,.18*s,14),0,-.16*s,.012*s),M.armour],
    ]);
    const foot=addNode(`foot${side}`,shin,[0,-.41*s,0]);
    addMesh(foot,[[transform(box(.095*s,.045*s,.24*s),0,-.025*s,.055*s),M.dark]]);
    Object.assign(jointIndex,{[`upperArm${side}`]:upper,[`forearm${side}`]:fore,[`hand${side}`]:hand,[`thigh${side}`]:thigh,[`shin${side}`]:shin,[`foot${side}`]:foot});
  }
  // Compact original keyframe clips. Euler XYZ -> quaternion.
  const clips={
    idle:{duration:2.4,keys:{torso:[[0,.03,0,0],[1.2,.055,.02,0],[2.4,.03,0,0]],head:[[0,0,0,0],[1.2,.02,.06,0],[2.4,0,0,0]],upperArmL:[[0,.08,0,.10],[1.2,.12,0,.13],[2.4,.08,0,.10]],upperArmR:[[0,.08,0,-.10],[1.2,.04,0,-.13],[2.4,.08,0,-.10]]}},
    walk:{duration:.9,keys:{upperArmL:[[0,-.45,0,.08],[.45,.45,0,.08],[.9,-.45,0,.08]],upperArmR:[[0,.45,0,-.08],[.45,-.45,0,-.08],[.9,.45,0,-.08]],thighL:[[0,.55,0,.02],[.45,-.55,0,.02],[.9,.55,0,.02]],thighR:[[0,-.55,0,-.02],[.45,.55,0,-.02],[.9,-.55,0,-.02]],shinL:[[0,.15,0,0],[.45,.75,0,0],[.9,.15,0,0]],shinR:[[0,.75,0,0],[.45,.15,0,0],[.9,.75,0,0]]}},
    run:{duration:.62,keys:{torso:[[0,.22,-.12,0],[.31,.22,.12,0],[.62,.22,-.12,0]],upperArmL:[[0,-.85,0,.12],[.31,.75,0,.12],[.62,-.85,0,.12]],upperArmR:[[0,.75,0,-.12],[.31,-.85,0,-.12],[.62,.75,0,-.12]],thighL:[[0,.95,0,.03],[.31,-.85,0,.03],[.62,.95,0,.03]],thighR:[[0,-.85,0,-.03],[.31,.95,0,-.03],[.62,-.85,0,-.03]]}},
    attack:{duration:.58,keys:{torso:[[0,.05,-.35,0],[.26,.28,.42,0],[.58,.08,0,0]],upperArmR:[[0,-2.15,0,-.55],[.26,.85,0,-.18],[.58,.08,0,-.10]],forearmR:[[0,-.65,0,0],[.26,-.12,0,0],[.58,-.18,0,0]]}},
    parry:{duration:.45,keys:{torso:[[0,.12,.28,0],[.45,.05,0,0]],upperArmL:[[0,-.95,0,.65],[.45,.08,0,.10]],forearmL:[[0,-.75,0,0],[.45,-.18,0,0]]}},
    dodge:{duration:.55,keys:{pelvis:[[0,.45,0,.25],[.55,0,0,0]],torso:[[0,.65,.2,.2],[.55,.05,0,0]],thighL:[[0,.9,0,.15],[.55,.03,0,.03]],shinL:[[0,1.15,0,0],[.55,.05,0,0]]}},
    hit:{duration:.42,keys:{torso:[[0,-.28,.28,.12],[.42,.05,0,0]],head:[[0,-.35,.18,0],[.42,0,0,0]]}},
    death:{duration:1.15,keys:{pelvis:[[0,0,0,0],[1.15,-1.25,.25,.35]],torso:[[0,.05,0,0],[1.15,-.45,.35,.25]],head:[[0,0,0,0],[1.15,-.55,.3,0]]}},
    victory:{duration:1.5,keys:{upperArmR:[[0,.08,0,-.10],[.82,-2.85,0,-.25],[1.5,-2.55,0,-.18]],head:[[0,0,0,0],[.82,-.18,0,0],[1.5,-.10,0,0]]}},
    sling:{duration:.75,keys:{torso:[[0,.08,-.42,0],[.41,.22,.48,0],[.75,.05,0,0]],upperArmR:[[0,-2.45,0,-.35],[.41,.65,0,-.25],[.75,.08,0,-.10]]}},
    prayer:{duration:2.8,keys:{torso:[[0,.38,0,0],[1.4,.34,0,0],[2.8,.38,0,0]],upperArmL:[[0,-.72,0,.22],[1.4,-.78,0,.18],[2.8,-.72,0,.22]],upperArmR:[[0,-.72,0,-.22],[1.4,-.78,0,-.18],[2.8,-.72,0,-.22]],forearmL:[[0,-1.25,0,0],[1.4,-1.32,0,0],[2.8,-1.25,0,0]],forearmR:[[0,-1.25,0,0],[1.4,-1.32,0,0],[2.8,-1.25,0,0]]}},
    stagger:{duration:.7,keys:{torso:[[0,-.32,-.35,.22],[.7,.08,0,0]],head:[[0,-.42,-.25,.15],[.7,0,0,0]],upperArmL:[[0,-.85,0,.95],[.7,.12,0,.14]],upperArmR:[[0,.75,0,-.85],[.7,.12,0,-.14]]}},
  };
  return {spec,materials,nodes,meshes,geometries,jointIndex,clips};
}
function quat([x,y,z]){
  const cx=Math.cos(x/2),sx=Math.sin(x/2),cy=Math.cos(y/2),sy=Math.sin(y/2),cz=Math.cos(z/2),sz=Math.sin(z/2);
  return [sx*cy*cz+cx*sy*sz,cx*sy*cz-sx*cy*sz,cx*cy*sz+sx*sy*cz,cx*cy*cz-sx*sy*sz];
}
function align4(n){return (n+3)&~3;}
function writeGlb(id){
  const actor=buildActor(id);
  const chunks=[];let offset=0;
  const bufferViews=[],accessors=[];
  const addBuffer=(typed,type,componentType,count,min,max)=>{
    const buf=Buffer.from(typed.buffer,typed.byteOffset,typed.byteLength);
    const pad=align4(offset)-offset;
    if(pad){chunks.push(Buffer.alloc(pad));offset+=pad;}
    const view=bufferViews.length;
    bufferViews.push({buffer:0,byteOffset:offset,byteLength:buf.length});
    chunks.push(buf);offset+=buf.length;
    const acc={bufferView:view,componentType,count,type};
    if(min)acc.min=min;if(max)acc.max=max;
    accessors.push(acc);return accessors.length-1;
  };
  const meshes=actor.meshes.map(mesh=>({name:mesh.name,primitives:mesh.primitives.map(p=>{
    const g=actor.geometries[p.geometry];
    const pos=new Float32Array(g.pos),nor=new Float32Array(g.nor),idx=new Uint32Array(g.idx);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<pos.length;i+=3)for(let a=0;a<3;a++){min[a]=Math.min(min[a],pos[i+a]);max[a]=Math.max(max[a],pos[i+a]);}
    return {attributes:{POSITION:addBuffer(pos,'VEC3',5126,pos.length/3,min,max),NORMAL:addBuffer(nor,'VEC3',5126,nor.length/3)},indices:addBuffer(idx,'SCALAR',5125,idx.length),material:p.material};
  })}));
  const animations=Object.entries(actor.clips).map(([name,clip])=>{
    const samplers=[],channels=[];
    for(const [joint,keys] of Object.entries(clip.keys)){
      const times=new Float32Array(keys.map(k=>k[0]));
      const values=new Float32Array(keys.flatMap(k=>quat(k.slice(1))));
      const input=addBuffer(times,'SCALAR',5126,times.length,[Math.min(...times)],[Math.max(...times)]);
      const output=addBuffer(values,'VEC4',5126,keys.length);
      const sampler=samplers.length;samplers.push({input,output,interpolation:'LINEAR'});
      channels.push({sampler,target:{node:actor.jointIndex[joint],path:'rotation'}});
    }
    return {name,samplers,channels};
  });
  const bin=Buffer.concat(chunks);
  const gltf={
    asset:{version:'2.0',generator:'ELAH original procedural asset generator',copyright:'Original procedural prototype authored for ELAH; no external assets.'},
    scene:0,scenes:[{nodes:[0],name:`procedural-${id}`}],
    nodes:actor.nodes.map(n=>{const out={name:n.name};if(n.translation.some(v=>v!==0))out.translation=n.translation;if(n.children.length)out.children=n.children;if(n.mesh!==undefined)out.mesh=n.mesh;return out;}),
    meshes,materials:actor.materials,animations,accessors,bufferViews,
    buffers:[{byteLength:bin.length}],
    extras:{provenance:'Original procedural geometry/materials/animation authored in scripts/generate_procedural_assets.js',preset:id,spec:actor.spec},
  };
  let json=Buffer.from(JSON.stringify(gltf));
  json=Buffer.concat([json,Buffer.alloc(align4(json.length)-json.length,0x20)]);
  const binPadded=Buffer.concat([bin,Buffer.alloc(align4(bin.length)-bin.length)]);
  const header=Buffer.alloc(12);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+json.length+8+binPadded.length,8);
  const jsonHeader=Buffer.alloc(8);jsonHeader.writeUInt32LE(json.length,0);jsonHeader.writeUInt32LE(0x4e4f534a,4);
  const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(binPadded.length,0);binHeader.writeUInt32LE(0x004e4942,4);
  const file=Buffer.concat([header,jsonHeader,json,binHeader,binPadded]);
  const triangles=actor.geometries.reduce((n,g)=>n+g.idx.length/3,0);
  return {file,triangles,meshes:meshes.length,nodes:actor.nodes.length,animations:animations.map(a=>a.name)};
}
function generate(){
  fs.mkdirSync(OUT,{recursive:true});
  const entries=[];
  for(const id of Object.keys(PRESETS)){
    const result=writeGlb(id);
    const rel=`assets/procedural/${id}-prototype.glb`;
    fs.writeFileSync(path.join(ROOT,rel),result.file);
    entries.push({id,path:rel,bytes:result.file.length,sha256:crypto.createHash('sha256').update(result.file).digest('hex'),triangles:result.triangles,meshes:result.meshes,nodes:result.nodes,animations:result.animations,provenance:'Original procedural; no external assets'});
  }
  const manifest={schema:1,generator:'scripts/generate_procedural_assets.js',entries};
  fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
if(require.main===module){
  const manifest=generate();
  for(const e of manifest.entries)console.log(`✓ ${e.path}: ${e.bytes} bytes, ${e.triangles} triangles, ${e.animations.length} clips`);
}
module.exports={generate,writeGlb,PRESETS};
