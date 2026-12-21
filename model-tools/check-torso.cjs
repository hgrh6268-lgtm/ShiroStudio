'use strict'
// Replay live frames through Studio's parameter binding, smoothing and mesh update.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const base=path.resolve(process.argv[2]),read=k=>fs.readFileSync(path.join(base,k))
const spec=JSON.parse(read('model.json')),create=require('../Studio/ui/engine.js')
const fx=require(process.argv[3]?path.resolve(process.argv[3]):'../Shared/follow.js')
const code=fs.readFileSync(path.join(__dirname,'../Studio/ui/draw.js'),'utf8')
const block=code.slice(code.indexOf(' const idx=Object.fromEntries'),code.indexOf(' return {dispose,animate'))
const anim=fs.readFileSync(path.join(__dirname,'../Studio/ui/animate.js'),'utf8')
const bind=new Function('model','state','follow','notify','followDemo','anchors',anim+`
const P=model.parameters,step=model.step,body=true,data={lip:[]},exp=[],warn=[],id='shiro'
const embedded=true,pitchPreview=null,draw=()=>{},since=0,canvas={},clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
let lastMeter=0,update=0
`+block+'return (t,dt)=>{update=t;animate(t,dt)}')
function test(yaw,roll,shift,options={},fps=60){
 const model=create(spec,Uint8Array.from(read('mesh.bin')).buffer),state={mode:'live',q:{AngleX:0,AngleY:0,AngleZ:0,MouthOpenY:0},shift:0,approach:0,follow:options}
 let meter
 const frame=bind(model,state,fx.createFollow(),m=>meter=m,fx.followDemo,require('../Studio/ui/accessories.js').bind(model))
 let time=0
 const run=()=>{for(let j=0;j<fps*2;j++)frame(time+=1000/fps,1/fps)}
 run()
 const band=(id,lo,hi)=>{
  const {xy}=model.meshes.find(m=>m.id===id)
  const indexes=Array.from(xy.keys()).filter(i=>!(i%2)&&xy[i+1]>=lo&&xy[i+1]<=hi)
  assert(indexes.length,id)
  const mean=()=>indexes.reduce((s,i)=>s+xy[i],0)/indexes.length,x0=mean()
  return ()=>mean()-x0
 }
 const points={forehead:band('ArtMeshFace',70,240),chin:band('ArtMeshFace',408,500),shoulder:band('ArtMeshTopwear',510,600),waist:band('ArtMeshTopwear',1060,1120),foot:band('ArtMeshLegwearL',2060,2200)}
 Object.assign(state.q,{AngleX:yaw,AngleZ:roll});state.shift=shift
 run()
 const P=model.parameters,reach=P.values[P.ids.indexOf('ParamReachX')]
 if(!process.argv[3])assert(Math.abs(meter.reach-reach)<.001)
 return {reach,...Object.fromEntries(Object.entries(points).map(([key,measure])=>[key,measure()]))}
}
for(const pose of [[0,10,0],[18,0,0],[0,0,.6],[-12,-6,.6],[18,10,.6],[0,0,1]]){
 console.log(pose,JSON.stringify(test(...pose),(_,x)=>typeof x==='number'?+x.toFixed(2):x))
}
if(!process.argv[3]){
 for(const dir of [-1,1]){
  const tilt=test(0,10*dir,0),noArms=test(0,10*dir,0,{response:0})
  assert(dir*tilt.shoulder>23&&dir*tilt.waist>10&&Math.abs(tilt.foot)<1)
  assert(Math.abs(tilt.shoulder-noArms.shoulder)<.01)
  assert(Math.abs(test(0,10*dir,0,{tilt:0}).reach)<.001)
  const back=test(-12*dir,-6*dir,.6*dir)
  assert(dir*back.shoulder>24&&dir*back.waist>9&&Math.abs(back.foot)<1)
  const full=test(18*dir,10*dir,.6*dir)
  assert(dir*full.shoulder>60&&dir*full.waist>32&&Math.abs(full.foot)<1.5)
 }
 console.log('PASS tilt, counter-turn, torso independent of arm response, foot drift')
}
