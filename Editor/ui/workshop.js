'use strict'
// Wrap sibling meshes in a lattice without changing their default world geometry.
const byId=k=>S.layers.find(l=>l.id===k)
function lineage(l){
 const a=[]
 for(let p=l?.parent;p;){const g=byId(p);if(!g||a.includes(g))break;a.push(g);p=g.parent}
 return a
}
function extent(xy){
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 for(let i=0;i<xy.length;i+=2){x=Math.min(x,xy[i]);X=Math.max(X,xy[i]);y=Math.min(y,xy[i+1]);Y=Math.max(Y,xy[i+1])}
 return [x,y,X,Y]
}
function coordBlocks(l){
 return [[l.base,1,'base'],[l.shape[1],frames(l.shape),'shape'],...l.mix.map(m=>[m[2],m[1].length,'mix'])]
}
function xyAxes(){
 const a=['ParamAngleX','ParamAngleY'].map(k=>[k,S.parameters[k]])
 ensure(a.every(([,v])=>v&&v[0]<v[1]&&v[1]<v[2]),'转脸和抬头参数必须有三个关键值');return a
}
function eachXY(callback){
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)callback(x,y)
}
function envelope(meshes,name,cols=4,rows=4,style='flat'){
 ensure(meshes.length&&new Set(meshes).size===meshes.length&&meshes.every(l=>l.type==='mesh'&&l.parent===meshes[0].parent),'只能组合同一父级下的不同绘制层')
 ensure([cols,rows].every(x=>Number.isInteger(x)&&x>=1&&x<=16),'网格分段应为 1 到 16')
 ensure(S.workshop&&S.layers.length<1024,'请从分层工程创建变形器')
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 for(let l of meshes){
  let [a,b,c,d]=extent(B.subarray(l.base,l.base+l.count*2))
  x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,c);Y=Math.max(Y,d)
 }
 let w=X-x,h=Y-y;ensure(w>1e-6&&h>1e-6,'空的控制区域')
 x-=.03*w;y-=.03*h;w*=1.06;h*=1.06
 const coords=[]
 eachXY((u,v)=>{
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   let a=i/cols,b=j/rows,dx=0,dy=0
   if(style==='head'){
    const bulge=4*a*(1-a),fall=4*b*(1-b)
    dx=u*(.032*bulge*fall-.012*(a-.5)*u+.008*(b-.5)*v)
    dy=-v*(.012*bulge*fall-.007*v*(b-.5))+.012*(a-.5)*u*fall
   }
   if(style==='features'){
    dx=.062*u*(1-.55*(a-.5)**2)+.017*u*v*(b-.5)-.06*u*u*(a-.5)
    dy=-.045*v+.025*u*(a-.5)+.017*v*u*(a-.5)
   }
   coords.push(x+w*(a+dx),y+h*(b+dy))
  }
 })
 const g={id:'Warp'+newID(),name,type:'grid',parent:meshes[0].parent??null,cols,rows,shape:[xyAxes(),append(coords)],mix:[],wrap:true}
 S.layers.splice(Math.min(...meshes.map(l=>S.layers.indexOf(l))),0,g)
 for(let l of meshes){
  for(let [off,n,kind] of coordBlocks(l))for(let i=off;i<off+n*l.count*2;i+=2){
   B[i]=(B[i]-(kind==='base'?x:0))/w;B[i+1]=(B[i+1]-(kind==='base'?y:0))/h
  }
  l.parent=g.id
 }
 return g
}
function addNine(l){
 ensure(l.type==='mesh'&&!l.shape[0].length,'已有形状轨道，不能覆盖')
 let initial=B.slice(l.shape[1],l.shape[1]+2*l.count)
 let block=new Float32Array(18*l.count);for(let k=0;k<9;k++)block.set(initial,2*l.count*k)
 l.shape=[xyAxes(),append(block)]
}
function shapeIndex(l,values=pose){
 let key=0
 for(let [id,keys] of l.shape[0]){
  let i=keys.findIndex(v=>Math.abs(v-values[id])<.0001)
  ensure(i>=0,'请先选一个关键姿态，再拖动控制点')
  key=key*keys.length+i
 }
 return l.shape[1]+key*2*(l.type==='grid'?(l.cols+1)*(l.rows+1):l.count)
}
function neckFollow(neck,shade,g){
 if(!neck||neck.parent||neck.shape[0].length)return
 const c=g.control,[x,y,X,Y]=extent(B.subarray(neck.base,neck.base+2*neck.count))
 function follow(l,shadow){
  let data=[],opacity=[]
  eachXY((u,v)=>{
   for(let z=-1;z<=1;z++){
    let a=z*c.turn*Math.PI/180
    for(let i=l.base;i<l.base+2*l.count;i+=2){
     const px=B[i]-c.x,py=B[i+1]-c.y
     let t=shadow?1:clamp((Y-B[i+1])/(Y-y),0,1)
     t=t*t*(3-2*t)
     const horizon=(X-x)*.05*u
     data.push(t*(u*c.dx+horizon+((Math.cos(a)-1)*px-Math.sin(a)*py)*(shadow?1:.45)),t*(-v*c.dy+Math.sin(a)*px+(Math.cos(a)-1)*py)+(shadow?-v*(Y-y)*.055:0))
    }
    opacity.push(.93-.07*v-.06*Math.abs(z))
   }
  })
  let ax=[...xyAxes(),['ParamAngleZ',S.parameters.ParamAngleZ]]
  l.shape=[ax,append(data)]
  if(shadow){l.clip=[neck.id];l.tracks.OPACITY=[ax,append(opacity)]}
 }
 follow(neck,false)
 if(shade&&!shade.parent&&!shade.shape[0].length)follow(shade,true)
}
function dimensional(plans){
 let head=plans.filter(p=>['head','mouth','closed','openL','openR','shutL','shutR','browL','browR','irisL','irisR'].includes(p.role)).map(p=>p.l)
 if(!head.length)return
 let g=byId(head[0].parent)
 ensure(g?.control,'头部组无效')
 // Anchor head rotations near chin, restrain movement near the collar.
 g.control.turn=14;g.control.dx*=.72;g.control.dy*=.47;pivotKeys(g)
 envelope(head,'头部 · 整体透视',6,6,'head')
 const features=plans.filter(p=>head.includes(p.l)&&(p.role!=='head'||/nose|鼻/i.test(p.l.name))).map(p=>p.l)
 if(features.length)envelope(features,'五官 · 远近透视',5,4,'features')
 const part=k=>plans.find(p=>p.role===k)?.l
 neckFollow(part('neck'),part('shade'),g)
 for(let p of plans){
  if(!/^open[LR]$/.test(p.role))continue
  const l=p.l,m=l.mix.find(m=>m[0]==='ParamEye'+p.role.slice(-1)+'Open')
  if(!m||p.role==='skip')continue
  // Shape already follows eye opening. Keep pupil and eye white clipped together.
  const mate=part('iris'+p.role.slice(-1))
  if(mate&&/眼白|eyewhite/i.test(l.name))mate.clip=[l.id]
 }
}
function splitTriangle(l,face,weights=[1/3,1/3,1/3]){
 ensure(Number.isInteger(face)&&face>=0&&face*3+2<l.triangles.length&&l.count<65535,'三角形不存在')
 ensure(weights.every(v=>v>.01&&v<1)&&Math.abs(weights.reduce((x,y)=>x+y,0)-1)<.00001,'请点在三角形内部')
 const idx=l.triangles.slice(face*3,face*3+3),n=l.count
 function grow(off,num){
  let data=new Float32Array((n+1)*2*num)
  for(let k=0;k<num;k++){
   const src=off+2*n*k,at=2*(n+1)*k
   data.set(B.subarray(src,src+n*2),at)
   for(let d=0;d<2;d++)data[at+2*n+d]=idx.reduce((a,b,i)=>a+weights[i]*B[src+2*b+d],0)
  }
  return append(data)
 }
 if(l.grid&&!l.freeUV){
  const [w,h]=l.grid;l.freeUV=[]
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++)l.freeUV.push(i/w,j/h)
 }
 if(l.freeUV)for(let d=0;d<2;d++)l.freeUV.push(idx.reduce((a,b,i)=>a+weights[i]*l.freeUV[2*b+d],0))
 for(let g of owned(l))for(let arr of [g.weights,...Object.values(g.rig?.masks||{})])arr.push(idx.reduce((a,b,i)=>a+weights[i]*arr[b],0))
 l.base=grow(l.base,1);l.uv=grow(l.uv,1);l.shape[1]=grow(l.shape[1],frames(l.shape))
 for(let m of l.mix)m[2]=grow(m[2],m[1].length)
 const [a,b,c]=idx;l.triangles.splice(face*3,3,a,b,n,b,c,n,c,a,n);l.count++
}
function splitAt(x,y){
 const m=selectedNode(),p=m.xy,t=m.indices
 for(let i=0;i<t.length;i+=3){
  let a=t[i]*2,b=t[i+1]*2,c=t[i+2]*2,u=p[b]-p[a],v=p[b+1]-p[a+1],s=p[c]-p[a],w=p[c+1]-p[a+1],d=u*w-s*v
  if(Math.abs(d)<1e-7)continue
  let h=((x-p[a])*w-(y-p[a+1])*s)/d,k=((y-p[a+1])*u-(x-p[a])*v)/d
  if(Math.min(h,k,1-h-k)>.01){edit(()=>splitTriangle(current(),i/3,[1-h-k,h,k]));return}
 }
 toast('请在三角形内部点选，避开边线')
}

