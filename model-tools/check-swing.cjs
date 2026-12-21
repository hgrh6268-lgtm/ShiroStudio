'use strict'
// Compare hand movement to the same shoulder/waist pose with all arm channels
// neutral. Units refer to the 1088 x 2176 artwork, independent of display zoom.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const base=path.resolve(process.argv[2]),read=k=>fs.readFileSync(path.join(base,k))
const create=require('../Studio/ui/engine.js'),{showcase}=require('../Studio/ui/animate.js')
const {createFollow,followDemo}=require(process.argv[3]?path.resolve(process.argv[3]):'../Shared/follow.js')
const model=create(JSON.parse(read('model.json')),Uint8Array.from(read('mesh.bin')).buffer)
const p=model.parameters
const palms=['L','R'].map(s=>model.meshes.find(m=>m.id==='ArtMeshTopwear'+s))
function x(m){
 let sum=0
 for(let i=0;i<m.xy.length;i+=2)sum+=m.xy[i]
 return sum*2/m.xy.length
}
function measure(kind,fps,options={}){
 const follow=createFollow(),dt=1/fps,values=Float64Array.from(p.defaultValues)
 const max=[0,0],min=[0,0],at=[0,0],velocity=[0,0],last=[0,0]
 const duration=kind==='demo'?12:4
 for(let n=0;n<duration*fps;n++){
  const t=n*dt,u=Math.sin(2*Math.PI*t)
  const q=kind==='demo'?showcase(t):{AngleX:4*u,AngleY:1.4*u,AngleZ:3*u}
  const input=kind==='demo'?followDemo(t):{shift:(kind==='small'?.055:.48)*u,approach:.04*u}
  q.BodyAngleX=q.AngleX*.28;q.BodyAngleY=q.AngleY*.23;q.BodyAngleZ=q.AngleZ*.31
  Object.assign(q,follow(q,dt,{...input,...options}))
  for(let j=0;j<p.count;j++){
   const k=p.ids[j].replace(/^Param/,'')
   values[j]+=((q[k]??p.defaultValues[j])-values[j])*(1-Math.exp(-15*dt))
   p.values[j]=/^(UpperArm|Arm|Wrist)/.test(k)?0:values[j]
  }
  model.update()
  const rest=palms.map(x)
  p.values.set(values);model.update()
  for(let j=0;j<2;j++){
   const v=(j?-1:1)*(x(palms[j])-rest[j])
   if(v>max[j]){max[j]=v;at[j]=t}
   min[j]=Math.min(min[j],v)
   velocity[j]=Math.max(velocity[j],Math.abs(v-last[j])*fps);last[j]=v
  }
 }
 return {max,min,at,velocity}
}
for(const kind of ['small','normal','demo']){
 const stats=measure(kind,60)
 console.log(kind,JSON.stringify(stats,(_,v)=>typeof v==='number'?+v.toFixed(2):v))
}

if(!process.argv[3]){
 for(const fps of [24,30,60,120]){
  const small=measure('small',fps),normal=measure('normal',fps),quick=measure('demo',fps)
  for(let j=0;j<2;j++){
   assert(small.max[j]<1&&small.min[j]>-1&&small.velocity[j]<5,'small tilt triggered arm swing')
   assert(normal.max[j]>7&&normal.min[j]>-10,'normal lean pulled a hand in')
   assert(quick.max[j]>22&&quick.min[j]>-32&&quick.min[j]<-12,'fast sweep range')
   assert(quick.max[j]>=Math.abs(quick.min[j])*.95,'unbalanced return stroke')
   assert(quick.velocity[j]<205,'abrupt arm motion')
  }
 }
 const quiet=measure('demo',60,{response:0})
 assert(Math.max(...quiet.max,...quiet.min.map(Math.abs))<2,'sensitivity override')
 console.log('PASS small, normal and fast movement at 24/30/60/120 fps')
}
