'use strict'
// Numeric tracks share the interpolation order used by the runtime.
function channelKey(track,values){
 let n=0
 for(let [k,keys] of track[0]){
  let pos=keys.findIndex(x=>Math.abs(x-values[k])<.0001)
  ensure(pos>=0,'先给所有轴选定关键值')
  n=n*keys.length+pos
 }
 return track[1]+n
}
function setChannel(l,kind,at,value){
 ensure(['DRAW_ORDER','OPACITY'].includes(kind)&&Number.isFinite(value),'只支持绘制顺序或不透明度')
 let existing=l.tracks[kind]
 if(!existing){
  const fallback=kind==='OPACITY'?l.alpha:l.order
  existing=[xyAxes(),append(new Float32Array(9).fill(fallback))]
  l.tracks[kind]=existing
 }
 let index=channelKey(existing,at)
 B[index]=kind==='OPACITY'?clamp(value,0,1):clamp(value,-10000,10000)
}
function channelsPanel(p,l){
 let section=more(p,'角度遮挡与阴影')
 info(section,'改变绘制顺序可让发束随转头跨过眼睛。选择颈部阴影层后，可逐个角度调深浅。')
 for(let kind of ['DRAW_ORDER','OPACITY']){
  let alpha=kind==='OPACITY',track=l.tracks[kind],name=alpha?'不透明度':'绘制顺序'
  if(!track){
   if(S.parameters.ParamAngleX&&S.parameters.ParamAngleY)btn(line(section),'添加九宫格 · '+name,()=>edit(()=>{
    const at=Object.fromEntries(xyAxes().map(([k,v])=>[k,v[1]]))
    setChannel(l,kind,at,alpha?l.alpha:l.order);resetPose();scope='base'
   }))
   continue
  }
  sub(section,name+' · 关键值')
  for(let [id,keys] of track[0]){
   const s=select(row(section,label(id)),[['','选关键值'],...keys.map(k=>[k,+k.toFixed(4)])],keys.find(x=>Math.abs(x-pose[id])<.0001)??'',v=>{
    if(v==='')return
    playing=false;pose[id]=+v;refresh()
   })
   s.options[0].disabled=true
  }
  let index
  try{index=channelKey(track,pose)}catch{info(section,'当前是插值姿态，选定上方关键值即可修改。');continue}
  if(alpha)slider(section,'深浅 %',Math.round(B[index]*100),0,100,1,(v,d)=>{if(d)edit(()=>setChannel(l,kind,pose,v/100))})
  else{
   let r=row(section,'顺序值'),input=el(r,'input');input.type='number';input.value=B[index]
   btn(r,'应用',()=>edit(()=>setChannel(l,kind,pose,+input.value)),'pill')
  }
 }
}
// Analyze enclosed transparent regions in each raster. A closed opening may be intentional.
function holes(image){
 const n=image.width,h=image.height,a=image.data,seen=new Uint8Array(n*h),queue=new Int32Array(n*h)
 let result=[]
 for(let i=0;i<seen.length;i++){
  if(seen[i]||a[4*i+3]>15)continue
  let start=0,end=1,edge=false,sx=0,sy=0;queue[0]=i;seen[i]=1
  const add=j=>{if(!seen[j]&&a[4*j+3]<=15){seen[j]=1;queue[end++]=j}}
  while(start<end){
   let j=queue[start++],x=j%n,y=(j/n)|0
   sx+=x;sy+=y
   if(!x||!y||x===n-1||y===h-1)edge=true
   if(x)add(j-1)
   if(x<n-1)add(j+1)
   if(y)add(j-n)
   if(y<h-1)add(j+n)
  }
  if(!edge&&end>=7)result.push({x:Math.round(sx/end),y:Math.round(sy/end),area:end})
 }
 return result.sort((a,b)=>b.area-a.area).slice(0,12)
}