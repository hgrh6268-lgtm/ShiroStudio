'use strict'
// Batch operations use exactly the desktop editor's authoring and rendering code.
function pickLayer(ref,type){
 let matches=S.layers.filter(l=>l.id===ref||l.name===ref)
 ensure(typeof ref==='string'&&matches.length===1&&(!type||matches[0].type===type),'部件不唯一、找不到或类型不对 '+ref)
 return matches[0]
}
function numeric(v,min,max){ensure(Number.isFinite(v)&&v>=min&&v<=max,'数值越界 '+v);return v}
function movePoint(l,o){
 ensure(l.type!=='pivot','转轴不能当作网格编辑')
 resetPose()
 for(let [id,v] of Object.entries(o.pose||{})){
  ensure(Object.hasOwn(S.parameters,id),'不存在的参数 '+id)
  pose[id]=numeric(v,S.parameters[id][0],S.parameters[id][2])
 }
 evaluate(0)
 const m=model.nodes.get(l.id),i=o.vertex*2
 ensure(Number.isInteger(o.vertex)&&i>=0&&i<m.xy.length,'顶点编号越界')
 const start=o.base===true&&l.type==='mesh'?l.base:shapeIndex(l)
 let [x,y]=invertPoint(m,m.local[i],m.local[i+1],m.xy[i]+numeric(o.dx??0,-2000,2000),m.xy[i+1]+numeric(o.dy??0,-2000,2000))
 B[start+i]+=x-m.local[i];B[start+i+1]+=y-m.local[i+1]
}
function perform(o){
 resetPose();evaluate(0)
 const mesh=()=>pickLayer(o.layer,'mesh')
 switch(o.op){
  case 'quick_bind':{
   ensure(S.workshop,'仅支持分层工程快速绑定')
   const overrides=o.roles||{}
   for(let [k,v] of Object.entries(overrides)){pickLayer(k,'mesh');ensure(roles.some(r=>r[0]===v),'用途错误 '+v)}
   const plans=list().map(l=>({l,role:Object.hasOwn(overrides,l.id)?overrides[l.id]:Object.hasOwn(overrides,l.name)?overrides[l.name]:suggest(l,!!o.detail)}))
   buildCharacter(plans,o.depth!==false,!!o.detail,!!o.hair);break
  }
  case 'warp':ensure(typeof o.name==='string'&&o.name.length>0&&o.name.length<=90,'请提供曲面名称');envelope(o.layers.map(k=>pickLayer(k,'mesh')),o.name,o.cols,o.rows);break
  case 'axis':case 'key':{
   let l=pickLayer(o.layer);ensure(l.type!=='pivot','只支持网格与曲面')
   if(o.op==='axis')appendAxis(l,o.parameter);else splitKey(l,o.parameter,o.value)
   break
  }
  case 'nine':addNine(mesh());break
  case 'split':splitTriangle(mesh(),o.triangle);break
  case 'move':movePoint(pickLayer(o.layer),o);break
  case 'mask':mesh().clip=o.mask?[pickLayer(o.mask,'mesh').id]:[];break
  case 'visibility':ensure(Object.hasOwn(S.parameters,o.parameter),'缺少参数');bindVisibility(mesh(),o.parameter,!!o.reverse);break
  case 'hair':autoHair();break
  case 'spring':{let g=chain(mesh(),o.pin==='bottom',o.segments,o.strength,o.axis);configureSpring(g,o);break}
  case 'refine':densify(mesh());break
  case 'tune':{const g=o.group==null?owned(mesh())[0]:S.springs[o.group];ensure(g,'找不到物理组');configureSpring(g,o);break}
  case 'channel':setChannel(mesh(),o.kind,o.pose||{},o.value);break
  case 'weights':{
   const l=mesh(),g=o.group==null?owned(l)[0]:S.springs[o.group]
   ensure(g?.owner===l.id&&g.weights,'该层没有可编辑摆动权重')
   const r=ensureRig(g);let arr=g.weights
   if(o.joint!=null){ensure(Number.isInteger(o.joint)&&o.joint>=1&&o.joint<=g.n,'关节编号无效');arr=r.masks[o.joint-1]??=Array(l.count).fill(1)}
   for(let [k,v] of Object.entries(o.values)){ensure(Number.isInteger(+k)&&+k>=0&&+k<l.count,'编号越界');arr[+k]=numeric(v,0,1)}
   writeWeights(l,g);break
  }
  case 'expression':{
   ensure(typeof o.name==='string'&&o.name.length&&o.name.length<=80,'请提供表情名')
   const paramsList=Object.entries(o.values).map(([Id,Value])=>{
    ensure(Object.hasOwn(S.parameters,Id),'参数不存在 '+Id)
    const [lo,,hi]=S.parameters[Id];return {Id,Value:numeric(Value,lo,hi),Blend:'Overwrite'}
   })
   ensure(paramsList.length,'表情为空')
   let i=S.expressions.findIndex(e=>e.name===o.name)
   S.expressions[i<0?S.expressions.length:i]={name:o.name,paramsList};break
  }
  default:throw Error('不支持的操作 '+o.op)
 }
 rebuild();resetPose();evaluate(0)
}
async function runBatch({job,data,ext,labels}){
 try{
  ensure(job.version===1&&Array.isArray(job.actions)&&job.actions.length<=150,'请使用 version 1 和最多 150 个操作')
  if(ext==='.psd')await importArt([new File([decode(data[0])],job.input)],true)
  else if(ext==='.zip')await importArt(data.map((b,i)=>new File([decode(b)],labels[i],{type:'image/png'})),true)
  else install(await unpack(data),'batch')
  ensure(model,'没有图层')
  for(let [i,o] of job.actions.entries()){
   try{perform(o)}catch(e){throw Error('第 '+(i+1)+' 项 '+o.op+' · '+e.message)}
  }
  resetPose();paint()
  const c=makeCanvas(1,1),crop=job.crop
  if(crop)ensure(Array.isArray(crop)&&crop.length===3&&crop.every(Number.isFinite)&&crop[2]>=4,'crop 为中心 X、中心 Y、边长')
  let sheet=drawSheet(c,job.background==='green'?'#1ad67c':'#303d57',crop,job.preview||{})
  let report={version:1,meshCount:list().length,springs:S.springs.length,chains:S.springs.map((g,group)=>({group,owner:g.owner,joints:g.joints,inputs:g.inputs,outputs:g.outputs,travel:g.travel,tilt:g.tilt,path:g.rig?.path,axis:g.rig?.axis,fixed:g.rig?.fixed,range:g.rig?.range})),poses:sheet,parameters:S.parameters,expressions:S.expressions.map(e=>e.name),layers:S.layers.map(l=>{
   const m=model.nodes.get(l.id)
   let item={id:l.id,name:l.name,type:l.type,parent:l.parent,axes:l.shape[0],vertices:l.count,cols:l.cols,rows:l.rows,masks:l.clip,bindings:l.mix.map(x=>x[0])}
   if(job.inspect?.includes(l.id)||job.inspect?.includes(l.name)){
    item.points=Array.from(m.xy);if(l.type==='mesh')item.triangles=l.triangles
   }
   return item
  })}
  send('batchDone',{sheet:c.toDataURL('image/png').split(',')[1],report,project:packed(true),runtime:packed(false)})
 }catch(e){send('batchFail',{message:String(e.stack||e)})}
}