function autoHair(detail=false){
 let count=0
 resetPose();evaluate(0)
 for(let l of list()){
  if(!/hair|发|猫耳|耳朵|叶芽/i.test(l.name)||/crown|bob|nape|主发|头顶|后脑/.test(l.name)||S.springs.some(g=>g.owner===l.id))continue
  const pinBelow=/lynx|耳|tuft|呆毛|叶芽/.test(l.name)
  const main=chain(l,pinBelow,pinBelow?2:3,pinBelow?.13:.067);count++
  if(detail){
   const second=chain(l,pinBelow,1,pinBelow?.014:.021,'Y')
   second.inputs=[['ParamAngleY','X',.6],['ParamBodyAngleY','X',.3],['ParamBreath','X',.05]]
   second.outputs[0][2]=.85
  }
 }
 return count
}
function compactModel(s,buf){
 // Discard superseded vertex tables when saving. Keep all active tracks self contained.
 let blocks=[],total=0
 function copy(obj,key,n){
  let off=obj[key];ensure(Number.isInteger(off)&&off>=0&&n>=0&&off+n<=buf.length,'保存时发现无效轨道')
  blocks.push(buf.subarray(off,off+n));obj[key]=total;total+=n
 }
 for(let l of s.layers){
  let n=l.type==='mesh'?l.count*2:l.type==='grid'?(l.cols+1)*(l.rows+1)*2:4
  copy(l.shape,1,frames(l.shape)*n)
  for(let m of l.mix)copy(m,2,m[1].length*n)
  if(l.type==='mesh'){
   copy(l,'base',n);copy(l,'uv',n)
   for(let [id,q] of Object.entries(l.tracks)){
    ensure(['MULTIPLY_COLOR','OPACITY','DRAW_ORDER'].includes(id),'不支持的轨道 '+id)
    copy(q,1,frames(q)*(id==='MULTIPLY_COLOR'?3:1))
   }
  }
 }
 ensure(total<=8388608,'有效网格数据超过 32 MiB')
 let result=new Float32Array(Math.max(1,total)),p=0
 for(let b of blocks){result.set(b,p);p+=b.length}
 return result
}
let warpID='',weightInk=0,weightSize=45
function targetWarp(){return lineage(current()).find(p=>p.id===warpID&&p.type==='grid')}
function toolNode(){return mode==='warp'?model?.nodes.get(warpID):selectedNode()}
function chooseWarp(g){
 if(!g)return
 playing=false;tab='warp';mode='warp';warpID=g.id;scope='base'
 for(let [id,keys] of g.shape[0])pose[id]=keys.reduce((a,b)=>Math.abs(pose[id]-a)<Math.abs(pose[id]-b)?a:b)
 refresh()
}
function warpPaint(m){
 let c=m.cols+1,n=c*(m.rows+1)
 let p=i=>[m.xy[2*i]*zoom+ox,m.xy[2*i+1]*zoom+oy]
 ctx.beginPath()
 for(let i=0;i<n;i++){if(i%c){ctx.moveTo(...p(i-1));ctx.lineTo(...p(i))}if(i>=c){ctx.moveTo(...p(i-c));ctx.lineTo(...p(i))}}
 ctx.lineWidth=3;ctx.strokeStyle='#202a674d';ctx.stroke()
 ctx.lineWidth=1.4;ctx.strokeStyle='#5de4e6';ctx.stroke()
 for(let i=0;i<n;i++){ctx.beginPath();ctx.arc(...p(i),4.1,0,2*Math.PI);ctx.fillStyle=drag?.point===i?'#ffbe64':'white';ctx.fill();ctx.strokeStyle='#246894';ctx.stroke()}
}
function warpPanel(p,l){
 const groups=lineage(l).filter(g=>g.type==='grid')
 sub(p,display(l)+' · 变形层级')
 if(!groups.length)info(p,'创建曲面后可拖动控制点，让多个部件一起变形。')
 for(let g of groups.reverse()){
  let b=btn(p,g.name+'　'+g.cols+'×'+g.rows,()=>chooseWarp(g),'warpItem'+(mode==='warp'&&g.id===warpID?' on':''))
  b.title=g.id
 }
 if(S.workshop){
  let d=more(p,'新建曲面变形器')
  d.open=!groups.length
  const name=el(d,'input');name.value=display(l)+' · 曲面';name.maxLength=60
  let res=select(row(d,'控制格'),[2,3,4,6,8].map(n=>[n,n+' × '+n]),4,()=>{})
  let items=el(d,'div','pickLayers')
  const chosen=list().filter(a=>a.parent===l.parent).map(a=>{
   let r=el(items,'label'),box=el(r,'input');box.type='checkbox';box.checked=a===l;box.disabled=a===l;r.append(' '+display(a));return [a,box]
  })
  btn(line(d),'包裹选中图层',()=>{
   let g
   if(edit(()=>{resetPose();g=envelope(chosen.filter(x=>x[1].checked).map(x=>x[0]),name.value||'新曲面',+res.value,+res.value)}))chooseWarp(g)
  },'primary')
 }
 const r=line(p)
 btn(r,l.shape[0].length?'编辑局部关键帧':'给本层添加九宫格',()=>{
  if(!l.shape[0].length&&!edit(()=>addNine(l)))return
  scope='shape';mode='mesh';playing=false;snapKeys(l);refresh()
 })
 info(p,'局部关键帧只修改当前部件。曲面控制点影响其全部子层。')
 if(!S.parameters.ParamAngleX||!S.parameters.ParamAngleY)return
 sub(p,'九宫格 · 转脸 × 抬头')
 let t=el(p,'div','pad')
 for(let y of [1,0,-1])for(let x of [-1,0,1]){
  let X=S.parameters.ParamAngleX[x+1],Y=S.parameters.ParamAngleY[y+1]
  let b=btn(t,['左上','抬头','右上','向左','正面','向右','左下','低头','右下'][(1-y)*3+x+1],()=>{
   playing=false;pose.ParamAngleX=X;pose.ParamAngleY=Y;refresh()
  },pose.ParamAngleX===X&&pose.ParamAngleY===Y?'on':'')
  b.title='X '+X+' · Y '+Y
 }
 if(mode==='warp'||mode==='mesh'){
  const g=mode==='warp'?targetWarp():l
  if(g&&!g.shape[0].some(a=>a[0]==='ParamAngleX'||a[0]==='ParamAngleY'))info(p,'当前层没有转脸或抬头关键值，拖动会影响全部方向。')
  if(g)for(let [k,values] of g.shape[0])if(!['ParamAngleX','ParamAngleY'].includes(k)||values.length>3){
   select(row(p,label(k)),values.map(v=>[v,v]),pose[k],v=>{pose[k]=+v;refresh()})
  }
  if(mode==='warp'&&g)keyPanel(p,g)
  slider(p,'影响半径',brush,0,250,1,v=>brush=v)
 }
 btn(line(p),'九宫格检查图',()=>showSheet(),'primary')
}

