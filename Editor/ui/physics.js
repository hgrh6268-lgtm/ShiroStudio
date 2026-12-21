'use strict'
// Shiro v1 chain authoring. Curve points are normalized to the mesh at rest.
// Runtime output is baked to standard additive position tracks, not an editor-only solver.
const MAX_LINKS=24
let linkIndex=0,inkLink=-1,paintPower=1,physicsSection='rig',chainFocus=''
const owned=l=>S.springs.filter(g=>g.owner===l?.id&&g.weights)
const activeRig=l=>owned(l).includes(S.springs[spring])?S.springs[spring]:owned(l)[0]
function relatedSprings(l){
 const ids=new Set([l,...lineage(l)].flatMap(o=>[...o.mix.map(m=>m[0]),...o.shape[0].map(a=>a[0])]))
 return S.springs.filter(g=>g.owner===l.id||g.outputs.some(o=>ids.has(o[0])))
}
function ensureRig(g){
 if(!g.rig)g.rig={path:Array.from({length:g.n+1},(_,i)=>[.5,g.flip?1-i/g.n:i/g.n]),fixed:0,falloff:2,axis:'X',masks:{},range:Array(g.n).fill(1)}
 return g.rig
}
function buildInput(axis){
 return [['ParamAngleX','X',.6],['ParamAngleZ','Angle',.7],['ParamBodyAngleX','X',.4],['ParamBreath','X',.06],['ParamAngleY','Y',axis==='Y'?.8:.15]].filter(([k])=>Object.hasOwn(S.parameters,k))
}
// Estimate a rest-space centerline from alpha-covered rows in the imported crop.
function traceHair(l,g){
 if(!l.region||!l.grid)return false
 let [x,y,w,h]=l.region
 if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<2||h<2||x+w>A.width||y+h>A.height||w*h>18000000)return false
 let px=A.getContext('2d').getImageData(x,y,w,h).data,rows=[]
 for(let j=0;j<h;j++){
  let sum=0,total=0
  for(let i=0;i<w;i++){
   const v=px[(j*w+i)*4+3]
   if(v<40)continue
   total+=v;sum+=v*i
  }
  if(total)rows.push([sum/total/(w-1),j/(h-1)])
 }
 if(rows.length<g.n+1)return false
 if(g.flip)rows.reverse()
 let r=ensureRig(g),half=Math.max(1,Math.floor(rows.length/(g.n*6)))
 r.path=Array.from({length:g.n+1},(_,i)=>{
  let at=Math.round((rows.length-1)*i/g.n),a=rows.slice(Math.max(0,at-half),at+half+1)
  return [a.reduce((s,v)=>s+v[0],0)/a.length,rows[at][1]]
 })
 return true
}
function newLink(l,g,values,gain){
 ensure(Object.keys(S.parameters).length<1024,'该模型最多可用 1024 个参数，请减少关节数或移除未使用的链')
 let key='Swing'+newID()
 S.parameters[key]=[-1,0,1];addBind(l,key)
 g.joints.push(values);g.outputs.push([key,g.joints.length,gain])
}
function chain(l,flip=false,n=3,amp=.14,axis='X'){
 ensure(Number.isInteger(n)&&n>=1&&n<=MAX_LINKS&&Number.isFinite(amp)&&amp>=0&&amp<=1,'段数应为 1～24，幅度应在 0～1 之间')
 ensure(['X','Y','normal'].includes(axis),'方向无效')
 let inputs=buildInput(axis)
 ensure(inputs.length,'没有可驱动的头部参数')
 const g={inputs,owner:l.id,flip,n,amp,travel:8,tilt:28,joints:[],outputs:[],weights:Array(l.count).fill(1)}
 const r=ensureRig(g);r.axis=axis;r.falloff=1.5;r.fixed=.06;traceHair(l,g)
 for(let i=0;i<n;i++){
  const t=i/Math.max(1,n-1)
  newLink(l,g,[.84-.19*t,.73+.11*t,2.1,3.1],1.45)
 }
 S.springs.push(g);writeWeights(l,g);return g
}
function removeEnd(l,g){
 const key=g.outputs.at(-1)[0]
 ensure(!S.expressions.some(e=>e.paramsList.some(p=>p.Id===key))&&!S.springs.some(s=>s.inputs.some(i=>i[0]===key)),'该节输出被表情或其他物理组引用，请先解除引用')
 l.mix=l.mix.filter(m=>m[0]!==key)
 g.outputs.pop();g.joints.pop()
 delete S.parameters[key];delete pose[key]
}
function removeRig(l,g){
 if(g.owner===l.id&&g.weights)while(g.outputs.length)removeEnd(l,g)
 S.springs.splice(S.springs.indexOf(g),1)
 spring=Math.max(0,S.springs.indexOf(owned(l)[0]));linkIndex=0;inkLink=-1;scope='base';mode='pick'
}
function resizeChain(l,g,n){
 ensure(Number.isInteger(n)&&n>=1&&n<=MAX_LINKS,'段数应为 1～24')
 const old=g.n,r=ensureRig(g)
 if(n===old)return
 const sample=(a,t)=>{
  let f=t*(a.length-1),j=Math.floor(f),k=Math.min(j+1,a.length-1)
  return a[j].map((x,i)=>x+(a[k][i]-x)*(f-j))
 }
 const path=Array.from({length:n+1},(_,i)=>sample(r.path,i/n))
 const parms=g.joints.map((v,i)=>[...v,g.outputs[i][2],r.range[i]])
 const ranges=[],masks={}
 const weights=Array.from({length:old},(_,i)=>r.masks[i]||Array(l.count).fill(1))
 const length=parms.reduce((t,a)=>t+a[3],0)
 let sum=0
 while(g.joints.length>n)removeEnd(l,g)
 while(g.joints.length<n)newLink(l,g,[1,.8,2,3],1)
 for(let i=0;i<n;i++){
  let t=i/Math.max(1,n-1),v=sample(parms,t)
  g.joints[i]=v.slice(0,4);sum+=v[3];g.outputs[i][2]=v[4];ranges.push(v[5])
  let a=sample(weights,t)
  if(a.some(w=>w<.99999))masks[i]=a
 }
 for(let j of g.joints)j[3]=clamp(j[3]*length/sum,.05,9999)
 g.n=n;Object.assign(r,{path,range:ranges,masks})
 linkIndex=Math.min(linkIndex,n-1);inkLink=-1;scope='base'
 B=compactModel(S,B);rebuild();resetPose();evaluate(0);writeWeights(l,g)
}
// One iteration of edge-bisection subdivision, including all UVs, keys, and painted weights.
function densify(l){
 let edges=new Map(),pairs=[],tri=[],n=l.count
 function mid(a,b){
  const k=Math.min(a,b)*65536+Math.max(a,b)
  if(!edges.has(k)){edges.set(k,n+pairs.length);pairs.push([a,b])}
  return edges.get(k)
 }
 for(let i=0;i<l.triangles.length;i+=3){
  const [a,b,c]=l.triangles.slice(i,i+3),x=mid(a,b),y=mid(b,c),z=mid(c,a)
  tri.push(a,x,z,x,b,y,z,y,c,x,y,z)
 }
 let next=n+pairs.length
 ensure(next<65536&&tri.length<=500000,'细分将超过格式顶点或三角形上限')
 function refine(src,stride,num){
  let out=new Float32Array(next*stride*num)
  for(let f=0;f<num;f++){
   let from=f*n*stride,to=f*next*stride
   out.set(src.slice(from,from+n*stride),to)
   pairs.forEach(([a,b],j)=>{for(let d=0;d<stride;d++)out[to+(n+j)*stride+d]=(src[from+a*stride+d]+src[from+b*stride+d])*.5})
  }
  return out
 }
 function replace(off,num=1){return append(refine(B.subarray(off,off+2*n*num),2,num))}
 if(l.grid&&!l.freeUV){
  let [w,h]=l.grid;l.freeUV=[]
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++)l.freeUV.push(i/w,j/h)
 }
 if(l.freeUV)l.freeUV=Array.from(refine(l.freeUV,2,1))
 for(let g of owned(l)){
  g.weights=Array.from(refine(g.weights,1,1))
  if(g.rig)for(let k of Object.keys(g.rig.masks))g.rig.masks[k]=Array.from(refine(g.rig.masks[k],1,1))
 }
 l.base=replace(l.base);l.uv=replace(l.uv);l.shape[1]=replace(l.shape[1],frames(l.shape))
 for(let m of l.mix)m[2]=replace(m[2],m[1].length)
 l.count=next;l.triangles=tri;l.subdivision=(l.subdivision||1)*2
 B=compactModel(S,B);rebuild();resetPose();evaluate(0)
 for(let g of owned(l))writeWeights(l,g)
}
function pathGeometry(l,g){
 const r=ensureRig(g),n=model.nodes.get(l.id),[x,y,X,Y]=extent(n.xy),w=X-x||1,h=Y-y||1
 const points=r.path.map(([u,v])=>[x+w*u,y+h*v])
 let length=0,links=[]
 for(let i=0;i<g.n;i++){
  let [a,b]=points[i],dx=points[i+1][0]-a,dy=points[i+1][1]-b,len=Math.hypot(dx,dy)
  ensure(len>1e-6,'相邻的关节不能重合')
  links.push({a,b,dx,dy,len,start:length});length+=len
 }
 return {r,n,x,y,w,h,length,points,links}
}
function writeWeights(l,g){
 const {r,n,length,links}=pathGeometry(l,g)
 ensure(n.xy.length===l.count*2&&g.weights.length===l.count,'网格与权重数量不一致')
 const tracks=g.outputs.map(([key])=>{
  let m=l.mix.find(v=>v[0]===key);ensure(m,'缺少物理输出 '+key);return m[2]
 })
 for(let i=0;i<l.count;i++){
  let x=n.xy[2*i],y=n.xy[2*i+1],min=Infinity,t=0
  for(let a of links){
   let f=clamp(((x-a.a)*a.dx+(y-a.b)*a.dy)/a.len**2,0,1)
   let ds=(x-a.a-f*a.dx)**2+(y-a.b-f*a.dy)**2
   if(ds<min){min=ds;t=(a.start+a.len*f)/length}
  }
  for(let j=0;j<g.n;j++){
   let a=links[j],start=Math.max(r.fixed,a.start/length)
   let f=clamp((t-start)/Math.max(.00001,1-start),0,1)
   const span=Math.max(.01,r.range[j]),gain=span>=1?1:1-clamp((f-span+.18)/.18,0,1)
   let strength=g.weights[i]*(r.masks[j]?.[i]??1)*g.amp*length*Math.pow(1-start,.85)*Math.pow(f,r.falloff)*gain
   let vx=1,vy=0
   if(r.axis==='Y'){vx=0;vy=1}
   if(r.axis==='normal'){vx=a.dy/a.len;vy=-a.dx/a.len}
   for(let d of [-1,1]){
    let off=tracks[j]+(d+1)*2*l.count+i*2
    if(strength===0){B[off]=0;B[off+1]=0;continue}
    const [u,v]=invertPoint(n,n.local[2*i],n.local[2*i+1],x+d*strength*vx,y+d*strength*vy)
    B[off]=u-n.local[2*i];B[off+1]=v-n.local[2*i+1]
   }
  }
 }
}
function changeRig(l,g,fn,geometry=false){
 let resume=playing
 return edit(()=>{
  if(geometry){resetPose();evaluate(0);scope='base'}
  fn()
  if(geometry){writeWeights(l,g);playing=resume}
 })
}
function maskArray(g,write=false){
 const r=ensureRig(g)
 if(inkLink<0||inkLink>=g.n)return g.weights
 if(write&&!r.masks[inkLink])r.masks[inkLink]=Array(g.weights.length).fill(1)
 return r.masks[inkLink]
}
function strokeAt(x,y){
 const l=current(),g=activeRig(l),m=selectedNode()
 if(!g)return
 const weights=maskArray(g,true)
 for(let i=0;i<l.count;i++){
  let d=Math.hypot(m.xy[2*i]*zoom+ox-x,m.xy[2*i+1]*zoom+oy-y)
  if(d<weightSize){
   weights[i]+=(weightInk-weights[i])*clamp((1-d/weightSize)*2,0,1)*paintPower;drag.changed=true
  }
 }
 drag.tip=[x,y];paint()
}
function showWeights(m){
 const g=activeRig(current());if(!g)return
 const weights=maskArray(g)
 for(let i=0;i<g.weights.length;i++){
  ctx.beginPath();ctx.arc(m.xy[2*i]*zoom+ox,m.xy[2*i+1]*zoom+oy,4.2,0,Math.PI*2)
  ctx.fillStyle='hsl('+(219-(weights?.[i]??1)*191)+' 95% 56%)';ctx.fill();ctx.strokeStyle='#ffffff';ctx.stroke()
 }
 if(drag?.tip){ctx.beginPath();ctx.arc(...drag.tip,weightSize,0,Math.PI*2);ctx.stroke()}
}
function showChain(){
 const l=current(),g=activeRig(l);if(!g)return
 let {points}=pathGeometry(l,g)
 ctx.save()
 let pos=points.map(([x,y])=>[x*zoom+ox,y*zoom+oy])
 ctx.lineCap='round';ctx.lineJoin='round'
 for(let i=0;i<g.n;i++){
  ctx.beginPath();ctx.moveTo(...pos[i]);ctx.lineTo(...pos[i+1]);ctx.lineWidth=7;ctx.strokeStyle='#11244299';ctx.stroke()
  ctx.lineWidth=3.5;ctx.strokeStyle=i===linkIndex?'#ffb337':'#32dac8';ctx.stroke()
 }
 pos.forEach(([x,y],i)=>{
  const active=i===linkIndex+1
  ctx.beginPath();ctx.arc(x,y,!i?7:active?6:4,0,Math.PI*2);ctx.fillStyle=!i?'#5364da':active?'#ffb337':'#e9ffff';ctx.fill()
  ctx.lineWidth=1.5;ctx.strokeStyle='#20324b';ctx.stroke()
  if(!i||active||i===g.n){
   let s=!i?'根':String(i);ctx.fillStyle='#263654';ctx.fillRect(x+10,y-10,25,20);ctx.fillStyle='white';ctx.textAlign='center';ctx.font='12px Microsoft YaHei';ctx.fillText(s,x+22,y+4)
  }
 })
 ctx.restore()
}
function chainStart(x,y){
 const l=current(),g=activeRig(l),{points,x:a,y:b,w,h}=pathGeometry(l,g)
 let at=-1,delta=14
 points.forEach(([u,v],i)=>{let d=Math.hypot(x-ox-u*zoom,y-oy-v*zoom);if(d<delta){at=i;delta=d}})
 if(at<0)return toast('拖动关节圆点，滚轮可放大')
 linkIndex=Math.max(0,at-1);drag={chain:true,at,a,b,w,h,snap:snapshot(),changed:false}
 paint()
}
function chainMove(x,y){
 const g=activeRig(current()),r=ensureRig(g),{a,b,w,h,at}=drag
 const next=[clamp(((x-ox)/zoom-a)/w,-.5,1.5),clamp(((y-oy)/zoom-b)/h,-.5,1.5)]
 if(r.path.some(([u,v],i)=>Math.abs(i-at)===1&&Math.hypot(next[0]-u,next[1]-v)<.001))return
 r.path[at]=next;drag.changed=true;paint()
}
function finishWeights(d,cancel){
 if(cancel){restore(d.snap);return}
 if(d.changed)try{resetPose();evaluate(0);writeWeights(current(),activeRig(current()));commit(d.snap)}
 catch(e){restore(d.snap);err(e)}
 paint();if(d.chain)inspect()
}
function sanitizeMode(){
 if(mode==='warp'&&!targetWarp()||['weights','bones'].includes(mode)&&!activeRig(current()))mode='pick'
}
function rigMode(which){
 resetPose();mode=which;scope='base';refresh()
}
function focusRig(l,g){
 spring=S.springs.indexOf(g);inkLink=-1;linkIndex=0;physicsSection='rig'
 mode='pick';scope='base';refresh()
}
function jointSelector(p,g){
 const r=el(p,'div','joints')
 for(let i=0;i<g.joints.length;i++)btn(r,String(i+1),()=>{linkIndex=i;inspect();paint()},i===linkIndex?'on':'')
}
function physical(p,l){
 const related=relatedSprings(l)
 let g=S.springs[spring]
 if(chainFocus!==l.id||spring>=S.springs.length){
  g=related[0];spring=g?S.springs.indexOf(g):-1
  chainFocus=l.id;linkIndex=0;inkLink=-1;physicsSection='rig'
 }
 const own=g?.owner===l.id&&g.weights
 const add=()=>{
  const d=more(p,'新增独立物理链')
  d.open=!related.length
  let seg=select(row(d,'段数'),Array.from({length:MAX_LINKS},(_,i)=>[i+1,i+1+' 段']),3,()=>{})
  const axis=select(row(d,'位移方向'),[['X','水平'],['Y','垂直'],['normal','沿关节法线']],'X',()=>{})
  let r=line(d)
  for(let flip of [false,true])btn(r,flip?'下端固定':'上端固定',()=>edit(()=>{
   resetPose();evaluate(0);chain(l,flip,+seg.value,.14,axis.value)
   spring=S.springs.length-1;scope='base';mode='bones';linkIndex=0;inkLink=-1;physicsSection='rig'
  }))
  info(d,'长发从上端固定，耳朵从下端固定。可叠加独立的水平和垂直运动。')
 }
 if(!related.length){sub(p,display(l)+' · 物理');add()}
 if(!S.springs.length)return
 let choices=S.springs.map((s,i)=>[i,(related.includes(s)?'◆ ':'')+(i+1)+' · '+(byId(s.owner)?display(byId(s.owner)):label(s.outputs[0]?.[0]||'物理组'))+' / '+s.joints.length+' 段'])
 choices.sort((a,b)=>+related.includes(S.springs[b[0]])-+related.includes(S.springs[a[0]]))
 if(!g)choices.unshift([-1,'浏览全模型物理组'])
 select(p,choices,spring,v=>focusRig(l,S.springs[+v]))
 if(!g)return
 linkIndex=clamp(linkIndex,0,Math.max(0,g.joints.length-1))
 if(own){
  const r=ensureRig(g),line1=line(p)
  btn(line1,'编辑链条',()=>{physicsSection='rig';rigMode(mode==='bones'?'pick':'bones')},mode==='bones'?'on':'')
  btn(line1,'权重笔刷',()=>{physicsSection='paint';rigMode('weights')},mode==='weights'?'on':'')
  btn(line1,'聚焦发束',()=>{if(mode!=='bones')rigMode('bones');focusLayer()})
  let row1=line(p)
  for(let [k,label] of [['rig','链条'],['joint','关节'],['input','驱动'],['paint','权重']])btn(row1,label,()=>{
   physicsSection=k
   if(k==='paint')rigMode('weights')
   else {if(mode==='weights')mode='pick';refresh()}
  },physicsSection===k?'on':'')
  if(physicsSection==='rig'){
   let z=row(p,'关节段数')
   let n=select(z,Array.from({length:MAX_LINKS},(_,i)=>[i+1,(i+1)+' 段']),g.n,()=>{})
   btn(z,'应用',()=>{if(+n.value!==g.n)edit(()=>{resizeChain(l,g,+n.value);mode='bones'})},'pill')
   let rr=line(p)
   btn(rr,'沿透明轮廓拟合',()=>changeRig(l,g,()=>{ensure(traceHair(l,g),'原图缺少可用轮廓，请拖动控制点');mode='bones'},true)).disabled=!l.region
   btn(rr,'交换根梢',()=>changeRig(l,g,()=>{r.path.reverse();g.flip=!g.flip;mode='bones'},true))
   select(row(p,'位移方向'),[['X','水平'],['Y','垂直'],['normal','沿关节法线']],r.axis,v=>changeRig(l,g,()=>r.axis=v,true))
   for(let [obj,k,text,min,max,step] of [[g,'amp','动作幅度',0,1,.005],[r,'fixed','根部锁定',0,.95,.01],[r,'falloff','衰减指数',.35,4,.05]]){
    slider(p,text,obj[k],min,max,step,(v,d)=>{if(d)changeRig(l,g,()=>obj[k]=v,true)})
   }
   info(p,'在「编辑链条」中拖动紫色发根和各节关节。根部锁定为整条曲线的比例。改变段数会重新采样参数与权重。')
   sub(p,'网格 · '+l.count+' 顶点')
   const samples=l.grid?l.grid[1]*(l.subdivision||1)+1:new Set(Array.from(model.nodes.get(l.id).xy).filter((v,i)=>i%2).map(v=>Math.round(v))).size
   if(samples<=g.n)info(p,'当前纵向采样较少。优先细分网格，再观察末端摆动。')
   btn(line(p),'细分网格 × 4',()=>edit(()=>{densify(l);mode='mesh';scope='base'}))
  }
  if(physicsSection==='paint'){
   select(row(p,'作用范围'),[[-1,'整条链'],...g.joints.map((_,i)=>[i,'只画第 '+(i+1)+' 节'])],inkLink,v=>{inkLink=+v;rigMode('weights')})
   const a=line(p)
   for(let [t,v] of [['固定',0],['半跟随',.5],['全跟随',1]])btn(a,t,()=>{weightInk=v;rigMode('weights')},weightInk===v?'on':'')
   slider(p,'目标权重',weightInk,0,1,.01,v=>weightInk=v)
   slider(p,'笔刷半径',weightSize,3,180,1,v=>weightSize=v)
   slider(p,'笔刷强度',paintPower,.01,1,.01,v=>paintPower=v)
   info(p,'蓝色固定，橙色跟随。每节权重与整链权重相乘。笔刷在默认姿态生效。')
   btn(line(p),'重置当前范围',()=>changeRig(l,g,()=>maskArray(g,true).fill(1),true))
  }
 }else{
  info(p,related.includes(g)?'该物理组来自原模型。可调整运动值，原包未保留可拖拽的发根路径。':'全模型物理组 · 当前选中的部件没有直接使用它。')
  let tabs=line(p)
  if(!['joint','input'].includes(physicsSection))physicsSection='joint'
  for(let [k,t] of [['joint','关节参数'],['input','驱动输入']])btn(tabs,t,()=>{physicsSection=k;inspect()},physicsSection===k?'on':'')
 }
 if(physicsSection==='joint'&&g.joints.length){
  jointSelector(p,g)
  let j=g.joints[linkIndex]
  sub(p,'第 '+(linkIndex+1)+' 节 · '+g.joints.length+' 节')
  for(let [k,t,lo,hi,inc] of [[0,'响应',.01,4,.01],[1,'惯性',0,1,.005],[2,'加速度',.01,12,.01],[3,'摆长',.05,24,.01]]){
   slider(p,t,j[k],Math.min(j[k],lo),Math.max(hi,j[k]),inc,(v,d)=>{if(d)edit(()=>j[k]=v)})
  }
  for(let o of g.outputs.filter(o=>o[1]===linkIndex+1))slider(p,'输出增益',o[2],Math.min(-10,o[2]),Math.max(10,o[2]),.01,(v,d)=>{if(d)edit(()=>o[2]=v)})
  if(own)slider(p,'影响范围',g.rig.range[linkIndex],.05,1,.01,(v,d)=>{if(d)changeRig(l,g,()=>g.rig.range[linkIndex]=v,true)})
  info(p,'摆长控制模拟中的摆锤长度。画布上的点决定权重分布。输出填负数可反转运动。')
  btn(line(p),'将本节动力参数复制到整链',()=>edit(()=>{for(let i=0;i<g.joints.length;i++)g.joints[i]=j.slice()}))
 }
 if(physicsSection==='input'){
  slider(p,'平移行程',g.travel,Math.min(0,g.travel),Math.max(80,g.travel),.1,(v,d)=>{if(d)edit(()=>g.travel=v)})
  slider(p,'倾斜范围',g.tilt,Math.min(0,g.tilt),Math.max(120,g.tilt),1,(v,d)=>{if(d)edit(()=>g.tilt=v)})
  for(let [i,input] of g.inputs.entries()){
   let a=line(p)
   select(a,Object.keys(S.parameters).filter(k=>!k.startsWith('Swing')||input[0]===k).map(k=>[k,label(k)]),input[0],v=>edit(()=>input[0]=v))
   let axis=select(a,[['X','X'],['Y','Y'],['Angle','角度']],input[1],v=>edit(()=>input[1]=v))
   axis.style.maxWidth='68px'
   btn(a,'×',()=>edit(()=>g.inputs.splice(i,1)),'danger').title='移除输入'
   slider(p,'输入增益',input[2],Math.min(-4,input[2]),Math.max(4,input[2]),.01,(v,d)=>{if(d)edit(()=>input[2]=v)})
  }
  btn(line(p),'添加驱动源',()=>edit(()=>g.inputs.push([Object.keys(S.parameters)[0],'X',.1]))).disabled=g.inputs.length>=32
 }
 if(related.length)add()
 btn(line(p),'移除此物理组',()=>{if(confirm('移除正在浏览的物理组？可撤销。'))edit(()=>removeRig(byId(g.owner)||l,g))},'danger')
}
function configureSpring(g,o){
 const l=byId(g.owner)
 if(l&&g.weights&&o.segments!=null&&g.n!==o.segments)resizeChain(l,g,o.segments)
 if(o.joint!==undefined){
  const j=numeric(o.joint,1,g.joints.length)-1
  ensure(Number.isInteger(j),'关节编号应是整数')
  for(let [i,k,min,max] of [[0,'response',.01,4],[1,'inertia',0,1],[2,'acceleration',.01,12],[3,'length',.05,24]])if(o[k]!=null)g.joints[j][i]=numeric(o[k],min,max)
  if(o.gain!=null)for(let a of g.outputs.filter(a=>a[1]===j+1))a[2]=numeric(o.gain,-10,10)
 }
 if(o.inputs){ensure(Array.isArray(o.inputs)&&o.inputs.length<=32,'驱动源最多 32 个');g.inputs=o.inputs}
 for(let [k,max] of [['travel',80],['tilt',120]])if(o[k]!=null)g[k]=numeric(o[k],0,max)
 if(!l||!g.weights){ensure(!['path','fixed','range','falloff','segments','strength','axis'].some(k=>o[k]!=null),'运行包不含链条绘制数据');return}
 const r=ensureRig(g)
 if(o.trace)ensure(traceHair(l,g),'无法拟合轮廓')
 if(o.path){
  ensure(Array.isArray(o.path)&&o.path.length===g.n+1,'路径需要段数 + 1 个坐标')
  r.path=o.path.map(([x,y])=>[numeric(x,-.5,1.5),numeric(y,-.5,1.5)])
 }
 if(o.axis){ensure(['X','Y','normal'].includes(o.axis),'无效方向');r.axis=o.axis}
 if(o.fixed!=null)r.fixed=numeric(o.fixed,0,.95)
 if(o.falloff!=null)r.falloff=numeric(o.falloff,.35,4)
 if(o.strength!=null)g.amp=numeric(o.strength,0,1)
 if(o.range!=null){ensure(Number.isInteger(o.joint)&&o.joint<=g.n&&o.joint>=1,'需要关节编号');r.range[o.joint-1]=numeric(o.range,.05,1)}
 writeWeights(l,g)
}