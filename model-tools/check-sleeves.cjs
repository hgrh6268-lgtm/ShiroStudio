'use strict'
// Scan the true outline edges of all three pieces for uncovered scanlines.
// No colour-key assumption: the same check works on transparent output.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const create=require('../Studio/ui/engine.js'),{showcase}=require('../Studio/ui/animate.js')
const {createFollow,followDemo}=require('../Shared/follow.js')
const read=k=>fs.readFileSync(path.join(process.argv[2],k))
const rig=create(JSON.parse(read('model.json')),Uint8Array.from(read('mesh.bin')).buffer)
const p=rig.parameters,meshes=Object.fromEntries(rig.meshes.map(m=>[m.id,m]))
function boundary(list){
 const edges=[]
 for(const id of list){
  const m=meshes[id],t=m.indices,map=new Map()
  for(let i=0;i<t.length;i+=3)for(let j=0;j<3;j++){
   const a=t[i+j],b=t[i+(j+1)%3],key=Math.min(a,b)*65536+Math.max(a,b)
   if(map.has(key))map.delete(key);else map.set(key,[m.xy,a*2,b*2])
  }
  edges.push(...map.values())
 }
 return edges
}
const torso=boundary(['ArtMeshTopwear'])
const lower=600,upper=1110
function outline(edges,sign){
 const out=new Float64Array(upper-lower+1).fill(-Infinity)
 for(const [a,i,j] of edges){
  const x=a[i],y=a[i+1],dx=a[j]-x,dy=a[j+1]-y
  const end=Math.min(upper+1,Math.ceil(Math.max(y,a[j+1])))
  for(let h=Math.max(lower,Math.ceil(Math.min(y,a[j+1])));h<end;h++){
   const k=h-lower
   out[k]=Math.max(out[k],sign*(x+dx*(h-y)/dy))
  }
 }
 return out
}
const sides=['L','R'].map((key,i)=>({key,sign:i?-1:1,edges:boundary(['UpperSleeve'+key,'LowerSleeve'+key])}))
for(const level of [1,2]){
 let min=Infinity,worst,peaks=[0,0]
 const step=createFollow()
 for(let n=0;n<720;n++){
  const t=n/60,q=showcase(t)
  Object.assign(q,{BodyAngleX:q.AngleX*.28,BodyAngleY:q.AngleY*.23,BodyAngleZ:q.AngleZ*.31})
  Object.assign(q,step(q,1/60,{...followDemo(t),inertia:level,back:level,outward:level,response:level,upper:level,arms:level,wrists:level}))
  p.values.set(p.defaultValues)
  for(const [k,v] of Object.entries(q)){
   const index=p.ids.indexOf('Param'+k)
   if(index>=0)p.values[index]=v
  }
  rig.step(1/60);rig.update()
  sides.forEach(({key,sign,edges},i)=>{
   const hem=outline(torso,sign),sleeve=outline(edges,-sign)
   for(let j=0;j<hem.length;j++){
    const overlap=hem[j]+sleeve[j]
    if(overlap<min){min=overlap;worst={key,n,y:j+lower}}
   }
   const hand=meshes['ArtMeshTopwear'+key],skirt=meshes.ArtMeshBottomwear
   assert(hand.order<skirt.order&&meshes['LowerSleeve'+key].order<skirt.order)
   peaks[i]=Math.max(peaks[i],q['ArmBack'+key])
  })
 }
 console.log({level,minOverlap:min,worst,peaks})
 assert(min>0,'exposed sleeve seam')
 // The inward projection of this mesh is much longer than the outer reach.
 // Exercise rear occlusion while keeping both fingers out of deep retraction.
 assert(Math.min(...peaks)>(level===1?.18:.45)&&Math.max(...peaks)<=(level===1?.35:.651),'rear swing outside its calibrated range')
}
