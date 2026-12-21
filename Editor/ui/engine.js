'use strict'
// Shiro 1. All layer coordinates are top-down. Parents are evaluated before children.
function createShiro(spec, storage) {
 const assert=(v,msg='模型结构不完整')=>{if(!v)throw Error(msg)}
 const sat=x=>Math.min(1,Math.max(0,x))
 const validArray=(a,n)=>Array.isArray(a)&&a.length<=n
 assert(spec.format==='shiro'&&spec.version===1,'需要 Shiro v1 模型')
 const [width,height]=spec.size
 assert([width,height].every(v=>Number.isFinite(v)&&v>0&&v<=32768))
 assert(validArray(spec.expressions||[],128))
 for(const e of spec.expressions||[]){
  assert(typeof e.name==='string'&&e.name.length<128&&validArray(e.paramsList,1024))
  for(const p of e.paramsList)assert(typeof p.Id==='string'&&Number.isFinite(p.Value))
 }
 const data=new Float32Array(storage)
 assert(data.every(Number.isFinite)&&data.length<=8388608)
 const ids=Object.keys(spec.parameters),index=new Map(ids.map((id,i)=>[id,i]))
 assert(ids.length>0&&ids.length<=1024)
 for(const name of ids){
  const triplet=spec.parameters[name]
  assert(/^[a-zA-Z][\w.-]{0,127}$/.test(name)&&triplet.length===3&&triplet.every(Number.isFinite))
  assert(triplet[0]<=triplet[1]&&triplet[1]<=triplet[2])
 }
 const column=k=>Float32Array.from(ids,id=>spec.parameters[id][k])
 const parameters={ids,count:ids.length,minimumValues:column(0),defaultValues:column(1),maximumValues:column(2),values:column(1)}
 const {values:v,minimumValues:lo,maximumValues:hi}=parameters
 const param=name=>{assert(index.has(name),'参数不存在 '+name);return index.get(name)}
 let budget=16000000
 function read(offset,count) {
  assert(Number.isSafeInteger(offset)&&offset>=0&&offset+count<=data.length&&(budget-=count)>=0,'网格数据越界')
  return data.subarray(offset,offset+count)
 }
 function axis(name,keys) {
  assert(validArray(keys,64)&&keys.length>0&&keys.every((x,i)=>Number.isFinite(x)&&(!i||x>keys[i-1])))
  const id=param(name)
  return function lookup(){
   const value=v[id]
   if(value<=keys[0])return 0
   for(let n=1;n<keys.length;n++)if(value<keys[n])return n-1+(value-keys[n-1])/(keys[n]-keys[n-1])
   return keys.length-1
  }
 }
 // A track is a dense tensor. Only corners around the current pose contribute.
 function track([axes,start],stride){
  assert(validArray(axes,5))
  const evals=axes.map(([name,keys])=>axis(name,keys))
  const frames=read(start,stride*axes.reduce((n,a)=>n*a[1].length,1))
  const result=new Float32Array(stride),at=new Int32Array(32),weights=new Float64Array(32)
  return ()=>{
   let count=1
   at[0]=0;weights[0]=1
   for(let k=0;k<evals.length;k++){
    const f=evals[k](),i=Math.floor(f),t=f-i,n=axes[k][1].length
    for(let j=0;j<count;j++){
     at[j]=at[j]*n+i
     if(t){at[j+count]=at[j]+1;weights[j+count]=weights[j]*t;weights[j]*=1-t}
    }
    if(t)count*=2
   }
   result.fill(0)
   for(let j=0;j<count;j++){
    const a=at[j]*stride,w=weights[j]
    for(let q=0;q<stride;q++)result[q]+=w*frames[a+q]
   }
   return result
  }
 }
 function extra([name,keys,offset,limits],stride){
  const where=axis(name,keys),blocks=read(offset,keys.length*stride)
  assert(validArray(limits,16))
  const gates=limits.map(([id,points])=>{
   assert(validArray(points,64)&&points.every(p=>Number.isFinite(p[1])))
   const a=axis(id,points.map(p=>p[0]))
   return ()=>{const x=a(),i=Math.floor(x),r=x-i;return points[i][1]*(1-r)+(r?points[i+1][1]*r:0)}
  })
  return target=>{
   let gain=1
   for(const g of gates)gain=Math.min(gain,g())
   if(gain<=0)return
   const pos=where(),n=Math.floor(pos),t=pos-n
   for(let j=0;j<stride;j++){
    const off=n*stride+j
    target[j]+=gain*((1-t)*blocks[off]+(t?blocks[off+stride]*t:0))
   }
  }
 }
 // A point in a parent's unit square is evaluated in the current deformed lattice.
 function warp(parent,points){
  const {cols,rows,xy}=parent
  for(let i=0;i<points.length;i+=2){
   const x=points[i]*cols,y=points[i+1]*rows
   const c=Math.min(cols-1,Math.max(0,Math.floor(x))),r=Math.min(rows-1,Math.max(0,Math.floor(y)))
   const a=(r*(cols+1)+c)*2,b=a+2*(cols+1),u=x-c,w=y-r
   const p=(1-u)*(1-w),q=u*(1-w),s=(1-u)*w,t=u*w
   points[i]=p*xy[a]+q*xy[a+2]+s*xy[b]+t*xy[b+2]
   points[i+1]=p*xy[a+1]+q*xy[a+3]+s*xy[b+1]+t*xy[b+3]
  }
 }
 function transform(parent,points){
  if(!parent)return
  if(parent.type==='grid')return warp(parent,points)
  const [ox,oy,co,si]=parent.xy
  for(let i=0;i<points.length;i+=2){
   const x=points[i],y=points[i+1]
   points[i]=ox+co*x-si*y;points[i+1]=oy+si*x+co*y
  }
 }
 const nodes=new Map(),meshes=[],steps=[]
 assert(validArray(spec.layers,1024))
 for(const l of spec.layers){
  const {id,type,count,cols,rows}=l,parent=nodes.get(l.parent)
  assert(typeof id==='string'&&!nodes.has(id)&&(!l.parent||(parent&&parent.type!=='mesh')))
  let n
  if(type==='mesh'){
   assert(Number.isInteger(count)&&count>=3&&count<65536)
   n=count*2
  }else if(type==='grid'){
   assert([cols,rows].every(i=>Number.isInteger(i)&&i>0&&i<=128))
   n=(cols+1)*(rows+1)*2
  }else{assert(type==='pivot'&&Number.isFinite(l.rest));n=4}
  const node={id,type,cols,rows,xy:new Float32Array(n)}
  nodes.set(id,node)
  node.toWorld=p=>transform(parent,p)
  const pose=track(l.shape,n)
  assert(validArray(l.mix,128))
  const additives=l.mix.map(b=>extra(b,n))
  if(type==='pivot'){
   const point=new Float64Array(4)
   steps.push(()=>{
    const [x,y,angle,scale]=pose()
    point[0]=x;point[1]=y;point[2]=x;point[3]=y+.001
    transform(parent,point)
    const inherited=Math.atan2(point[0]-point[2],point[3]-point[1])
    const radians=(angle+l.rest)*Math.PI/180+inherited
    node.xy[0]=point[0];node.xy[1]=point[1]
    node.xy[2]=scale*Math.cos(radians);node.xy[3]=scale*Math.sin(radians)
   })
   continue
  }
  let base=null,channels
  if(type==='mesh'){
   base=read(l.base,n)
   node.uv=read(l.uv,n)
   assert(validArray(l.triangles,500000)&&l.triangles.length%3===0&&l.triangles.every(x=>Number.isInteger(x)&&x>=0&&x<count))
   assert(validArray(l.clip,16)&&Number.isFinite(l.order)&&Number.isFinite(l.alpha))
   node.indices=Uint16Array.from(l.triangles)
   node.clip=l.clip;meshes.push(node)
   const {OPACITY,DRAW_ORDER,MULTIPLY_COLOR}=l.tracks
   const alpha=OPACITY&&track(OPACITY,1),z=DRAW_ORDER&&track(DRAW_ORDER,1),tint=MULTIPLY_COLOR&&track(MULTIPLY_COLOR,3)
   node.color=[1,1,1]
   channels=()=>{
    node.opacity=sat(alpha?alpha()[0]:l.alpha)
    node.order=z?z()[0]:l.order
    if(tint)node.color=tint()
   }
  }
  steps.push(()=>{
   const a=node.xy
   a.set(pose())
   for(const add of additives)add(a)
   if(base){for(let i=0;i<n;i++)a[i]+=base[i];channels()}
   node.local=a.slice()
   transform(parent,a)
  })
 }
 assert(meshes.length>0)
 const names=meshes.map(m=>m.id)
 for(const mesh of meshes)mesh.masks=mesh.clip.map(n=>{const i=names.indexOf(n);assert(i>=0);return i})
 const update=()=>{for(const f of steps)f()}
 update()
 const step=shiroSprings(spec.springs||[],parameters,param)
 return {parameters,width,height,meshes,update,step,nodes}
}