function drawSheet(c,bg='#303d57',crop=null,overrides={}){
 const old={pose,playing},W=canvas.clientWidth,H=canvas.clientHeight,[w,h]=S.size,ctx=c.getContext('2d')
 let warnings=[],count=0
 const region=crop||[w*.5,h*(h>w*1.6?.145:.43),h>w*1.6?.63*w:w*1.02]
 const [cx,cy,width]=region,scale=Math.min(W,H)/width,side=width*scale*canvas.height/H
 const ox=W/2-cx*scale,oy=H/2-cy*scale
 const cells=[],openings=[],scan=makeCanvas(360,360),probe=scan.getContext("2d",{willReadFrequently:true})
 try{
  playing=false
  pose=Object.fromEntries(Object.entries(S.parameters).map(([k,t])=>[k,t[1]]))
  for(let [k,v] of Object.entries(overrides)){ensure(Object.hasOwn(S.parameters,k)&&Number.isFinite(v),'检查图参数错误');pose[k]=clamp(v,S.parameters[k][0],S.parameters[k][2])}
  const neutral=new Map()
  evaluate(0)
  for(let m of model.meshes)neutral.set(m.id,m.xy.slice())
  c.width=c.height=1440
  for(let v of [2,1,0])for(let u of [0,1,2]){
   let x=u*480,y=(2-v)*480
   pose.ParamAngleX=S.parameters.ParamAngleX?.[u]||0;pose.ParamAngleY=S.parameters.ParamAngleY?.[v]||0
   evaluate(0);view.draw(scale,ox,oy,new Set(),null)
   probe.clearRect(0,0,360,360)
   probe.drawImage(canvas,(canvas.width-side)/2,(canvas.height-side)/2,side,side,0,0,360,360)
   openings.push(holes(probe.getImageData(0,0,360,360)))
   ctx.fillStyle=bg;ctx.fillRect(x,y,480,480)
   ctx.drawImage(canvas,(canvas.width-side)/2,(canvas.height-side)/2,side,side,x+2,y+2,476,476)
   ctx.fillStyle='#142640da';ctx.fillRect(x+9,y+443,155,28);ctx.fillStyle='white';ctx.font='16px Consolas'
   ctx.fillText('X '+pose.ParamAngleX+'  Y '+pose.ParamAngleY,x+16,y+463)
   ctx.lineWidth=2;ctx.strokeStyle='#8794a8';ctx.strokeRect(x,y,480,480)
   let trouble=[]
   for(let m of model.meshes){
    ensure(m.xy.every(Number.isFinite),'网格坐标异常 '+m.id)
    let t=m.indices,initial=neutral.get(m.id)
    if(m.opacity<.01)continue
    for(let i=0;i<t.length;i+=3){
     let a=t[i]*2,b=t[i+1]*2,d=t[i+2]*2
     let sign=p=>(p[b]-p[a])*(p[d+1]-p[a+1])-(p[b+1]-p[a+1])*(p[d]-p[a])
     if(Math.abs(sign(initial))>.1&&sign(initial)*sign(m.xy)<=0){trouble.push(m.id);break}
    }
   }
   if(trouble.length)warnings.push({x:pose.ParamAngleX,y:pose.ParamAngleY,flipped:trouble})
   cells.push([pose.ParamAngleX,pose.ParamAngleY]);count++
  }
  ensure(!gl.getError(),'九宫格渲染失败')
 }finally{pose=old.pose;playing=old.playing;paint()}
 const candidates=[]
 for(let i=0;i<9;i++)if(i!==4){
  const extra=openings[i].filter(q=>!openings[4].some(p=>Math.hypot(q.x-p.x,q.y-p.y)<38&&p.area*2.5>=q.area))
  if(extra.length)candidates.push({pose:cells[i],points:extra})
 }
 return {cells,warnings,count,candidates}
}
function showSheet(){
 if(!model)return
 try{
  let c=$('sheetImage'),r=drawSheet(c,vp.className==='green'?'#1ad67c':vp.className==='light'?'#dbe4f2':'#303d57',null,Object.fromEntries(Object.entries(pose).filter(([k])=>Object.hasOwn(S.parameters,k)&&k!=='ParamAngleX'&&k!=='ParamAngleY')))
  $('audit').textContent=r.warnings.length?r.warnings.length+' 个姿态有三角形翻转或压平，检查 '+[...new Set(r.warnings.flatMap(a=>a.flipped))].map(k=>display(byId(k))).join('、'):'9 个姿态未检出三角形翻转。请目视检查耳根、发梢、眼角与颈部。'
  if(r.candidates.length)$('audit').textContent+='　疑似新增透光区域（含正常发隙） '+r.candidates.map(t=>'('+t.pose.join(', ')+')').join(' ')
  $('sheet').showModal()
 }catch(e){err(e)}
}