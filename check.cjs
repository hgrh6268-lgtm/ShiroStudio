const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const create=require('./Studio/ui/engine.js'),{showcase}=require('./Studio/ui/animate.js')
const read=name=>fs.readFileSync(path.join(process.argv[2],name))
const spec=JSON.parse(read('model.json')),bytes=Uint8Array.from(read('mesh.bin')).buffer
const rig=create(spec,bytes),p=rig.parameters
const id=k=>p.ids.indexOf(k)
for(let i=0;i<360;i++){
 p.values.set(p.defaultValues)
 for(const [key,x] of Object.entries(showcase(i/30))){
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
assert.throws(()=>create({...spec,version:0},bytes))
assert.throws(()=>create(spec,new ArrayBuffer(0)))
console.log('PASS 360 frames,',rig.meshes.length,'meshes,',rig.meshes.reduce((n,m)=>n+m.xy.length/2,0),'vertices')
