'use strict'
// All channels are ordinary additive Shiro keyforms. No runtime layer names required.
Object.assign(paramLabels,{ReachX:'横向探头',ReachZ:'前后探头',ChinLift:'抬颏',ArmBackL:'左臂后摆',ArmBackR:'右臂后摆',UpperArmL:'左大臂',UpperArmR:'右大臂',ArmL:'左小臂',ArmR:'右小臂',WristL:'左手腕',WristR:'右手腕',Drape:'衣摆惯性',HoodCord:'抽绳摆动',FringeLift:'刘海扬起',FringeSwing:'前发惯性',FringeTip:'发梢回弹'})
function buildBodyRig(shoulder=.24,waist=.515,wrist=.535,seamCuts=null){
 ensure(model&&shoulder>.08&&waist>shoulder+.12&&wrist>shoulder+.12&&waist<.95&&wrist<.96,'请检查肩、腰和手腕的高度')
 const [w,h]=S.size,mid=w*.5,sh=h*shoulder,hips=h*waist,cuff=h*wrist,span=hips-sh
 const rest=createShiro(S,B.buffer),layers=new Map(S.layers.map(l=>[l.id,l]))
 const cutSleeves=layers.has('UpperSleeveL')&&layers.has('LowerSleeveR')
 const smooth=(a,b,x)=>{let f=clamp((x-a)/(b-a),0,1);return f*f*(3-2*f)}
 const used=new Set()
 function track(l,key,offset){
  const k='Param'+key,oneWay=key==='ChinLift'||key.startsWith('ArmBack')
  if(!used.has(k)){
   ensure(!Object.hasOwn(S.parameters,k),'已有联动参数 '+k+'，请直接调节姿态预览')
   S.parameters[k]=oneWay?[0,0,1]:[-1,0,1]
   used.add(k)
  }
  const node=rest.nodes.get(l.id),pos=node.xy,keys=oneWay?[0,1]:[-1,0,1]
  let delta=new Float32Array(pos.length*keys.length),changed=false
  for(let i=0;i<pos.length;i+=2){
   const [dx,dy]=offset(pos[i],pos[i+1],i)
   if(Math.abs(dx)+Math.abs(dy)<.001)continue
   changed=true
   const u=node.local[i],v=node.local[i+1]
   for(let j=0;j<keys.length;j++){
    const sign=keys[j];if(!sign)continue
    const [x,y]=l.parent?invertPoint(node,u,v,pos[i]+sign*dx,pos[i+1]+sign*dy):[u+sign*dx,v+sign*dy]
    delta[j*pos.length+i]=x-u;delta[j*pos.length+i+1]=y-v
   }
  }
  if(changed)l.mix.push([k,keys,append(delta),[]])
 }
 // Shift the pelvis slightly and progressively load the shoulder. Feet stay planted.
 const reach=(x,y)=>{
  const f=clamp((hips-y)/span,0,1.24),foot=1-smooth(hips,h*.94,y)
  // Match the local shoulder slope to the lateral displacement gradient.
  const bend=w*.033/span
  return [w*(.032*foot+.033*f),bend*(x-mid)*smooth(hips,sh+.18*span,y)]
 }
 // The upper torso foreshortens at the waist. Keep the head at its original
 // scale and translate its pivot with the neckline.
 const near=(x,y)=>{
  const f=smooth(hips,sh,y)
  return [(x-mid)*.009*f,span*.024*f]
 }
 // The jaw moves up farther than the eyes, shortening the lower face in projection.
 const lift=(x,y)=>[0,-sh*(.004+.018*smooth(.18,.58,y/sh)+.027*smooth(.63,.84,y/sh))]
 const collar=(x,y)=>[0,-sh*.021*smooth(sh+span*.45,sh,y)]
 function fringe(l){
  if(!/front hair|刘海|前发/i.test(l.name)||/crown|tuft|lynx|呆毛|猫耳|发顶/i.test(l.name))return
  const a=rest.nodes.get(l.id).xy,ys=a.filter((_,i)=>i%2),xs=a.filter((_,i)=>!(i%2))
  const low=Math.min(...ys),end=Math.max(...ys),cx=(Math.min(...xs)+Math.max(...xs))*.5
  if(end>sh*.79||end-low<sh*.12||Math.abs(cx-mid)>.19*w)return
  const sign=cx>=mid?1:-1
  const thin=/ribbon|tine|needle|blade|尖|细/i.test(l.name),depth=/lining|under|arc/i.test(l.name)
  const gain=thin?1:depth?.36:.72
  const f=y=>smooth(.18,1,(y-low)/(end-low))*gain
  track(l,'FringeLift',(x,y)=>[sign*sh*.004*f(y),-sh*.013*f(y)])
  track(l,'FringeSwing',(x,y)=>[sh*.013*f(y),sign*sh*.002*f(y)])
  track(l,'FringeTip',(x,y)=>[sh*(thin?.012:.006)*f(y)*smooth(.54,1,(y-low)/(end-low)),sign*sh*.002*f(y)])
  // The original two joint bindings point left for positive X. Drive these
  // from acceleration of the translated head, retaining angle and breathing inputs.
  const chain=layers.get(l.parent)
  if(!chain?.id.startsWith('DeformHairChain'))return
  const prefix='ParamHairFront'+chain.id.slice('DeformHairChain'.length)
  for(const g of S.springs){
   const side=g.outputs.some(([k])=>k===prefix+'1'),pitch=g.outputs.some(([k])=>k===prefix+'Y')
   if(!side&&!pitch)continue
   if(g.inputs.some(([k])=>k==='ParamReachX'||k==='ParamReachZ'))continue
   for(const t of g.inputs){
    if(side&&['ParamAngleX','ParamBodyAngleX'].includes(t[0]))t[2]*=-.54
    if(pitch&&['ParamAngleY','ParamBodyAngleY'].includes(t[0]))t[2]*=-.76
   }
   if(g.inputs.length<32)g.inputs.push(side?['ParamReachX','X',-.29]:['ParamReachZ','X',.18])
  }
 }
 for(const l of S.layers){
  const parent=layers.get(l.parent)
  if(!parent&&l.type!=='pivot'){
   track(l,'ReachX',reach);track(l,'ReachZ',near)
  }
  // A pivot inherits position and angle but not the scale of its parent.
  if(parent?.type==='pivot'&&rest.nodes.get(parent.id).xy[1]<sh*1.08){
   if(!parent.parent){
    const [px,py]=rest.nodes.get(parent.id).xy
    track(l,'ReachX',reach)
    track(l,'ReachZ',()=>near(px,py))
   }
   track(l,'ChinLift',lift)
  }
  if(l.type!=='mesh')continue
  let an=parent,hasPivot=false
  while(an){if(an.type==='pivot')hasPivot=true;an=layers.get(an.parent)}
  fringe(l)
  if(!hasPivot){
   // Cast shadow stays masked to the neck. Its edge follows the jaw more
   // than the collar, so the exposed strip of skin does not acquire a seam.
   if(/neck shade|颈部阴影/i.test(l.name))track(l,'ChinLift',(x,y)=>[0,-sh*.042])
   else if(/neck|脖|颈/i.test(l.name))track(l,'ChinLift',(x,y)=>[0,-sh*(.021+.024*smooth(sh*.93,sh*.78,y))])
   else track(l,'ChinLift',Math.max(...rest.nodes.get(l.id).xy.filter((_,i)=>i%2))<sh*.93?lift:collar)
  }
  const pos=rest.nodes.get(l.id).xy
  const ys=pos.filter((_,i)=>i%2)
  if(Math.max(...ys)<sh*1.08||Math.min(...ys)>cuff+span*.18)continue
  const hand=/手|袖口|hand|topwear sleeve/i.test(l.name)
  const garment=/上衣|衣服|卫衣|topwear$|hoodie/i.test(l.name)
  const skirt=/裙|bottomwear|skirt/i.test(l.name)
  if(skirt){
   track(l,'Drape',(x,y)=>[w*.012*smooth(hips,hips+.24*span,y),.015*(x-mid)*smooth(hips,hips+.24*span,y)])
   continue
  }
  if(/legwear|袜|腿|裤|鞋|leg|shoe/i.test(l.name))continue
  for(const [side,sign] of [['L',1],['R',-1]]){
   if(cutSleeves){
    if(l.id!=='UpperSleeve'+side&&l.id!=='LowerSleeve'+side&&l.id!=='ArtMeshTopwear'+side)continue
    const pivot=sh+.075*span,elbow=sh+.568*span
    const shoulderX=mid+sign*w*.158,elbowX=mid+sign*w*.233
    const cuffX=mid+sign*w*.227
    // Hold the inside fold under the jersey but leave the outer cloth free.
    // Use material coordinates, independent of the current pose and atlas size.
    const palm=l.id==='ArtMeshTopwear'+side
    const weight=i=>{
     if(!seamCuts||palm)return 1
     const u=211+4096*B[l.uv+i],v=453+4096*B[l.uv+i+1]
     let j=1
     while(j<seamCuts.length-1&&v>seamCuts[j][0])j++
     const a=seamCuts[j-1],b=seamCuts[j],k=side==='R'?1:2
     const line=a[k]+(b[k]-a[k])*(v-a[0])/(b[0]-a[0])
     const distance=line-(side==='R'?u:1088-u)
     const free=smooth(1123,1160,v)
     return free+(1-free)*smooth(4,84,distance)
    }
    track(l,'UpperArm'+side,(x,y,i)=>{
     const u=clamp((y-pivot)/(elbow-pivot),0,1)
     const f=weight(i)*u*smooth(pivot,pivot+.115*span,y)
     return [.024*w*f,-.068*(x-shoulderX)*f]
    })
    // Backward swing is a separate projection, not an exaggerated sideways
    // bend. The elbow travels less than the cuff; the fingers arc upward.
    track(l,'ArmBack'+side,(x,y)=>{
     const t=clamp((y-pivot)/(cuff-pivot),0,1.2)
     const f=t*smooth(0,.46,t)
     return [-sign*w*(.039*f+.047*f*f),-span*.044*f*f-sign*(x-elbowX)*.10*f]
    })
    if(l.id!=='UpperSleeve'+side){
     track(l,'Arm'+side,(x,y,i)=>{
      const f=weight(i)*smooth(elbow,cuff-.035*span,y)
      return [.017*w*f,-.062*(x-elbowX)*f]
     })
     track(l,'Wrist'+side,(x,y,i)=>{
      const f=weight(i)*smooth(cuff-.088*span,cuff+.01*span,y)
      return [.151*(y-cuff)*f,-.12*(x-cuffX)*f]
     })
    }
    continue
   }
   // The two sleeve segments share the elbow. Rotate the upper arm
   // around the acromion and inherit its displacement in the forearm.
   const upperY=sh+.085*span,elbow=sh+(cuff-sh)*.565
   const sleeve=(x,y)=>{
    const t=smooth(upperY,elbow,y)
    return smooth(hand?.08:.104+.060*t,hand?.19:.175+.047*t,sign*(x-mid)/w)
   }
   const weight=(x,y)=>sleeve(x,y)*smooth(elbow-.12*span,cuff-.02*span,y)
   track(l,'UpperArm'+side,(x,y)=>{
    const mask=sleeve(x,y)*smooth(upperY-.05*span,upperY+.1*span,y)
    const t=clamp((y-upperY)/(elbow-upperY),0,1)
    const angle=w*.023/(elbow-upperY)
    const radius=sign*w*(.164+.068*t)
    return [w*.023*t*mask,-angle*radius*t*.29*mask]
   })
   track(l,'Arm'+side,(x,y)=>{
    const f=weight(x,y)
    return [w*.016*f,-.05*(x-mid-sign*.232*w)*f]
   })
   track(l,'Wrist'+side,(x,y)=>{
    const f=weight(x,y)*smooth(cuff-.17*span,cuff+.01*span,y)
    return [.086*(y-cuff)*f,-.086*(x-mid-sign*.227*w)*f]
   })
  }
  if(garment){
   track(l,'HoodCord',(x,y)=>[w*.006*Math.exp(-(((Math.abs(x-mid)/w-.07)/.041)**2))*smooth(.07,.45,(y-sh)/span)*smooth(.64,.50,(y-sh)/span),0])
   track(l,'Drape',(x,y)=>[w*.006*smooth(sh+.46*span,hips,y)*smooth(.2,.12,Math.abs(x-mid)/w),0])
  }
 }
 ensure(S.layers.some(l=>l.mix.some(m=>m[0]==='ParamReachX')),'没有可绑定的身体部件')
}
$('bodyBind').onclick=()=>{
 if(!model)return toast('请打开正面全身角色')
 if(S.parameters.ParamReachX){paramGroup='main';params();return toast('已绑定，可在右侧姿态预览中调节探头、手臂和手腕')}
 $('rigDialog').showModal()
}
$('applyBody').onclick=()=>{
 const args=['shoulderY','hipY','wristY'].map(id=>$(id).valueAsNumber/100)
 $('rigDialog').close()
 if(edit(()=>buildBodyRig(...args))){resetPose();refresh();toast('已添加全身联动，可以撤销。请用动作预览检查袖口和肩颈。')}
}