// Coupled damped pendulums. The anchor follows the head, and the tips retain momentum.
function shiroSprings(groups,P,lookup){
 const {values:v,minimumValues:lo,maximumValues:hi,defaultValues:neutral}=P
 if(!Array.isArray(groups)||groups.length>512)throw Error('动态组数量异常')
 const chains=groups.map(g=>{
  if(g.joints.length>24||g.inputs.length>32||g.outputs.length>32)throw Error('动态链过长')
  const scalar=x=>Number.isFinite(x)&&Math.abs(x)<10000
  if(!scalar(g.travel)||!scalar(g.tilt)||
    !g.inputs.every(([id,axis,w])=>['X','Y','Angle'].includes(axis)&&scalar(w))||
    !g.outputs.every(([id,j,w])=>Number.isInteger(j)&&j>=1&&j<=g.joints.length&&scalar(w))||
    !g.joints.every(a=>a.length===4&&a.every(scalar)&&a[0]>0&&a[1]>=0&&a[1]<=1&&a[2]>0&&a[3]>0))
    throw Error('动态链参数无效')
  const inputs=g.inputs.map(([id,axis,gain])=>[lookup(id),axis,gain])
  const outputs=g.outputs.map(([id,j,strength])=>[lookup(id),j-1,strength])
  const segments=g.joints.map(([delay,mobility,accel,radius])=>({
   x:0,dx:0,y:0,dy:0,angle:0,r:Math.max(.05,radius),
   frequency:Math.min(50,Math.max(8,28*delay*Math.sqrt(accel/radius))),
   damping:Math.max(.34,(1-mobility)*2.5)
  }))
  return {inputs,outputs,segments,travel:g.travel,tilt:g.tilt*Math.PI/180,started:false}
 })
 return dt=>{
  const steps=Math.max(1,Math.ceil(Math.min(.06,dt)*150)),h=Math.min(.06,dt)/steps
  for(const chain of chains){
   let x=0,y=0,lean=0
   for(const [i,axis,gain] of chain.inputs){
    const d=(v[i]-neutral[i])*gain/Math.max(.001,(hi[i]-lo[i])*.5)
    if(axis==='X')x+=d
    if(axis==='Y')y+=d
    if(axis==='Angle')lean+=d*chain.tilt
   }
   for(let iter=0;iter<steps;iter++){
    let tx=x*chain.travel,ty=y*chain.travel,prev=0
    for(const s of chain.segments){
     const gx=tx+Math.sin(lean)*s.r,gy=ty+Math.cos(lean)*s.r
     if(!chain.started){s.x=gx;s.y=gy}
     const k=s.frequency,decay=Math.exp(-2*k*s.damping*h)
     s.dx=(s.dx+(gx-s.x)*k*k*h)*decay;s.dy=(s.dy+(gy-s.y)*k*k*h)*decay
     s.x+=s.dx*h;s.y+=s.dy*h
     const a=Math.atan2(s.x-tx,Math.max(.1,s.y-ty))
     s.angle=a-prev;prev=a
     tx+=Math.sin(a)*s.r;ty+=Math.cos(a)*s.r
    }
    chain.started=true
   }
   for(const [i,j,gain] of chain.outputs){
    const angle=chain.segments[j].angle
    v[i]=Math.min(hi[i],Math.max(lo[i],v[i]+angle*gain*(j ? (chain.segments[0].frequency<13?1:.75) : 1)))
   }
  }
 }
}
if(typeof module!=='undefined')module.exports=createShiro
