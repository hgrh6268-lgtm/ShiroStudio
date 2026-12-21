'use strict'
const menu=$('layerMenu'),pane=document.querySelector('.left')
function hideMenu(){menu.hidden=true}
function categoryOf(l){return l.category||(/^(UpperSleeve|LowerSleeve|ArtMeshTopwear)[LR]$/.test(l.id)?(l.id.endsWith('L')?'左臂':'右臂'):'')||(S.workshop?'绘制图层':/FrontHair/.test(l.id)?'前发与耳朵':/Eye|Irid|Face|Nose|Mouth/.test(l.id)?'面部':'其他部件')}
function groupNames(){return [...new Set([...(S.categories||[]),...list().map(categoryOf)])]}
function newCategory(l,old){
 const k=prompt(old?'重命名分类':'新建图层分类',old||'新分类')?.trim()
 if(!k||k===old)return
 if(k.length>50||groupNames().includes(k))return toast('请使用不重复的分类名，最多 50 字')
 edit(()=>{
  S.categories=groupNames().filter(n=>n!==old);S.categories.unshift(k)
  if(old)for(let a of list()){if(categoryOf(a)===old)a.category=k}
  if(l)l.category=k
  closed.delete(k)
 })
}
function newLabel(l){
 const name=prompt('图层名称',display(l))?.trim()
 if(name&&name.length<=80)edit(()=>l.name=name)
}
function flipLayer(l,axis){
 const data=B.subarray(l.base,l.base+2*l.count),bounds=extent(data)
 const sum=bounds[axis]+bounds[2+axis]
 for(let [off,count,key] of coordBlocks(l))for(let i=off+axis;i<off+2*l.count*count;i+=2)B[i]=(key==='base'?sum:0)-B[i]
 for(let g of owned(l)){
  const r=ensureRig(g)
  for(let p of r.path)p[axis]=1-p[axis]
  if(axis===1)g.flip=!g.flip
 }
}
function copyLayer(l){
 ensure(S.layers.length<1024,'图层数量超过限制')
 const q=structuredClone(l)
 q.name=display(l)+' 副本';q.id='Layer'+newID()
 let old=l.order,above=list().filter(a=>a.order>old).at(-1),gap=above?(above.order-old)*.5:10
 q.order+=gap
 // compactModel gives every layer its own storage, even when offsets coincide at first.
 S.layers.splice(S.layers.indexOf(l)+1,0,q)
 B=compactModel(S,B)
 for(let g of owned(l)){
  let clone=structuredClone(g);clone.owner=q.id
  for(let out of clone.outputs){
   let k=out[0],name='Swing'+newID()
   if(!q.mix.some(a=>a[0]===k))continue
   S.parameters[name]=S.parameters[k].slice();q.mix.find(a=>a[0]===k)[0]=name;out[0]=name
  }
  S.springs.push(clone)
 }
 if(q.tracks.DRAW_ORDER){let t=q.tracks.DRAW_ORDER;for(let i=0;i<frames(t);i++)B[t[1]+i]+=gap}
 selection=q.id;mode='pick';scope='base';tab='part'
}
function reorder(l,index){
 const seq=list(),orders=seq.map(a=>a.order)
 seq.splice(seq.indexOf(l),1);seq.splice(clamp(index,0,seq.length),0,l)
 seq.forEach((a,i)=>{
  let delta=orders[i]-a.order;a.order+=delta
  const t=a.tracks.DRAW_ORDER
  if(t)for(let j=t[1];j<t[1]+frames(t);j++)B[j]+=delta
 })
}
function pop(e,l=null,group=''){
 e.preventDefault();e.stopPropagation()
 if(drag||!$('loading').hidden)return
 if(l)choose(l.id)
 menu.replaceChildren();menu.hidden=false
 function act(name,run,cls=''){return btn(menu,name,()=>{hideMenu();run()},cls)}
 const div=()=>el(menu,'div','divider')
 if(l){
  el(menu,'div','menuTitle crop',display(l))
  act('重命名图层',()=>newLabel(l))
  act('复制图层',()=>edit(()=>copyLayer(l)))
  act('新建分类并移入',()=>newCategory(l))
  act('移到分类　›',()=>{
   menu.hidden=false;menu.replaceChildren()
   for(let k of groupNames())act(k,()=>edit(()=>{l.category=k;closed.delete(k)}))
   locate()
  })
  div()
  act('水平翻转',()=>edit(()=>flipLayer(l,0)));act('垂直翻转',()=>edit(()=>flipLayer(l,1)))
  let a=list(),i=a.indexOf(l)
  for(let [label,index] of [['上移一层',i-1],['下移一层',i+1],['置于顶层',0],['置于底层',a.length-1]]){
   act(label,()=>edit(()=>reorder(l,index))).disabled=index<0||index>=a.length||index===i
  }
  div()
  act('聚焦图层　F',focusLayer)
  act(solo?'退出独显':'仅显示此层',()=>$('solo').click())
  act(hidden.has(l.id)?'显示图层':'隐藏图层',()=>{hidden.has(l.id)?hidden.delete(l.id):hidden.add(l.id);refresh()})
  div()
  act('删除图层',()=>{if(confirm('删除「'+display(l)+'」？可撤销。'))edit(()=>{erase(l);scope='base';mode='pick';solo=false})},'danger')
 }else{
  act('导入 PSD 或 PNG',()=>pickArt(!S)).disabled=!!S&&!S.workshop
  if(S){
   act('新建分类',()=>newCategory(null))
   if(group){
    act('重命名分类',()=>newCategory(null,group))
    if((S.categories||[]).includes(group))act('解散分类，保留图层',()=>edit(()=>{
     S.categories=S.categories.filter(k=>k!==group);for(let a of list())if(a.category===group)delete a.category
    }))
   }
   act('显示全部图层',()=>$('all').click())
  }
 }
 function locate(){
  menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-8))+'px'
  menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-8))+'px'
 }
 locate()
}
function categoryButton(p,k,q){
 let h=btn(p,'',()=>{closed.has(k)?closed.delete(k):closed.add(k);layers()},'group')
 h.innerHTML=icon(closed.has(k)&&!q?'right':'down');el(h,'span','crop',k)
 h.oncontextmenu=e=>pop(e,null,k)
 h.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-shiro-layer')){e.preventDefault();h.classList.add('over')}}
 h.ondragleave=()=>h.classList.remove('over')
 h.ondrop=e=>{
  let id=e.dataTransfer.getData('application/x-shiro-layer')
  if(!id)return
  e.preventDefault();e.stopPropagation()
  const l=byId(id)
  if(l?.type==='mesh')edit(()=>{l.category=k;closed.delete(k)})
 }
}
function layerEvents(r,l){
 r.oncontextmenu=e=>pop(e,l);r.ondblclick=()=>newLabel(l)
 r.draggable=true;r.ondragstart=e=>{e.dataTransfer.setData('application/x-shiro-layer',l.id);e.dataTransfer.effectAllowed='move'}
 r.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-shiro-layer')){r.classList.add('over');e.preventDefault()}}
 r.ondragleave=()=>r.classList.remove('over')
 r.ondrop=e=>{
  let id=e.dataTransfer.getData('application/x-shiro-layer');if(!id)return
  e.preventDefault();e.stopPropagation();r.classList.remove('over')
  const other=byId(id)
  if(other&&other!==l&&other.type==='mesh')edit(()=>{other.category=categoryOf(l);reorder(other,list().indexOf(l))})
 }
}
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))hideMenu()},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu()})
window.addEventListener('blur',hideMenu)
pane.oncontextmenu=e=>pop(e)
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',e=>e.preventDefault())
pane.ondragover=e=>{
 if(!e.dataTransfer.types.includes('Files'))return
 e.preventDefault();e.dataTransfer.dropEffect='copy';pane.classList.add('dropping')
}
pane.ondragleave=e=>{if(!pane.contains(e.relatedTarget))pane.classList.remove('dropping')}
pane.ondrop=e=>{
 e.preventDefault();pane.classList.remove('dropping')
 if(!e.dataTransfer.files.length||drag||!$('loading').hidden||document.querySelector('dialog[open]'))return
 const files=[...e.dataTransfer.files]
 if(S&&!S.workshop)return toast('当前是运行包。请新建分层工程后再拖入素材。')
 if(!(files.length===1&&/\.psd$/i.test(files[0].name))&&!files.every(f=>/\.png$/i.test(f.name)))return toast('请拖入一份分层 PSD 或多张 PNG')
 $('query').value='';closed.clear()
 importArt(files,!S).catch(err)
}
