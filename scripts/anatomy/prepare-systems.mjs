import { readFile,writeFile } from 'node:fs/promises';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BufferGeometry,Box3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { removeBridgeFaces, repairSmallHoles } from './body-surface.mjs';
import { withTissueColors } from './tissue-colors.mjs';
await MeshoptSimplifier.ready;
const doc={asset:{version:'2.0',copyright:'Z-Anatomy CC BY-SA 4.0; Human Reference Atlas / HuBMAP CC BY 4.0. Adapted asset CC BY-SA 4.0. See CREDITS.txt.'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[]};
const chunks=[],parts={};let offset=0;
const reduce=(p,i,n,error=.0005)=> i.length<=n*3?i:MeshoptSimplifier.simplify(i,p,3,n*3,error,['ErrorAbsolute','LockBorder'])[0];
function accessor(array,type,componentType,count,target,bounds){const index=doc.accessors.length;doc.accessors.push({bufferView:doc.bufferViews.length,type,componentType,count,...bounds});const b=Buffer.from(array.buffer,array.byteOffset,array.byteLength);doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:b.length,target});chunks.push(b);offset+=b.length;return index;}
function emit(name,system,p,ix,label,detail=false,lod=false,colors){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const index of ix)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[index*3+k]);max[k]=Math.max(max[k],p[index*3+k]);}
 const position=accessor(p,'VEC3',5126,p.length/3,34962,{min,max});const index=accessor(ix,'SCALAR',5125,ix.length,34963,{});const n=doc.meshes.length;
 const attributes={POSITION:position};
 if(colors)attributes.COLOR_0=accessor(colors,'VEC3',5126,colors.length/3,34962,{});
 doc.meshes.push({name,primitives:[{attributes,indices:index}]});doc.nodes.push({name,mesh:n,extras:{system,detail,...(lod?{displayOf:name.replace(/-lod$/,'')}:{})}});doc.scenes[0].nodes.push(n);
 if(!lod)parts[name]={system,label,detail,min,max,center:min.map((a,k)=>(a+max[k])/2),triangles:ix.length/3};
 if(!detail&&!lod&&ix.length>24000)emit(name+'-lod',system,p,reduce(p,ix,name==='muscles'?45000:18000,.001),label,false,true,colors);
}
function merge(items){
 const size=items.reduce((sum,item)=>sum+item.p.length,0);
 const p=new Float32Array(size),colors=new Float32Array(size);
 const ix=new Uint32Array(items.reduce((sum,item)=>sum+item.ix.length,0));
 let positionOffset=0,indexOffset=0;
 for(const item of items){
  const base=positionOffset/3;
  p.set(item.p,positionOffset);colors.set(item.colors,positionOffset);
  for(const index of item.ix)ix[indexOffset++]=index+base;
  positionOffset+=item.p.length;
 }
 return {p,ix,colors};
}
function geometry(object,system,fromGlb=false){
 const g=new BufferGeometry();
 g.setAttribute('position',object.geometry.getAttribute('position').clone());
 if(object.geometry.index)g.setIndex(object.geometry.index.clone());
 g.applyMatrix4(object.matrixWorld);
 if(system!=='skeletal')withTissueColors(g,object,system,fromGlb);
 const welded=mergeVertices(g,.00001);
 g.dispose();
 return welded;
}
const aggregates=new Map();const collect=(name,system,g,label,detail=false)=>{if(!aggregates.has(name))aggregates.set(name,{system,label,detail,items:[]});aggregates.get(name).items.push(g);};
let scale=0,cy=0;
for(const file of ['SkeletalSystem100','MuscularSystem100','NervousSystem100','LymphoidOrgans100','CardioVascular41','VisceralSystem100']){
 const b=await readFile(`.anatomy/sources/${file}.fbx`),scene=new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');scene.updateMatrixWorld(true);const selected=[];
 scene.traverse(o=>{if(!o.isMesh)return;const names=(Array.isArray(o.material)?o.material:[o.material]).map(m=>m.name);let group;
  if(file==='SkeletalSystem100'&&names.some(n=>/^(Bone|Teeth|Dentine|Suture)/i.test(n))&&!/labyrinth|cochlea|vestibul|semicircular|inner_ear/i.test(o.name))group=['skeletal','bone'];
  if(file==='MuscularSystem100'&&names.some(n=>!/DEFAULT|Articular|Bursa|Cartilage/i.test(n)))group=['muscular','muscles'];
  if(file==='NervousSystem100'&&names.some(n=>/^Nerve/i.test(n))&&!/cochlea|labyrinth|vestibul|semicircular|inner_ear/i.test(o.name))group=['neural','peripheral-nerves'];
  if(file==='LymphoidOrgans100'&&names.some(n=>/^Lymph/i.test(n)))group=['lymphatic','lymph-nodes'];
  if(file==='CardioVascular41'&&names.some(n=>/artery|vein/i.test(n)))group=['cardio',names.some(n=>/artery/i.test(n))?'arteries':'veins'];
  const visceral={Stomach:['digestive','stomach'],Oesophagus:['digestive','esophagus'],Gallbladder:['digestive','gallbladder'],Thyroid_gland:['endocrine','thyroid'],Suprarenal_glandl:['endocrine','left-adrenal'],Suprarenal_glandr:['endocrine','right-adrenal'],Pineal_gland:['endocrine','pineal'],Neurohypophysis:['endocrine','pituitary'],Adenohypophysis:['endocrine','pituitary'],Ureterl:['urinary','left-ureter'],Ureterr:['urinary','right-ureter'],Trachea:['respiratory','trachea'],Epiglottis:['respiratory','larynx'],Ductus_deferensl:['male-reproductive','vas-deferens'],Ductus_deferensr:['male-reproductive','vas-deferens'],Seminal_glandl:['male-reproductive','seminal-vesicles'],Seminal_glandr:['male-reproductive','seminal-vesicles']};
  if(file==='VisceralSystem100')group=visceral[o.name];
  if(group)selected.push({o,group,g:geometry(o,group[0]), includeInOverview: !names.every(name=>/^Fascia|^Ligament/i.test(name))});
 });
 if(file==='SkeletalSystem100'){const box=new Box3();for(const {g}of selected){g.computeBoundingBox();box.union(g.boundingBox);}scale=1.785/(box.max.y-box.min.y);cy=(box.max.y+box.min.y)/2;}
 const selectedNames=new Set(selected.map(item=>item.o.name));
 for(const {o,group:[system,aggregate],g,includeInOverview}of selected){const pos=g.getAttribute('position');const p=new Float32Array(pos.count*3);for(let i=0;i<pos.count;i++)p.set([pos.getX(i)*scale,(pos.getY(i)-cy)*scale,pos.getZ(i)*scale],i*3);let ix=new Uint32Array(g.index.array);
  if (system === 'skeletal') ix = repairSmallHoles(p, removeBridgeFaces(p, ix), .018);
  ix=reduce(p,ix,Math.max(60,Math.floor(ix.length/3*.35)),.0004);
  const side=o.name.at(-1),paired=(side==='l'||side==='r')&&selectedNames.has(o.name.slice(0,-1)+(side==='l'?'r':'l'));
  const label=(paired?o.name.slice(0,-1)+' ('+(side==='l'?'left':'right')+')':o.name).replaceAll('_',' ');
  const colors=g.getAttribute('color')?.array;
  if(file==='VisceralSystem100')collect(aggregate,system,{p,ix,colors},aggregate);
  else {
   const id=(system==='skeletal'?'bone':system==='muscular'?'muscle':system==='neural'?'nerve':system==='lymphatic'?'node':aggregate)+'-'+o.name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
   if(!parts[id])emit(id,system,p,ix,label,true,false,colors);
   if(system!=='skeletal'&&includeInOverview)collect(aggregate,system,{p,ix,colors},aggregate);
  }
  g.dispose();
 }
 console.log(file,selected.length,'anatomical structures');
}
for(const [file,system,name]of[
 ['VH_M_Small_Intestine','digestive','small-intestine'],['SBU_M_Intestine_Large','digestive','large-intestine'],['VH_M_Spleen','lymphatic','spleen'],['VH_M_Thymus','lymphatic','thymus'],['VH_M_Urinary_Bladder','urinary','bladder'],['VH_M_Prostate','male-reproductive','prostate'],['VH_F_Uterus','female-reproductive','uterus'],['VH_F_Ovary_L','female-reproductive','left-ovary'],['VH_F_Ovary_R','female-reproductive','right-ovary'],['VH_F_Fallopian_Tube_L','female-reproductive','left-fallopian-tube'],['VH_F_Fallopian_Tube_R','female-reproductive','right-fallopian-tube']]){
 const b=await readFile(`.anatomy/sources/${file}.glb`);const scene=(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(!o.isMesh)return;const g=geometry(o,system,true);const p=new Float32Array(g.getAttribute('position').array),ix=reduce(p,new Uint32Array(g.index.array),6000,.0005);collect(name,system,{p,ix,colors:g.getAttribute('color').array},name);g.dispose();});
}
for(const[name,{system,label,detail,items}]of aggregates){let{p,ix,colors}=merge(items);ix=reduce(p,ix,name==='muscles'?130000:name==='peripheral-nerves'?65000:35000,.00055);emit(name,system,p,ix,label,detail,false,colors);}
doc.buffers.push({byteLength:offset});let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const bin=Buffer.concat(chunks),out=Buffer.alloc(28+j.length+bin.length);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(j.length,12);out.writeUInt32LE(0x4e4f534a,16);j.copy(out,20);out.writeUInt32LE(bin.length,20+j.length);out.writeUInt32LE(0x004e4942,24+j.length);bin.copy(out,28+j.length);
await writeFile('.anatomy/build/systems-uncompressed.glb',out);await writeFile('public/assets/anatomy/systems-manifest.json',JSON.stringify({source:'Z-Anatomy and HRA / HuBMAP',parts},null,2));console.log(Object.keys(parts).length,'selectable structures;',Math.round(out.length/1e6),'MB before compression');
