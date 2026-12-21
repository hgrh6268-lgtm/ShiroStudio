const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const create=require('./Studio/ui/engine.js'),{showcase}=require('./Studio/ui/animate.js')
const {createFollow,followDemo}=require('./Shared/follow.js')
const read=name=>fs.readFileSync(path.join(process.argv[2],name))
const spec=JSON.parse(read('model.json')),bytes=Uint8Array.from(read('mesh.bin')).buffer
const rig=create(spec,bytes),p=rig.parameters
const id=k=>p.ids.indexOf(k)
const follow=createFollow(),peak={}
for(let i=0;i<360;i++){
 p.values.set(p.defaultValues)
 const t=i/30,q=showcase(t)
 if(id('ParamReachX')!==-1){
  const movement=follow(q,1/30,followDemo(t))
  Object.assign(q,movement)
  for(const [key,x] of Object.entries(movement)){
   assert(Number.isFinite(x)&&Math.abs(x)<=1)
   peak[key]=Math.max(peak[key]||0,Math.abs(x))
  }
 }
 for(const [key,x] of Object.entries(q)){
  const j=id('Param'+key)
  if(j!==-1)p.values[j]=Math.max(p.minimumValues[j],Math.min(p.maximumValues[j],/Eye[LR]Open/.test(key)?x*p.maximumValues[j]:x))
 }
 rig.step(1/30);rig.update()
 assert(p.values.every(Number.isFinite))
 for(const m of rig.meshes){
  assert(m.xy.every(Number.isFinite)&&Number.isFinite(m.opacity)&&Number.isFinite(m.order))
  assert(m.opacity>=0&&m.opacity<=1)
 }
}
if(id('ParamReachX')!==-1){
 for(const amplitude of Object.values(peak))assert(amplitude>.05)
 for(const fps of [24,30,60,120]){
  const step=createFollow()
  let a,b
  for(let i=0;i<fps*2;i++)a=step({},1/fps,{shift:.65,approach:.6})
  assert(Math.abs(a.ReachX-.65)<.001&&Math.abs(a.ReachZ-.6)<.001)
  for(let i=0;i<fps*3;i++)b=step({},1/fps)
  assert(Object.values(b).every(x=>Math.abs(x)<.001),'motion failed to settle')
 }
 console.log('PASS movement, 24/30/60/120 fps return to rest')
}
// Regression for the bundled full-body rig. The camera distance signal
// must not enlarge the face, and sleeve rotation must start above the elbow.
const meshes=new Map(rig.meshes.map(m=>[m.id,m]))
if(id('ParamUpperArmL')!==-1&&meshes.has('ArtMeshTopwear')&&meshes.has('ArtMeshFace')){
 const pose=values=>{
  p.values.set(p.defaultValues)
  for(const [key,x] of Object.entries(values))p.values[id('Param'+key)]=x
  rig.update()
 }
 const points=key=>meshes.get(key).xy.slice()
 pose({})
 const face=points('ArtMeshFace')
 for(const z of [-1,1]){
  pose({ReachZ:z})
  const next=points('ArtMeshFace')
  const dx=next[0]-face[0],dy=next[1]-face[1]
  assert(next.every((v,i)=>Math.abs(v-face[i]-(i%2?dy:dx))<.02),'front lean rescaled face')
 }
 for(const [side,sign] of [['L',1],['R',-1]]){
  pose({})
  const sleeve=meshes.has('UpperSleeve'+side)?'UpperSleeve'+side:'ArtMeshTopwear',coat=points(sleeve)
  const band=[]
  for(let i=0;i<coat.length;i+=2)if(sign*(coat[i]-544)>212&&coat[i+1]>675&&coat[i+1]<820)band.push(i)
  const motion=key=>{
   pose({[key+side]:1})
   const next=points(sleeve)
   return Math.max(...band.map(i=>Math.abs(next[i]-coat[i])))
  }
  assert(motion('UpperArm')>8&&motion('Arm')<1,'elbow isolation')
 }
 for(const side of ['L','R']){
  const upper=meshes.get('UpperSleeve'+side),lower=meshes.get('LowerSleeve'+side)
  if(!upper||!lower)continue
  const seam=[]
  for(let i=0;i<upper.uv.length;i+=2)for(let j=0;j<lower.uv.length;j+=2){
   if(Math.hypot(upper.uv[i]-lower.uv[j],upper.uv[i+1]-lower.uv[j+1])<1e-6)seam.push([i,j])
  }
  assert(seam.length>=2,'missing elbow weld')
  const driver=createFollow()
  for(let j=0;j<720;j++){
   const t=j/60,q=showcase(t)
   pose({...q,...driver(q,1/60,{...followDemo(t),inertia:2,upper:2,arms:2})})
   for(const [a,b] of seam)assert(Math.hypot(upper.xy[a]-lower.xy[b],upper.xy[a+1]-lower.xy[b+1])<.02,'elbow cracked')
  }
 }
 console.log('PASS constant head size, independent arm segments and continuous elbow seams')
}
assert.throws(()=>create({...spec,version:0},bytes))
assert.throws(()=>create(spec,new ArrayBuffer(0)))
console.log('PASS 360 frames,',rig.meshes.length,'meshes,',rig.meshes.reduce((n,m)=>n+m.xy.length/2,0),'vertices')
