'use strict'
// Mutable project state. Textures are immutable between atlas rebuilds.
let S,B,A,rawPNG,selection='',model,view,pose={},title='',mode='pick',tab='part',scope='base',playing=false
const paramLabels={AngleX:'转脸 X',AngleY:'抬头 Y',AngleZ:'侧倾 Z',EyeLOpen:'左眼开合',EyeROpen:'右眼开合',MouthOpenY:'张嘴',MouthForm:'嘴角',EyeBallX:'视线 X',EyeBallY:'视线 Y',BrowLY:'左眉高度',BrowRY:'右眉高度',BrowLAngle:'左眉角度',BrowRAngle:'右眉角度',BodyAngleX:'身体 X',BodyAngleY:'身体 Y',BodyAngleZ:'身体 Z',Breath:'呼吸',HairFront2Y:'耳朵摆动',EyeLSmile:'左笑眼',EyeRSmile:'右笑眼',A:'口型 A',I:'口型 I',U:'口型 U',E:'口型 E',O:'口型 O'}
const initialChannels=Object.keys(paramLabels)
const label=id=>paramLabels[id.replace(/^Param/,'')]||id.replace(/^Param/,'')
const list=()=>S.layers.filter(l=>l.type==='mesh').sort((a,b)=>b.order-a.order)
const current=()=>S.layers.find(l=>l.id===selection)
const selectedNode=()=>model?.meshes.find(l=>l.id===selection)
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const newID=()=>crypto.randomUUID().replaceAll('-','').slice(0,12)
function blank(w,h){
 ensure([w,h].every(x=>Number.isInteger(x)&&x>=16&&x<=8192),'画布宽高应为 16 ~ 8192 整数')
 let parameters={}
 for(const k of initialChannels)parameters['Param'+k]=k==='AngleX'||k==='AngleZ'?[-30,0,30]:k==='AngleY'?[-20,0,20]:k.startsWith('Body')?[-10,0,10]:k.endsWith('Open')?[0,1,1]:['MouthOpenY','Breath','EyeLSmile','EyeRSmile','A','I','U','E','O'].includes(k)?[0,0,1]:[-1,0,1]
 return {spec:{format:'shiro',version:1,size:[w,h],layers:[],parameters,expressions:[],springs:[],workshop:1},buf:new Float32Array(1),atlas:makeCanvas(2,2)}
}
function append(a){
 let n=B.length
 ensure(n+a.length<=8388608,'网格数据超过 32 MiB')
 let next=new Float32Array(n+a.length);next.set(B);next.set(a,n);B=next;return n
}
function rebuild(){
 const next=list().length?createShiro(S,B.buffer):null
 const gpu=next?renderer(next,A):null
 view?.dispose();model=next;view=gpu
 if(!model)gl.clear(gl.COLOR_BUFFER_BIT)
}
function invertPoint(node,x,y,tx,ty){
 // Solve the parent's nonlinear warp for the target world position.
 for(let k=0;k<9;k++){
  const d=.0002,p=[x,y,x+d,y,x,y+d];node.toWorld(p)
  let ex=tx-p[0],ey=ty-p[1]
  if(Math.hypot(ex,ey)<.001)return [x,y]
  let a=(p[2]-p[0])/d,b=(p[4]-p[0])/d,c=(p[3]-p[1])/d,f=(p[5]-p[1])/d,det=a*f-b*c
  ensure(Math.abs(det)>1e-9,'该姿态网格被压平，请换一个角度')
  x+=(ex*f-ey*b)/det;y+=(ey*a-ex*c)/det
 }
 throw Error('已超出当前父级网格可编辑范围')
}
function frames(t){return t[0].reduce((n,a)=>n*a[1].length,1)}
function offsetFor(layer,which){
 if(which==='base')return layer.base
 let [type,index]=which.split(':'),step=layer.count*2
 if(type==='mix'){
  const [id,keys,start]=layer.mix[+index]
  let at=keys.findIndex(v=>Math.abs(v-pose[id])<.00001)
  ensure(at>=0,'请先选择绑定的关键值');return start+step*at
 }
 let i=0
 for(const [id,keys] of layer.shape[0]){
  let at=keys.findIndex(v=>Math.abs(v-pose[id])<.00001)
  ensure(at>=0,'请先选定每一轴的关键值')
  i=i*keys.length+at
 }
 return layer.shape[1]+step*i
}
function addBind(l,id){
 ensure(l.mix.length<128,'已达绑定上限')
 const keys=[...new Set(S.parameters[id])]
 ensure(keys.length>1&&!l.mix.some(m=>m[0]===id)&&!l.shape[0].some(a=>a[0]===id),'参数已绑定或没有范围')
 l.mix.push([id,keys,append(new Float32Array(keys.length*l.count*2)),[]])
}
function bindVisibility(l,id,reverse){
 const [lo,,hi]=S.parameters[id];ensure(lo<hi,'无法绑定固定参数')
 l.tracks.OPACITY=[[[id,[lo,hi]]],append(reverse?[1,0]:[0,1])]
 l.alpha=1
}
function addSpring(l,flip=false){
 const id='Swing'+newID()
 S.parameters[id]=[-1,0,1];addBind(l,id)
 const p=l.mix.at(-1)[2],points=selectedNode().xy
 let min=Infinity,max=-Infinity
 for(let i=1;i<points.length;i+=2){min=Math.min(min,points[i]);max=Math.max(max,points[i])}
 for(let i=0;i<points.length;i+=2){
  const t=(points[i+1]-min)/(max-min||1),x=selectedNode().local[i],y=selectedNode().local[i+1]
  for(let dir of [-1,1]){
   const shift=dir*(max-min)*.22*(flip?1-t:t)**2
   const [u,v]=invertPoint(selectedNode(),x,y,points[i]+shift,points[i+1])
   B[p+(dir+1)*points.length+i]=u-x;B[p+(dir+1)*points.length+i+1]=v-y
  }
 }
 const inputs=[['ParamAngleX','X',.75],['ParamAngleZ','Angle',.7],['ParamBodyAngleX','X',.4]].filter(([k])=>Object.hasOwn(S.parameters,k))
 ensure(inputs.length,'需要转头参数')
 S.springs.push({inputs,outputs:[[id,1,1.75]],joints:[[.72,.82,2,3]],travel:8,tilt:28,owner:l.id})
}
function pivotKeys(g){
 let {x,y,dx,dy,turn}=g.control
 let start=g.shape[1]
 for(let a of [-1,0,1])for(let b of [-1,0,1])for(let c of [-1,0,1]){
  B.set([(x+dx*a)/(g.units?.[0]||1),(y-dy*b)/(g.units?.[1]||1),c*turn,1],start);start+=4
 }
}
function makeGroup(l,name){
 let [w,h]=S.size,id='Group'+newID(),g={id,name,type:'pivot',rest:0,parent:null,shape:[['ParamAngleX','ParamAngleY','ParamAngleZ'].map(k=>[k,S.parameters[k]]),append(new Float32Array(108))],mix:[],control:{x:w*.5,y:h*.34,dx:w*.055,dy:h*.035,turn:19}}
 pivotKeys(g);S.layers.unshift(g);assignGroup(l,id);return g
}
function assignGroup(l,id){
 let a=S.layers.find(g=>g.id===l.parent)?.control,b=S.layers.find(g=>g.id===id)?.control
 ensure(!l.parent||a,'原有复杂变形器不能重新分组')
 for(let i=l.base;i<l.base+l.count*2;i+=2){B[i]+=(a?.x||0)-(b?.x||0);B[i+1]+=(a?.y||0)-(b?.y||0)}
 l.parent=id||null
}
function fitGrid(l,cols,rows,rect){
 const [x,y,w,h]=rect,points=[],tris=[]
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  points.push(x+i*w/cols,y+j*h/rows)
  if(i<cols&&j<rows){let q=j*(cols+1)+i;tris.push(q,q+1,q+cols+1,q+1,q+cols+2,q+cols+1)}
 }
 delete l.freeUV;delete l.subdivision;l.count=points.length/2;l.triangles=tris;l.base=append(points);l.uv=append(new Float32Array(points.length))
 l.shape=[[],append(new Float32Array(points.length))];l.mix=[];l.grid=[cols,rows]
}
function setUV(l,atlas){
 let [x,y,w,h]=l.region,[nx,ny]=l.grid,k=l.uv
 if(l.freeUV){for(let i=0;i<l.freeUV.length;i+=2){B[k++]=(x+w*l.freeUV[i])/atlas.width;B[k++]=(y+h*l.freeUV[i+1])/atlas.height}return}
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  B[k++]=(x+i*w/nx)/atlas.width; B[k++]=(y+j*h/ny)/atlas.height
 }
}
function repack(items){
 if(!items.length){A=makeCanvas(2,2);rawPNG=null;return}
 let entries=items.sort((a,b)=>b.rect[3]-a.rect[3])
 let width=256,margin=5,H
 for(;width<=8192;width*=2){
  let x=margin,y=margin,row=0
  for(let t of entries){
   let [,,w,h]=t.rect
   if(x+w+margin>width){x=margin;y+=row+2*margin;row=0}
   if(w+2*margin>width){y=100000;break}
   t.l.region=[x,y,w,h];x+=w+2*margin;row=Math.max(row,h)
  }
  H=y+row+margin
  if(H<=width*2&&H<=8192)break
 }
 ensure(width<=8192,'单张图集放不下，请降低素材分辨率或分批精简图层')
 let atlas=makeCanvas(width,2**Math.ceil(Math.log2(H))),ctx=atlas.getContext('2d')
 for(let {l,img,rect} of entries){
  ctx.drawImage(img,...rect,...l.region);setUV(l,atlas)
 }
 A=atlas;rawPNG=null
}
function existing(){
 return list().map(l=>{ensure(l.region&&l.grid,'该旧包没有独立裁切信息，请用 PSD 新建以增删图层');return {l,img:A,rect:l.region}})
}
function addArt(art){
 let items=existing(),order=Math.max(0,...list().map(l=>l.order))
 ensure(S.layers.length+art.parts.length<=1024,'图层过多')
 for(let p of art.parts){
  let l={type:'mesh',name:p.name,id:'Layer'+newID(),parent:null,alpha:p.alpha,clip:[],order:order+=10,tracks:{}}
  let [,,w,h]=p.rect,scale=Math.min(1,S.size[0]/art.width,S.size[1]/art.height)
  let x=(S.size[0]-art.width*scale)/2+p.x*scale,y=(S.size[1]-art.height*scale)/2+p.y*scale
  fitGrid(l,clamp(Math.ceil(w/65),3,14),clamp(Math.ceil(h/65),3,18),[x,y,w*scale,h*scale])
  S.layers.push(l);items.push({l,img:p.img,rect:p.rect});selection=l.id
 }
 repack(items)
}
function erase(l){
 S.layers=S.layers.filter(a=>a!==l)
 for(let a of list())a.clip=a.clip.filter(id=>id!==l.id)
 S.springs=S.springs.filter(g=>g.owner!==l.id)
 if(S.workshop)repack(existing())
 selection=list()[0]?.id||''
}
function cropped(img,name,x,y,alpha){
 const {width:w,height:h}=img
 if(!w||!h)return
 let data=img.getContext('2d').getImageData(0,0,w,h).data
 let x0=w,y0=h,x1=0,y1=0
 for(let i=3;i<data.length;i+=4)if(data[i]){
  let j=i>>2,xx=j%w,yy=Math.floor(j/w)
  x0=Math.min(x0,xx);x1=Math.max(x1,xx);y0=Math.min(y0,yy);y1=Math.max(y1,yy)
 }
 if(x0>x1)return
 return {img,name,x:x+x0,y:y+y0,alpha,rect:[x0,y0,x1-x0+1,y1-y0+1]}
}
async function decodeArt(files){
 const parts=[];let width=0,height=0,warnings=0
 ensure(files.length>0&&files.length<=256,'一次最多 256 张图层')
 ensure(files.reduce((n,f)=>n+f.size,0)<300*1048576,'素材文件过大')
 if(files.length===1&&/\.psd$/i.test(files[0].name)){
  let buf=await files[0].arrayBuffer(),dv=new DataView(buf)
  ensure(dv.getUint32(14)<=8192&&dv.getUint32(18)<=8192&&dv.getUint16(22)===8&&dv.getUint16(24)===3,'请使用 8 位 RGB 分层 PSD，单边不超过 8192')
  let psd=agPsd.readPsd(buf,{skipCompositeImageData:true,skipThumbnail:true,skipLinkedFilesData:true})
  width=psd.width;height=psd.height
  function walk(children,alpha=1){
   for(let l of children||[]){
    let opacity=l.hidden?0:(l.opacity??1)*alpha
    if(l.mask||l.effects||l.clipping||l.blendMode&&!['normal','pass through'].includes(l.blendMode))warnings++
    if(l.children)walk(l.children,opacity)
    else if(l.canvas)parts.push(cropped(l.canvas,l.name||'图层',l.left||0,l.top||0,opacity))
    else warnings++
   }
  }
  walk(psd.children)
 }else{
  let pixels=0
  for(let f of [...files].sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))){
   ensure(/\.png$/i.test(f.name),'请选择一个 PSD 或若干 PNG')
   let img=await createImageBitmap(f),w=img.width,h=img.height
   ensure(Math.max(w,h)<=8192&&(pixels+=w*h)<180000000,'像素数量过大，请缩小图片或分批导入')
   let c=makeCanvas(w,h);c.getContext('2d').drawImage(img,0,0);img.close()
   width=Math.max(width,w);height=Math.max(height,h)
   let part=cropped(c,f.name.slice(0,-4),0,0,1)
   if(part){let crop=makeCanvas(part.rect[2],part.rect[3]);crop.getContext('2d').drawImage(c,-part.x,-part.y);c.width=1;parts.push({...part,img:crop,rect:[0,0,crop.width,crop.height],w,h})}
  }
  for(let p of parts){p.x+=(width-p.w)/2;p.y+=(height-p.h)/2}
 }
 ensure(parts.some(Boolean),'没有可导入的像素层，请先将素材栅格化')
 return {parts:parts.filter(Boolean),width,height,warnings}
}