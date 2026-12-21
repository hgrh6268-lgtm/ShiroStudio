'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=path.resolve(process.argv[2]),read=k=>fs.readFileSync(path.join(dir,k))
const create=require('../Studio/ui/engine.js'),wear=require('../Studio/ui/accessories.js')
const {createFollow,followDemo}=require('../Shared/follow.js'),{showcase}=require('../Studio/ui/animate.js')
const m=create(JSON.parse(read('model.json')),Uint8Array.from(read('mesh.bin')).buffer)
const anchors=wear.bind(m),p=m.parameters,follow=createFollow(),opt={size:100,x:0,y:0}
assert(anchors);assert.equal(wear.bind({meshes:[],width:1088,height:2176}),null)
function frame(q,dt){
 for(let i=0;i<p.count;i++)p.values[i]=q[p.ids[i].replace(/^Param/,'')]??p.defaultValues[i]
 m.step(dt);m.update()
}
const center=name=>{
 const a=m.meshes.find(mesh=>mesh.id==='ArtMesh'+name).xy
 return [0,1].map(k=>a.filter((_,i)=>i%2===k).reduce((v,n)=>v+n,0)*2/a.length)
}
function checkMouth(){
 const pop=anchors.quad('pop',opt)
 const lip=center(m.meshes.find(o=>o.id==='ArtMeshMouthOpen').opacity>.5?'MouthOpen':'MouthClose')
 const point=(pos,i,u,v)=>[0,1].map(k=>pos[i+k]+u*(pos[i+k+2]-pos[i+k])+v*(pos[i+k+4]-pos[i+k]))
 const tip=point(pop,0,158/184,168/194)
 const candy=point(pop,0,38/184,40/194)
 const contact=point(pop,0,20/184,24/194)
 const gap=pt=>Math.hypot(pt[0]-lip[0],pt[1]-lip[1])
 const rim=gap(candy)-46*.61
 assert(gap(contact)<9&&Math.abs(rim)<4,'candy rim detached from lips')
 assert(tip[1]>candy[1]+65&&tip[0]>candy[0]+65,'handle should extend down and right')
 const hood=anchors.quad('sock',opt)
 assert.equal(hood.length,anchors.netUV.length)
 assert(gap(point(hood,16,.5,20/41))<3,'mouth opening drift')
 for(let k=0;k<hood.length-4;k+=4){
  const area=(hood[k+2]-hood[k])*(hood[k+5]-hood[k+1])-(hood[k+3]-hood[k+1])*(hood[k+4]-hood[k])
  assert(area>0,'stocking mesh folded')
 }
}
let min=Infinity,max=-Infinity,top=Infinity
for(let j=0;j<720;j++){
 const t=j/60,q=showcase(t)
 q.BodyAngleX=q.AngleX*.28;q.BodyAngleY=q.AngleY*.23;q.BodyAngleZ=q.AngleZ*.31
 Object.assign(q,follow(q,1/60,followDemo(t)))
 frame(q,1/60)
 const covered=m.meshes.filter(mesh=>anchors.tucked(mesh,true)).map(mesh=>mesh.id).sort()
 const underSock=m.meshes.filter(mesh=>anchors.tucked(mesh,true,true))
 assert.equal(underSock.length,28,'exposed hair under stocking')
 assert(underSock.every(mesh=>mesh.id.includes('Hair')))
 assert.deepEqual(m.meshes.filter(mesh=>anchors.tucked(mesh,true,false,true)).map(mesh=>mesh.id),['ArtMeshFrontHair'],'briefs must leave the ear visible')
 assert.deepEqual(covered,['ArtMeshFrontHair','ArtMeshFrontHair27'])
 assert(!m.meshes.some(mesh=>anchors.tucked(mesh,false)),'ear or tuft missing after removing hat')
 checkMouth()
 for(const k of ['glasses','hat','whiskers','shorts','sock']){
  const pts=anchors.quad(k,opt)
  assert(pts.every(Number.isFinite))
  const tilt=Math.atan2(pts[3]-pts[1],pts[2]-pts[0])*180/Math.PI
  assert(Math.abs(tilt-q.AngleZ)<4,'incorrect accessory tilt')
  if(k==='shorts'){
   const crown=m.meshes.find(v=>v.id==='ArtMeshFrontHair12').xy
   const [cx,cy]=center('FrontHair12'),ang=tilt*Math.PI/180
   const height=Math.hypot(pts[4]-pts[0],pts[5]-pts[1])
   let top=0
   for(let i=0;i<crown.length;i+=2)
    top=Math.max(top,(crown[i]-cx)*Math.sin(ang)-(crown[i+1]-cy)*Math.cos(ang))
   assert(Math.abs(height*93/298-top)<.01,'band lost the crown at pitch')
  }
  if(k==='hat'){
   for(const [x,y] of [[-158,10],[-108,-50],[20,-160],[89,-168],[141,-141],[260,21],[239,58]]){
    const u=(x+175)/455,v=(y+219)/337
    const xx=pts[0]+u*(pts[2]-pts[0])+v*(pts[4]-pts[0]),yy=pts[1]+u*(pts[3]-pts[1])+v*(pts[5]-pts[1])
    min=Math.min(min,xx);max=Math.max(max,xx);top=Math.min(top,yy)
   }
  }
 }
}
for(const x of [-23,0,23])for(const y of [-20,0,20])for(const z of [-14,14])for(const open of [0,.2,1]){
 frame({AngleX:x,AngleY:y,AngleZ:z,ChinLift:y>0?1:0,MouthOpenY:open},1/60)
 checkMouth()
}
assert(min>166&&max<978&&top> -134,'clipped at default close-up framing')
frame({EyeLOpen:1,EyeROpen:1},1/60)
const open=anchors.quad('glasses',opt).slice()
frame({EyeLOpen:0,EyeROpen:0},1/60)
const shut=anchors.quad('glasses',opt)
assert(open.every((x,i)=>Math.abs(shut[i]-x)<.1),'glasses moved during blink')
console.log('PASS 720 frames, blink and tilt, hat bounds',min,max,top)
