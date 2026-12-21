'use strict'
const roles=[['skip','不修改'],['head','跟随头部'],['torso','身体呼吸'],['body','身体随动（精细）'],['mouth','张嘴层'],['closed','闭嘴层'],['neck','颈部'],['shade','颈部阴影']]
for(let side of ['L','R'])for(let [k,n] of [['open','睁眼层'],['shut','闭眼层'],['iris','虹膜'],['brow','眉毛']])roles.push([k+side,(side==='L'?'左':'右')+n])
function suggest(l,detail=false){
 if(l.mix.length||l.parent||l.tracks.OPACITY||l.shape[0].length)return 'skip'
 const s=l.name.toLowerCase().replace(/[ _-]+/g,'')
 if(/neckshade|脖子阴影|颈部阴影/.test(s))return 'shade'
 if(/neck|脖子|颈部/.test(s))return 'neck'
 if(/闭嘴|嘴线|mouthclose|closedmouth/.test(s))return 'closed'
 if(/张嘴|嘴巴|mouthopen|openmouth/.test(s))return 'mouth'
 let side=/右|right|r$/.test(s)?'R':/左|left|l$/.test(s)?'L':''
 if(side){
  if(/闭眼|eyeclose|closedeye/.test(s))return 'shut'+side
  if(/虹膜|瞳|眼珠|iris|irides|pupil/.test(s))return 'iris'+side
  if(/眉|brow/.test(s))return 'brow'+side
  if(/眼|睫|eye/.test(s))return 'open'+side
 }
 if(!l.alpha)return 'skip'
 if(/发|耳|刘海|脸|鼻|头|腮|hair|nose|face|cheek|叶芽/.test(s)||/(^|[^a-z])ears?([^a-z]|$)|^(left|right|cat|fox|wolf|bunny)ears?[lr]?$/.test(l.name.toLowerCase()))return 'head'
 if(detail&&/袖|腿|裙|胳膊|手臂|sleeve|legwear|bottomwear|^arm[lr]?$/.test(s))return 'body'
 if(/身体|上衣|卫衣|body|^topwear$/.test(s))return 'torso'
 return 'skip'
}
function quickBind(plans,depth=false,detail=false){
 let selected=plans.filter(x=>x.role!=='skip')
 ensure(selected.length,'请至少选择一个部件')
 resetPose()
 let group=S.layers.find(g=>g.control),[w,h]=S.size
 let faces=selected.filter(({l})=>/face|脸/.test(l.name.toLowerCase()))
 function bounds(l){
  let p=model.meshes.find(m=>m.id===l.id).xy
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  for(let i=0;i<p.length;i+=2){x=Math.min(x,p[i]);y=Math.min(y,p[i+1]);X=Math.max(X,p[i]);Y=Math.max(Y,p[i+1])}
  return [x,y,X,Y]
 }
 playing=false;evaluate(.016)
 for(let {l,role} of selected){
  let [x,y,X,Y]=bounds(l),ww=X-x,hh=Y-y
  function bind(k,fn){
   ensure(!l.mix.some(m=>m[0]===k),'「'+l.name+'」已绑定 '+label(k)+'，请先解除或跳过')
   addBind(l,k)
   let [,keys,start]=l.mix.at(-1),pts=model.meshes.find(m=>m.id===l.id).xy
   keys.forEach((key,j)=>{
    for(let i=0;i<pts.length;i+=2)B.set(fn(key,pts[i],pts[i+1]),start+j*pts.length+i)
   })
  }
  // A blink follows a shared lid line. The iris keeps its shape behind the moving white.
  function visibility(k,reverse,low,high){
   if(!detail)return bindVisibility(l,k,reverse)
   l.tracks.OPACITY=[[[k,[0,low,high,1]]],append(reverse?[1,1,0,0]:[0,0,1,1])]
   l.alpha=1
  }
  if(role==='neck'||role==='shade'||role==='body')continue
  if(role==='torso'){
   bind('ParamBreath',(v,u,t)=>[v*(u-(X+x)/2)*.009,-v*(Y-t)*.012])
   continue
  }
  if(group&&group.type!=='pivot')throw Error('请选择头部转轴')
  if(!group){
   group=makeGroup(l,'头部组')
   if(faces.length){
    let [a,b,c,d]=bounds(faces[0].l),g=group.control
    assignGroup(l,null);g.x=(a+c)/2;g.y=d;g.dx=(c-a)*.095;g.dy=(d-b)*.08;pivotKeys(group);assignGroup(l,group.id)
   }
  }else assignGroup(l,group.id)
  let side=role.slice(-1),eye='ParamEye'+side+'Open'
  if(/lynx|猫耳|兽耳|catear/i.test(l.name)&&S.parameters.ParamHairFront2Y){
   bind('ParamHairFront2Y',(v,u,t)=>{
    let k=((Y-t)/Math.max(1,hh))**2
    return [v*ww*k*.095,-Math.abs(v)*hh*k*.023]
   })
  }
  if(role==='mouth'||role==='closed'){
   visibility('ParamMouthOpenY',role==='closed',.025,.22)
   bind('ParamMouthForm',(v,u,t)=>{
    const side=2*(u-(x+X)/2)/Math.max(1,ww)
    return [v*ww*side*.055,-v*ww*.18*(side*side-.25)]
   })
   if(role==='mouth')bind('ParamMouthOpenY',(v,u,t)=>[0,(1-v)*((y+Y)/2-t)*.88])
  }else if(role.startsWith('brow')){
   bind('ParamBrow'+side+'Y',v=>[0,-v*Math.min(h*.025,ww*.2)])
   bind('ParamBrow'+side+'Angle',(v,u)=>[0,(u-(X+x)/2)*v*.25*(side==='L'?1:-1)])
  }else if(role.startsWith('shut'))visibility(eye,true,.12,.26)
  else if(role.startsWith('iris')||role.startsWith('open')){
   const shut=selected.find(p=>p.role==='shut'+side)
   const mask=selected.find(p=>p.role==='open'+side&&/眼白|eye[ _-]*white/i.test(p.l.name))
   const iris=role.startsWith('iris')
   if(shut||iris)visibility(eye,false,.12,.26)
   let target=(y+Y)/2,squash=.92
   if(detail&&shut){
    const [,a,,b]=bounds(shut.l)
    target=(a+b)/2
    if(iris&&mask)squash=0
    else if(/睫|lash/i.test(l.name))squash=.75
    else squash=.985
   }
   bind(eye,(v,u,t)=>[0,(1-v)*(target-t)*squash])
   if(iris){
    bind('ParamEyeBallX',v=>[v*ww*.28,0]);bind('ParamEyeBallY',v=>[0,-v*hh*.17])
    if(mask)l.clip=[mask.l.id]
   }
  }
 }
 if(depth)dimensional(plans)
 scope='base';tab='part';mode='pick'
}
function mapRoles(){
 let p=$('roles');p.replaceChildren()
 $('detail').disabled=S.layers.some(l=>l.type!=='mesh'||l.mix.length||l.shape[0].length||l.freeUV)
 $('detail').checked=false
 $('detail').onchange=()=>{
  const enabled=$('detail').checked
  if(enabled){$('depth').checked=true;$('hair').checked=true}
  for(const {l,menu} of plans)if(menu.value===suggest(l,!enabled))menu.value=suggest(l,enabled)
 }
 $('depth').onchange=()=>{if(!$('depth').checked){$('detail').checked=false;$('detail').onchange()}}
 let plans=list().map(l=>{
  let r=el(p,'div','row');el(r,'span','fill crop',l.name).title=l.name
  return {l,menu:select(r,roles,suggest(l),()=>{})}
 })
 $('back').onclick=()=>$('mapping').close()
 $('apply').onclick=()=>{
  $('mapping').close()
  if(edit(()=>buildCharacter(plans.map(p=>({l:p.l,role:p.menu.value})),$('depth').checked,$('detail').checked,$('hair').checked))){
   toast('绑定已完成，点击动作预览检查结果');$('side').scrollTop=0
  }
 }
 $('mapping').showModal()
}