'use strict'
// Rebuild Xiaobacai from the original unpacked Shiro v1 model. Re-use the atlas
// verbatim. Coordinates below refer to the artist's 1088 x 2176 drawing.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const createShiro=require('../Editor/ui/engine.js')
const src=process.argv[2],dest=process.argv[3]
if(!src||!dest||path.resolve(src)===path.resolve(dest))throw Error('node model-tools/build-sleeves.cjs original-directory new-directory')
const s=JSON.parse(fs.readFileSync(path.join(src,'model.json')))
const original=Uint8Array.from(fs.readFileSync(path.join(src,'mesh.bin'))).buffer
const buf=new Float32Array(original)
const coat=s.layers.find(l=>l.id==='ArtMeshTopwear')
if(!coat||coat.count!==448||s.parameters.ParamReachX||s.size[0]!==1088)throw Error('请使用最初的未绑定探头参数的小扒菜模型')
const bins=['ArtMeshTopwear','UpperSleeveR','LowerSleeveR','UpperSleeveL','LowerSleeveL'].map(id=>({id,vertices:[],lookup:new Map(),indices:[]}))
// Inner edges of left and right sleeves in artwork space, sampled separately.
// The sleeve extends under the dark seam so it stays covered during flexion.
const cuts=[[540,355,355],[576,375,375],[622,383,382],[690,387,379],[768,385,379],[834,380,380],[862,377,377],[878,372,374],[928,355,359],[982,338,344],[1025,328,332],[1067,342,347],[1124,338,341],[1190,337,340]]
function clip(poly,dist){
 const result=[]
 for(let j=0;j<poly.length;j++){
  const a=poly[j],b=poly[(j+1)%poly.length],u=dist(a),v=dist(b)
  if(u>=0)result.push(a)
  if(u*v<0)result.push(a.map((c,i)=>c+(b[i]-c)*u/(u-v)))
 }
 return result
}
function put(part,poly,indices){
 if(poly.length<3)return
 const ids=poly.map(([x,y,...weights])=>{
  const key=Math.round(x*10000)+','+Math.round(y*10000)
  if(!part.lookup.has(key)){
   part.lookup.set(key,part.vertices.length)
   part.vertices.push({indices,weights})
  }
  return part.lookup.get(key)
 })
 for(let i=2;i<ids.length;i++){
  const a=poly[0],b=poly[i-1],c=poly[i]
  if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))>.00001)part.indices.push(ids[0],ids[i-1],ids[i])
 }
}
for(let offset=0;offset<coat.triangles.length;offset+=3){
 const indices=coat.triangles.slice(offset,offset+3)
 const vertices=indices.map((i,j)=>[211+4096*buf[coat.uv+i*2],453+4096*buf[coat.uv+i*2+1],+(j===0),+(j===1),+(j===2)])
 put(bins[0],clip(vertices,v=>540-v[1]),indices)
 const y=vertices.map(v=>v[1])
 for(let row=1;row<cuts.length;row++){
  const a=cuts[row-1],b=cuts[row],lo=a[0],hi=b[0]
  if(Math.min(...y)>=hi||Math.max(...y)<=lo)continue
  const band=clip(clip(vertices,v=>v[1]-lo),v=>hi-v[1])
  function seam(v,k){return a[k]+(b[k]-a[k])*(v[1]-lo)/(hi-lo)}
  const left=v=>seam(v,1)-v[0],right=v=>v[0]+seam(v,2)-1088
  const lower=lo>=862?1:0
  put(bins[0],clip(clip(band,v=>1-left(v)),v=>1-right(v)),indices)
  put(bins[1+lower],clip(band,v=>left(v)+5),indices)
  put(bins[3+lower],clip(band,v=>right(v)+5),indices)
 }
}
let size=buf.length,blocks=[buf]
const pieces=bins.map((bin,index)=>{
 const p=structuredClone(coat)
 p.id=bin.id;p.name=['topwear','upper sleeve-r','lower sleeve-r','upper sleeve-l','lower sleeve-l'][index]
 p.count=bin.vertices.length;p.triangles=bin.indices;p.order=index===0?70:4+index
 // Interpolate UV, neutral coordinates, every keyform and every corrective
 // from the same barycentric coordinates at the cut. Elbow edges coincide.
 function copy(off,frames){
  const d=new Float32Array(2*p.count*frames),at=size
  for(let f=0;f<frames;f++)bin.vertices.forEach(({indices,weights},j)=>{
   for(let c=0;c<2;c++)d[2*(f*p.count+j)+c]=indices.reduce((v,i,k)=>v+weights[k]*buf[off+2*(coat.count*f+i)+c],0)
  })
  blocks.push(d);size+=d.length;return at
 }
 p.base=copy(p.base,1);p.uv=copy(p.uv,1)
 p.shape[1]=copy(p.shape[1],p.shape[0].reduce((n,t)=>n*t[1].length,1))
 for(const m of p.mix)m[2]=copy(m[2],m[1].length)
 return p
})
s.layers.splice(s.layers.indexOf(coat),1,...pieces)
// The hoodie, skirt and legs occlude the swinging arms continuously. Keeping
// the stack stable avoids a sudden pop when a hand passes the edge of the skirt.
for(const [i,side] of ['L','R'].entries())s.layers.find(l=>l.id==='ArtMeshTopwear'+side).order=2+i
const data=new Float32Array(size)
let i=0
for(const b of blocks){data.set(b,i);i+=b.length}
// Use the same coordinate conversions and key builder as the interactive editor.
const ctx={createShiro,ensure:(ok,m)=>{if(!ok)throw Error(m)},clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),$:()=>({}),spec:s,raw:data,cuts}
vm.createContext(ctx)
for(const file of ['model','workshop','bodyRig']){
 const script=fs.readFileSync(path.join(__dirname,'../Editor/ui/'+file+'.js'),'utf8')
 vm.runInContext(file==='workshop'?script.slice(script.indexOf('function compactModel'),script.indexOf('let warpID')):script,ctx)
}
const [spec,raw]=vm.runInContext('S=spec;B=raw;model=createShiro(S,B.buffer);buildBodyRig(.24,.515,.535,cuts);[S,compactModel(S,B)]',ctx)
const rig=createShiro(spec,raw.buffer)
console.log('Meshed',pieces.map(p=>[p.name,p.count,p.triangles.length/3]),rig.meshes.length)
fs.mkdirSync(dest,{recursive:true})
fs.writeFileSync(path.join(dest,'model.json'),JSON.stringify(spec))
fs.writeFileSync(path.join(dest,'mesh.bin'),raw)
// Project-only data allows further mesh editing and atlas repacking.
spec.workshop=1
spec.categories=['左臂','右臂','躯干与腿部','面部','前发与耳朵']
for(const l of spec.layers.filter(l=>l.type==='mesh')){
 l.category=/SleeveL$|TopwearL$/.test(l.id)?'左臂':/SleeveR$|TopwearR$/.test(l.id)?'右臂':/Hair/.test(l.id)?'前发与耳朵':/Eye|Irid|Face|Nose|Mouth/.test(l.id)?'面部':'躯干与腿部'
 const uv=Array.from(raw.subarray(l.uv,l.uv+l.count*2),x=>x*8192)
 const ext=[0,1].map(d=>uv.filter((_,j)=>j%2===d))
 const edge=ext.map(a=>Math.max(0,Math.floor(Math.min(...a))-2))
 const wh=ext.map((a,k)=>Math.min(8192,Math.ceil(Math.max(...a))+2)-edge[k])
 l.region=edge.concat(wh);l.grid=[1,1]
 l.freeUV=uv.map((v,j)=>(v-edge[j%2])/wh[j%2])
}
fs.writeFileSync(path.join(dest,'project.json'),JSON.stringify(spec))
