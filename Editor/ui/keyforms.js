'use strict'
// Expand a dense tensor by one parameter. Existing keyed shapes and mix offsets
// remain untouched, so the new tensor initially reproduces the same poses.
function shapeStride(l){return l.type==='mesh'?2*l.count:l.type==='pivot'?4:2*(l.cols+1)*(l.rows+1)}
function appendAxis(l,id){
 const [axes,off]=l.shape
 ensure(axes.length<5&&!axes.some(a=>a[0]===id)&&Object.hasOwn(S.parameters,id),'该参数已存在，或联合轴已达 5 个')
 const keys=[...new Set(S.parameters[id])]
 ensure(keys.length>1,'不可使用固定参数')
 const stride=shapeStride(l),size=stride*frames(l.shape)
 ensure(size*keys.length+B.length<=8388608,'加入该轴会超过角色包容量')
 let next=new Float32Array(size*keys.length)
 for(let i=0;i<size;i+=stride)for(let j=0;j<keys.length;j++)
  next.set(B.subarray(off+i,off+i+stride),i*keys.length+j*stride)
 l.shape=[[...axes,[id,keys]],append(next)]
}
function splitKey(l,id,key){
 const axes=structuredClone(l.shape[0]),i=axes.findIndex(a=>a[0]===id)
 ensure(i>=0,'请先添加参数轴')
 const keys=axes[i][1],at=keys.findIndex(v=>v>key)
 ensure(Number.isFinite(key)&&at>0&&keys.length<64&&keys.every(k=>Math.abs(k-key)>.0001),'选择两个关键值之间的新值')
 const block=shapeStride(l)*axes.slice(i+1).reduce((n,a)=>n*a[1].length,1)
 const groups=axes.slice(0,i).reduce((n,a)=>n*a[1].length,1),n=keys.length,len=groups*(n+1)*block
 ensure(len+B.length<=8388608,'加点后超过角色包容量')
 const data=new Float32Array(len),ratio=(key-keys[at-1])/(keys[at]-keys[at-1])
 for(let j=0;j<groups;j++){
  let src=l.shape[1]+j*n*block,dst=j*(n+1)*block
  data.set(B.subarray(src,src+at*block),dst)
  for(let k=0;k<block;k++)data[dst+at*block+k]=B[src+(at-1)*block+k]*(1-ratio)+B[src+at*block+k]*ratio
  data.set(B.subarray(src+at*block,src+n*block),dst+(at+1)*block)
 }
 keys.splice(at,0,key);l.shape=[axes,append(data)]
}
function keyPanel(p,l){
 const d=more(p,'联合关键帧 · '+l.shape[0].length+' / 5 轴')
 info(d,'将多个参数组合到同一组形状。先调整已有动作，再给单独的组合姿态加修正。')
 const available=Object.keys(S.parameters).filter(k=>!l.shape[0].some(a=>a[0]===k)&&!k.startsWith('Swing'))
 const fields=line(d)
 let k=select(fields,available.map(k=>[k,label(k)]),available[0],()=>{})
 const done=()=>{
  playing=false
  if(l.type==='grid'){
   for(let [id,keys] of l.shape[0])pose[id]=keys.reduce((a,b)=>Math.abs(b-pose[id])<Math.abs(a-pose[id])?b:a)
  }else{scope='shape';mode='mesh';snapKeys(l)}
 }
 btn(fields,'添加轴',()=>edit(()=>{appendAxis(l,k.value);done()})).disabled=l.shape[0].length>=5||!available.length
 for(let [id,keys] of l.shape[0]){
  sub(d,label(id)+' · '+keys.length+' 个关键值')
  let r=line(d),x=el(r,'input');x.type='number';x.step='any'
  x.value=+(pose[id]??0).toFixed(4)
  btn(r,'插入中间关键值',()=>edit(()=>{splitKey(l,id,+x.value);pose[id]=+x.value;done()}))
 }
}
// Construct a hierarchy for new layered figures. All coordinates originate in the
// imported layers. No reference model, atlas or previous motion data are read.
function bodyGroup(layers,pivot){
 if(!layers.length||!pivot)return
 const w=S.size[0],h=S.size[1],coords=[]
 const axes=['ParamBodyAngleX','ParamBodyAngleY','ParamBodyAngleZ'].map(k=>[k,S.parameters[k]])
 if(axes.some(a=>!a[1]))return
 eachXY((u,v)=>{
  for(let z=-1;z<=1;z++)for(let j=0;j<=6;j++)for(let i=0;i<=4;i++){
   let x=i*w/4,y=j*h/6,blend=clamp((.57-y/h)/.34,0,1)
   coords.push(x+blend*(w*.025*u+z*(.51*h-y)*.055),y+blend*(-.012*h*v+(x-.5*w)*z*.055))
  }
 })
 const id='Body'+newID()
 S.layers.unshift({type:'grid',id,name:'身体 · 肩颈联动',cols:4,rows:6,parent:null,mix:[],shape:[axes,append(coords)]})
 for(let l of layers){
  for(let [off,n] of coordBlocks(l))for(let i=off;i<off+n*l.count*2;i+=2){B[i]/=w;B[i+1]/=h}
  l.parent=id
 }
 pivot.parent=id;pivot.units=[w,h];pivotKeys(pivot)
}
function detailBind(plans){
 const head=plans.find(a=>a.role==='head')?.l||plans.find(a=>a.role==='mouth')?.l
 const pivot=lineage(head).find(g=>g.control)
 ensure(pivot,'精细绑定至少需要一个跟随头部的部件')
 const body=plans.filter(a=>['neck','shade','torso','body'].includes(a.role)&&!a.l.parent).map(a=>a.l)
 bodyGroup(body,pivot)
 const ids=['ParamEyeLSmile','ParamEyeRSmile']
 for(let k of ids)S.parameters[k]??=[0,0,1]
 for(let side of ['L','R']){
  let members=plans.filter(p=>['open','shut','iris'].includes(p.role.slice(0,-1))&&p.role.endsWith(side)).map(p=>p.l)
  if(members.length){
   const g=envelope(members,side==='L'?'左眼 · 笑眼与开合':'右眼 · 笑眼与开合',4,3)
   const mid=g.shape[1]+4*40,grid=B.slice(mid,mid+40),box=extent(grid),a=[]
   for(let blink of [0,1])for(let smile of [0,1])for(let i=0;i<40;i+=2){
    let t=(grid[i]-box[0])/(box[2]-box[0])
    a.push(grid[i],grid[i+1]-(box[3]-box[1])*smile*(.24-.1*blink)*4*t*(1-t))
   }
   g.shape=[[['ParamEye'+side+'Open',[0,1]],['ParamEye'+side+'Smile',[0,1]]],append(a)]
  }
 }
 for(let {l,role} of plans){
  if(!l.parent||l.shape[0].length)continue
  const side=role.slice(-1)
  let axes=[]
  if(/^open|^iris/.test(role))axes=['ParamEye'+side+'Open','ParamEye'+side+'Smile','ParamEyeBallX','ParamEyeBallY']
  if(/^shut/.test(role))axes=['ParamEye'+side+'Smile']
  if(/^brow/.test(role))axes=['ParamBrow'+side+'Y','ParamBrow'+side+'Angle','ParamEye'+side+'Open','ParamEye'+side+'Smile']
  if(role==='mouth'||role==='closed')axes=['ParamMouthForm','ParamMouthOpenY']
  if(role==='head'){
   axes=['ParamAngleX','ParamAngleY']
   if(/face|脸|鼻|nose/i.test(l.name))axes.push('ParamMouthOpenY')
  }
  for(let key of axes)appendAxis(l,key)
 }
 rebuild();resetPose();evaluate(0)
 // Let opening the mouth slightly lower the jaw without pulling on the eyes.
 for(let p of plans.filter(a=>a.role==='head'&&/face|脸/i.test(a.l.name))){
  let l=p.l,m=model.nodes.get(l.id),[x,y,X,Y]=extent(m.xy)
  if(!l.shape[0].some(a=>a[0]==='ParamMouthOpenY'))continue
  let values={ParamMouthOpenY:1}
  for(let u of S.parameters.ParamAngleX)for(let v of S.parameters.ParamAngleY){
   let start=shapeIndex(l,{...values,ParamAngleX:u,ParamAngleY:v})
   for(let i=0;i<m.xy.length;i+=2){
    let strength=clamp(((m.xy[i+1]-y)/(Y-y)-.78)/.22,0,1)**2
    let [a,b]=invertPoint(m,m.local[i],m.local[i+1],m.xy[i],m.xy[i+1]+strength*.016*(Y-y))
    B[start+i]+=a-m.local[i];B[start+i+1]+=b-m.local[i+1]
   }
  }
 }
 // Individual corrective cages sit under the shared face and head cages.
 for(let {l,role} of plans){
  if(!l.parent||role==='skip'||['neck','shade'].includes(role))continue
  if(role==='head'&&/hair|耳|发|脸|face|鼻|nose/i.test(l.name)){
   const strand=/hair|耳|发/i.test(l.name)
   envelope([l],display(l)+' · 局部修正',strand?3:5,strand?5:4)
  }
 }
 const mouth=plans.filter(a=>a.role==='mouth'||a.role==='closed').map(a=>a.l)
 if(mouth.length&&mouth.every(l=>l.parent===mouth[0].parent)){
  const g=envelope(mouth,'口型 · 发音修正',4,3)
  const neutral=B.slice(g.shape[1]+160,g.shape[1]+200)
  const [x,y,X,Y]=extent(neutral),cx=(X+x)/2,cy=(Y+y)/2
  for(let [k,sx,sy] of [['A',.08,.17],['I',.23,-.25],['U',-.27,.04],['E',.12,-.1],['O',-.23,.28]]){
   let id='Param'+k
   S.parameters[id]??=[0,0,1]
   const delta=new Float32Array(80)
   for(let i=0;i<40;i+=2){delta[40+i]=(neutral[i]-cx)*sx;delta[41+i]=(neutral[i+1]-cy)*sy}
   g.mix.push([id,[0,1],append(delta),[]])
  }
 }
 B=compactModel(S,B);rebuild();resetPose();evaluate(0)
}
function refineArtwork(plans){
 ensure(S.workshop&&plans.some(p=>p.role==='head'||p.role==='mouth'),'请先为脸部图层指定用途')
 for(let {l,role} of plans){
  if(role==='skip'||!l.grid||l.freeUV||l.parent||l.mix.length||l.shape[0].length)continue
  let x=[],y=[];for(let i=0;i<l.count;i++){x.push(B[l.base+2*i]);y.push(B[l.base+2*i+1])}
  const a=Math.min(...x),b=Math.min(...y),w=Math.max(...x)-a,h=Math.max(...y)-b
  // Preserve an artist's hand-edited base mesh, including reflections.
  const [cols,rows]=l.grid
  if(x.some((v,i)=>Math.abs(v-a-w*(i%(cols+1))/cols)>.002||Math.abs(y[i]-b-h*Math.floor(i/(cols+1))/rows)>.002))continue
  const cell=S.size[1]/(role==='torso'?48:role==='head'?73:120)
  let nx=clamp(Math.ceil(w/cell),4,24),ny=clamp(Math.ceil(h/cell),3,30)
  if(/sleeve|袖|legwear|腿|bottomwear|裙/.test(l.name)){nx=clamp(Math.ceil(w/(S.size[1]/100)),6,18);ny=clamp(Math.ceil(h/(S.size[1]/77)),7,34)}
  if(role==='mouth'){nx=Math.max(nx,10);ny=Math.max(ny,6)}
  if(role==='torso'){nx=Math.max(nx,19);ny=Math.max(ny,21)}
  if(/脸|face/.test(l.name)){nx=Math.max(nx,12);ny=Math.max(ny,15)}
  if(/耳|lynx/.test(l.name)){nx=Math.max(nx,8);ny=Math.max(ny,9)}
  if(/^open|^iris|^brow|mouth/.test(role))nx=Math.max(nx,7)
  fitGrid(l,nx,ny,[a,b,w,h]);setUV(l,A)
 }
 B=compactModel(S,B);rebuild();resetPose();evaluate(0)
}
function buildCharacter(plans,depth=true,detail=false,hair=false){
 if(!detail)ensure(!plans.some(p=>p.role==='body'),'身体随动需要勾选精细绑定')
 if(detail){
  ensure(depth&&!S.layers.some(l=>l.type!=='mesh'||l.mix.length||l.shape[0].length||l.freeUV),'精细绑定用于刚导入的未绑定分层工程。已有绑定时请关闭精细选项。')
  refineArtwork(plans)
 }
 quickBind(plans,depth,detail)
 if(detail)detailBind(plans)
 if(hair){rebuild();autoHair(detail)}
}
