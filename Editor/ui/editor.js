'use strict'
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)], send=(type,other={})=>chrome.webview.postMessage({type,...other})
const icons={plus:'M5 12H19M12 5V19',minus:'M5 12H19',cat:'M4 4L10 8H14L20 4V15C20 23 4 23 4 15Z M9 13V15 M15 13V15',folder:'M3 19V5H10L12 8H21V11H7L3 19H20L22 11',undo:'M9 5L3 11L9 17M3 11H14Q21 11 21 19',redo:'M15 5L21 11L15 17M21 11H10Q3 11 3 19',help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9C9 5 16 5 15 10Q14 12 12 13V14M12 17V17.2',save:'M12 3V15M7 10L12 15L17 10M4 15V20H20V15',eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',hide:'M3 3L21 21M3 9L1 12Q8 22 16 18M8 6Q16 3 23 12L20 15',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',isolate:'M12 3L22 9L12 15L2 9ZM2 14L12 20L22 14',pointer:'M5 3L20 12L13 13L10 20Z',move:'M3 12H21M12 3V21M9 6L12 3L15 6M9 18L12 21L15 18M6 9L3 12L6 15M18 9L21 12L18 15',mesh:'M4 6L14 3L21 10L17 20L5 18ZM4 6L17 20L14 3L5 18L21 10Z',hand:'M8 12V5Q10 3 11 5V11V3Q13 1 14 3V11V5Q16 3 17 5V12V8Q20 6 20 9V15Q18 23 12 21Q8 21 3 12Q3 9 8 14Z',play:'M6 4V20L20 12Z',pause:'M8 5V19M16 5V19',focus:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15M10 10H14V14H10Z',reset:'M4 11A8 8 0 1 1 6 18M4 5V11H10',down:'M6 9L12 15L18 9',right:'M9 6L15 12L9 18'}
function icon(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'}
all('[data-i]').forEach(x=>x.insertAdjacentHTML('afterbegin',icon(x.dataset.i)))
function el(p,tag,cls='',text=''){let x=document.createElement(tag);x.className=cls;x.textContent=text;p.append(x);return x}
function btn(p,text,fn,cls=''){let b=el(p,'button',cls,text);b.onclick=fn;return b}
function row(p,name){let r=el(p,'div','row');el(r,'label','',name).title=name;return r}
function select(p,options,value,fn){
 const x=el(p,'select');for(const [k,n] of options)x.add(new Option(n,k));x.value=value
 x.onchange=()=>fn(x.value);return x
}
function slider(p,name,value,low,high,step,fn){
 let r=row(p,name),a=el(r,'input'),b=el(r,'input')
 a.type='range';b.type='number'
 for(let x of [a,b]){x.min=low;x.max=high;x.step=step}
 function set(v){a.value=v;b.value=Number(Number(v).toFixed(4));a.style.setProperty('--pct',(v-low)*100/(high-low||1)+'%')}
 set(value);a.oninput=()=>{set(+a.value);fn(+a.value,false)};a.onchange=()=>fn(+a.value,true)
 b.onchange=()=>{let v=clamp(+b.value,low,high);set(v);fn(v,true)}
 return set
}
function textField(p,value,fn){let x=el(p,'input','name');x.value=value;x.maxLength=80;x.onchange=()=>x.value.trim()?fn(x.value.trim()):x.value=value;return x}
const info=(p,s)=>el(p,'div','tip',s),line=p=>el(p,'div','line'),sub=(p,s)=>el(p,'div','sub',s)
function more(p,t){let d=el(p,'details');el(d,'summary','',t);return d}
let noticeID
function toast(t){$('notice').textContent=t;$('notice').hidden=false;clearTimeout(noticeID);noticeID=setTimeout(()=>$('notice').hidden=true,3900)}
function busy(t=''){ $('loading').hidden=!t;$('loading').textContent=t;document.body.classList.toggle('busy',!!t) }
function err(e){busy();toast(e.message||String(e));console.error(e)}
const aliases=['呆毛','飘带发束','银色细发','白色刘海','右侧细刘海','红色挑染','中央刘海','左侧刘海','灰色刘海','右内发束','左内发束','头顶主发','内层刘海','右侧发梢','右脸侧发','左脸侧发','左侧发梢','右卷发','左卷发','红发尾','右侧短发','左侧短发','右外翘发','左外翘发','右侧发丝','左侧发丝','猫耳']
function display(l){
 let f=l.name||l.id,k=l.id.match(/^ArtMeshFrontHair(\d*)$/)
 if(!k&&f.startsWith('front hair ')){const i=['tuft','ribbon','silver tine','ivory veil','ivory needle','crimson arc','mercury','ash blade','smoke veil','pearl lining','slate lining','crown','under fringe','snow tip','frame pearl','frame ash','slate tip','pearl coil','graphite coil','garnet','ivory bob','graphite bob','pearl flick','ash flick','frost wisp','graphite wisp','lynx'].indexOf(f.slice(11));if(i>=0)return aliases[i]}
 if(k&&f.startsWith('front hair '))return aliases[(+k[1]||1)-1]||f
 const labels={'mouth close':'闭嘴','mouth open':'张嘴','eye close':'闭眼','eyelash':'上睫毛','eyelash lower':'下睫毛',irides:'虹膜',eyewhite:'眼白',eyebrow:'眉毛',nose:'鼻子',face:'脸部','neck shade':'颈部阴影',neck:'脖子',topwear:'卫衣','back hair nape':'后发','topwear sleeve':'手掌','upper sleeve':'大臂 · 上袖','lower sleeve':'小臂 · 下袖',bottomwear:'裙子',legwear:'腿部'}
 let loc=/-l$/.test(f)?'左':/-r$/.test(f)?'右':''
 return labels[f.replace(/-[lr]$/,'')]?loc+labels[f.replace(/-[lr]$/,'')]:f
}
let stack=[],redo=[],serial=0,saved=0,id=0,hidden=new Set(),solo=false,fx=-1,spring=0,paramGroup='main',brush=0
let zoom=1,ox=0,oy=0,drag=null,space=false,tex=null,closed=new Set(),clock=0,last=0
let vp=$('viewport'),overlay=$('overlay'),ctx=overlay.getContext('2d')
vp.append($('welcome'))
function snapshot(){return {spec:structuredClone(S),buf:B.slice(),atlas:A,raw:rawPNG,selection,id}}
function mark(){
 $('undo').disabled=!stack.length;$('redo').disabled=!redo.length
 $('mod').textContent=id===saved?'':'●';send('dirty',{value:id!==saved});logChange()
}
function commit(snap){
 stack.push(snap);redo=[];id=++serial
 let bytes=0,used=new Set([A]);for(let i=stack.length-1;i>=0;i--){
  let s=stack[i];bytes+=s.buf.byteLength+200000
  if(!used.has(s.atlas)){bytes+=s.atlas.width*s.atlas.height*4;used.add(s.atlas)}
  if((bytes>112000000||i<stack.length-40)&&i<stack.length-1){stack.splice(0,i+1);break}
 }
 mark()
}
function restore(s){
 S=s.spec;B=s.buf;A=s.atlas;rawPNG=s.raw;selection=s.selection;id=s.id;tex=null;scope='base';fx=-1;playing=false
 rebuild();refresh();mark()
}
function history(back){
 if(!S||drag||!$('loading').hidden)return
 let a=back?stack:redo,b=back?redo:stack
 if(!a.length)return
 b.push(snapshot());restore(a.pop())
}
function edit(fn){
 if(drag)return false
 let s=snapshot()
 try{fn();if(A!==s.atlas)tex=null;rebuild();commit(s);refresh();return true}catch(e){restore(s);err(e);return false}
}
function install(d,name,modified=false){
 let old=S&&snapshot()
 try{
  S=d.spec;B=d.buf;A=d.atlas;rawPNG=d.raw
  S.expressions??=[];S.springs??=[]
  ensure(Array.isArray(S.layers)&&S.size.length===2&&S.size.every(x=>x>0&&x<=32768)&&Object.keys(S.parameters).length,'工程数据不完整')
  for(let l of list())ensure(typeof l.name==='string','图层名称缺失')
  rebuild()
 }catch(e){if(old)restore(old);else S=null;throw e}
 tex=null;title=name;selection=list().find(l=>l.alpha>0)?.id||list()[0]?.id||''
 scope='base';hidden.clear();closed.clear();solo=false;pose={};stack=[];redo=[];id=++serial;saved=modified?-1:id
 playing=false;fx=-1;spring=0;chainFocus='';linkIndex=0;inkLink=-1;tab='part';mode='pick';paramGroup='main';$('query').value='';$('layers').scrollTop=0;$('side').scrollTop=0
 $('welcome').hidden=true;$('file').textContent=title
 for(let k of ['add','all','project','solo','query'])$(k).disabled=false
 $('add').disabled=!S.workshop
 $('add').title=S.workshop?'导入 PSD 或 PNG 图层':'从分层立绘新建工程，才能追加素材'
 $('suffix').textContent=S.workshop?'.shiroproj':' · 角色包'
 resetPose();fit(!S.workshop);refresh();mark()
}
function resetPose(){
 pose=Object.fromEntries(Object.entries(S.parameters).map(([k,t])=>[k,t[1]]))
 playing=false;fx=-1
}
function decode(s){return Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
function encode(a){if(a.toBase64)return a.toBase64();let s='';for(let i=0;i<a.length;i+=32000)s+=String.fromCharCode(...a.subarray(i,i+32000));return btoa(s)}
async function unpack(data){
 let spec=JSON.parse(new TextDecoder().decode(decode(data[0]))),buf=new Float32Array(decode(data[1]).buffer)
 let img=await createImageBitmap(new Blob([decode(data[2])],{type:'image/png'})),atlas=makeCanvas(img.width,img.height)
 atlas.getContext('2d').drawImage(img,0,0);img.close()
 return {spec,buf,atlas,raw:data[2]}
}
function packed(project){
 if(!project)ensure(list().length,'请先导入图层')
 if(list().length)createShiro(S,B.buffer)
 let spec=structuredClone(S)
 if(!project){delete spec.categories;delete spec.workshop;for(let l of spec.layers){delete l.category;delete l.region;delete l.grid;delete l.control;delete l.wrap;delete l.subdivision;delete l.freeUV}}
 if(!project)for(let g of spec.springs){delete g.rig;delete g.weights;delete g.owner;delete g.amp;delete g.flip;delete g.n}
 let compact=compactModel(spec,B)
 if(list().length)createShiro(spec,compact.buffer)
 let data=[encode(new TextEncoder().encode(JSON.stringify(spec))),encode(new Uint8Array(compact.buffer)),rawPNG??(rawPNG=A.toDataURL('image/png').split(',')[1])]
 ensure(data[2]&&data[2].length<89478486,'图集文件过大')
 return data
}
function save(project){
 if(!S||drag||!$('loading').hidden||document.querySelector('dialog[open]'))return
 try{busy('正在写入模型…');send(project?'project':'save',{title,data:packed(project)})}catch(e){err(e)}
}
function openFile(type){afterSave(()=>{busy('正在打开…');send(type,{standard:type==='sample'&&gl.getParameter(gl.MAX_TEXTURE_SIZE)<8192})})}
let fresh=true
function pickArt(isNew){fresh=isNew;$('files').value='';$('files').click()}
async function importArt(files,isNew){
 busy('正在读取图层并生成网格…')
 try{
  const art=await decodeArt(files)
  if(isNew){
   let d=blank(art.width,art.height),old=S&&snapshot()
   try{S=d.spec;B=d.buf;A=d.atlas;addArt(art);d.buf=B;d.atlas=A}
   finally{if(old){S=old.spec;B=old.buf;A=old.atlas;rawPNG=old.raw;selection=old.selection}else S=null}
   install(d,files.length===1?files[0].name.replace(/\.[^.]*$/,''):'新角色',true);send('new')
  }else if(!edit(()=>{addArt(art);scope='base';tab='part'}))return
  toast('已导入 '+art.parts.length+' 层'+(art.warnings?' · 特效、蒙版或特殊混合模式未还原，请检查':''))
 }finally{busy()}
}
window.addEventListener('error',e=>{if(!window.testing&&e.message)err(new Error(e.message))})
$('files').onchange=()=>{let f=[...$('files').files];if(f.length)importArt(f,fresh).catch(err)}
$('create').onclick=()=>afterSave(()=>$('start').showModal())
$('cancel').onclick=()=>$('start').close()
$('blank').onclick=()=>{try{let d=blank(+$('w').value,+$('h').value);install(d,$('title').value.trim().replace(/[<>:"/\\|?*]/g,'_')||'新角色',true);send('new');$('start').close()}catch(e){alert(e.message)}}
$('fromArt').onclick=()=>{$('start').close();pickArt(true)}
$('auto').onclick=mapRoles
$('add').onclick=()=>pickArt(!S)
$('sample').onclick=()=>openFile('sample');$('open').onclick=()=>openFile('open')
$('quick').onclick=()=>$('create').click();$('example').onclick=()=>$('sample').click();$('recent').onclick=()=>$('open').click()
$('save').onclick=()=>afterSave(()=>save(false));$('project').onclick=()=>save(true)
$('help').onclick=()=>$('guide').showModal();$('ok').onclick=()=>$('guide').close()
$('undo').onclick=()=>history(true);$('redo').onclick=()=>history(false)
function layers(){
 let p=$('layers'),scroll=p.scrollTop;p.replaceChildren()
 const ls=list(),q=$('query').value.trim().toLowerCase()
 $('total').textContent=ls.length;$('size').textContent=S.size.join(' × ')+' px'
 if(!ls.length)el(p,'div','empty','将 PSD 或 PNG 直接拖到这里。')
 for(let key of groupNames()){
  const members=ls.filter(l=>categoryOf(l)===key&&(!q||(display(l)+l.name+l.id+key).toLowerCase().includes(q)))
  if(q&&!members.length)continue
  categoryButton(p,key,q)
  if(closed.has(key)&&!q)continue
  for(let l of members){
  const name=display(l)
  let r=el(p,'div','flex layer'+(l.id===selection?' active':'')+(hidden.has(l.id)?' dim':''))
  let c=el(r,'canvas');c.width=c.height=68
  let x=A.width,y=A.height,X=0,Y=0
  for(let i=0;i<l.count;i++){let u=B[l.uv+2*i]*A.width,v=B[l.uv+2*i+1]*A.height;x=Math.min(u,x);X=Math.max(u,X);y=Math.min(v,y);Y=Math.max(v,Y)}
  let k=58/Math.max(1,X-x,Y-y),w=k*(X-x),h=k*(Y-y)
  c.getContext('2d').drawImage(A,x,y,X-x,Y-y,34-w/2,34-h/2,w,h)
  el(r,'span','fill crop',name).title=l.name+' · '+l.id
  r.onclick=()=>choose(l.id);layerEvents(r,l)
  let b=btn(r,'',e=>{e.stopPropagation();hidden.has(l.id)?hidden.delete(l.id):hidden.add(l.id);layers();paint()})
  b.innerHTML=icon(hidden.has(l.id)?'hide':'eye');b.title='预览显隐，不影响导出'
 }}
 p.scrollTop=scroll
}
function choose(k,reveal=false){
 if(selection!==k){selection=k;scope='base';if(['warp','weights','bones'].includes(mode))mode='pick';tab='part';$('side').scrollTop=0}
 if(reveal){closed.clear();$('query').value=''}
 refresh()
 if(reveal)document.querySelector('.layer.active')?.scrollIntoView({block:'nearest'})
}
$('query').oninput=layers
$('all').onclick=()=>{hidden.clear();solo=false;refresh()}
$('solo').onclick=()=>{hidden.delete(selection);solo=!solo;refresh()}
function fit(bust=false){
 if(!S)return
 const [w,h]=S.size,W=vp.clientWidth,H=vp.clientHeight
 zoom=Math.min((W-32)/(w*(bust?.66:1)),(H-(bust?10:78))/(h*(bust?.48:1)))
 ox=W/2-w*zoom/2;oy=bust?18:(H-h*zoom-48)/2
 paint()
}
function magnify(f,x=vp.clientWidth/2,y=vp.clientHeight/2){
 if(!S)return
 const z=clamp(zoom*f,.015,32);ox=x-(x-ox)*z/zoom;oy=y-(y-oy)*z/zoom;zoom=z;paint()
}
function focusLayer(){
 let m=selectedNode();if(!m)return
 let xx=m.xy.filter((n,i)=>!(i%2)),yy=m.xy.filter((n,i)=>i%2)
 let x=Math.min(...xx),y=Math.min(...yy),w=Math.max(...xx)-x,h=Math.max(...yy)-y
 zoom=Math.min(18,vp.clientWidth*.7/(w||1),vp.clientHeight*.65/(h||1))
 ox=vp.clientWidth*.5-(x+w/2)*zoom;oy=vp.clientHeight*.46-(y+h/2)*zoom;paint()
}
let followPreview=null
function evaluate(dt){
 if(!model)return
 let p=model.parameters,q=playing?showcase(clock%12):{}
 if(!playing)followPreview=null
 else if(S.parameters.ParamReachX){
  followPreview??=createFollow()
  q.BodyAngleX=q.AngleX*.28;q.BodyAngleY=q.AngleY*.23;q.BodyAngleZ=q.AngleZ*.31
  Object.assign(q,followPreview(q,dt,followDemo(clock%12)))
 }
 for(let i=0;i<p.count;i++){
  let k=p.ids[i],v=pose[k]??p.defaultValues[i],move=q[k.replace(/^Param/,'')]
  if(Number.isFinite(move))v=move
  p.values[i]=clamp(v,p.minimumValues[i],p.maximumValues[i])
 }
 if(playing)model.step(dt)
 model.update()
}
function paint(dt=.016){
 let W=vp.clientWidth,H=vp.clientHeight,r=Math.min(2,devicePixelRatio)
 if(!S||!W||!H)return
 if(overlay.width!==Math.round(W*r)||overlay.height!==Math.round(H*r)){overlay.width=Math.round(W*r);overlay.height=Math.round(H*r)}
 ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,W,H)
 evaluate(dt);view?.draw(zoom,ox,oy,hidden,solo?selection:null)
 $('percent').textContent=Math.round(zoom*100)+'%'
 if(S.workshop&&!playing){
  ctx.setLineDash([5,5]);ctx.strokeStyle='#94b4de99';ctx.strokeRect(ox,oy,S.size[0]*zoom,S.size[1]*zoom);ctx.setLineDash([])
 }
 let m=toolNode();if(!m||playing)return
 if(mode==='warp')return warpPaint(m)
 if(mode==='bones')return showChain()
 if(mode==='weights')return showWeights(m)
 const pos=i=>[m.xy[i*2]*zoom+ox,m.xy[2*i+1]*zoom+oy]
 if(mode==='mesh'){
  ctx.beginPath()
  for(let i=0;i<m.indices.length;i+=3){ctx.moveTo(...pos(m.indices[i]));ctx.lineTo(...pos(m.indices[i+1]));ctx.lineTo(...pos(m.indices[i+2]));ctx.closePath()}
  ctx.lineWidth=1;ctx.strokeStyle='#3350bfaa';ctx.stroke()
  for(let i=0;i<m.xy.length/2;i++){ctx.beginPath();ctx.arc(...pos(i),3,0,Math.PI*2);ctx.fillStyle=drag?.point===i?'#ffb356':'white';ctx.fill();ctx.strokeStyle='#5065db';ctx.stroke()}
 }else if(mode==='move'){
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  for(let i=0;i<m.xy.length/2;i++){const [a,b]=pos(i);x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}
  ctx.strokeStyle='#92c7ff';ctx.strokeRect(x,y,X-x,Y-y)
  ctx.fillStyle='#b5d6ff';for(let a of [x,X])for(let b of [y,Y])ctx.fillRect(a-3,b-3,6,6)
 }
}
function hit(x,y){
 if(!model)return
 tex??=A.getContext('2d',{willReadFrequently:true}).getImageData(0,0,A.width,A.height).data
 function inside(m){
  let p=m.xy,t=m.indices,uv=m.uv
  for(let i=0;i<t.length;i+=3){
   let a=t[i]*2,b=t[i+1]*2,c=t[i+2]*2,u=p[b]-p[a],v=p[b+1]-p[a+1],s=p[c]-p[a],w=p[c+1]-p[a+1],d=u*w-s*v
   if(Math.abs(d)<1e-7)continue
   let h=((x-p[a])*w-(y-p[a+1])*s)/d,k=((y-p[a+1])*u-(x-p[a])*v)/d
   if(h<0||k<0||h+k>1)continue
   let axis=j=>uv[a+j]*(1-h-k)+uv[b+j]*h+uv[c+j]*k
   if(tex[4*(Math.floor(axis(1)*A.height)*A.width+Math.floor(axis(0)*A.width))+3]>18)return true
  }
 }
 return [...model.meshes].reverse().sort((a,b)=>b.order-a.order).find(m=>!hidden.has(m.id)&&(!solo||selection===m.id)&&m.opacity>.01&&inside(m)&&(!m.masks.length||m.masks.some(i=>inside(model.meshes[i]))))
}
function startDrag(x,y){
 let m=toolNode();if(!m)return
 let point=-1,best=16
 if(mode==='mesh'||mode==='warp'){
  for(let i=0;i<m.xy.length;i+=2){let d=Math.hypot(m.xy[i]*zoom+ox-x,m.xy[i+1]*zoom+oy-y);if(d<best){point=i/2;best=d}}
  if(point<0){toast('请拖动白色网格点');return}
 }
 let offset=mode==='warp'?shapeIndex(targetWarp()):offsetFor(current(),scope)
 drag={x,y,snap:snapshot(),offset,point,local:m.local.slice(),world:m.xy.slice(),changed:false}
}
function shiftDrag(dx,dy,scale=1,angle=0){
 const m=toolNode(),{offset,local,world,point,snap}=drag
 let cx=0,cy=0
 for(let i=0;i<world.length;i+=2){cx+=world[i];cy+=world[i+1]}
 cx/=world.length/2;cy/=world.length/2
 for(let i=0;i<world.length;i+=2){
  let x=world[i],y=world[i+1],g=point===-1||i===point*2?1:brush?Math.max(0,1-Math.hypot(x-world[point*2],y-world[point*2+1])*zoom/brush)**2:0
  if(!g)continue
  let a=cx+((x-cx)*Math.cos(angle)-(y-cy)*Math.sin(angle))*scale+dx*g
  let b=cy+((y-cy)*Math.cos(angle)+(x-cx)*Math.sin(angle))*scale+dy*g
  const [u,v]=invertPoint(m,local[i],local[i+1],a,b)
  B[offset+i]=snap.buf[offset+i]+u-local[i];B[offset+i+1]=snap.buf[offset+i+1]+v-local[i+1]
 }
 drag.changed=true;paint()
}
function finishDrag(cancel=false){
 let d=drag;drag=null
 if(d?.weights||d?.chain)return finishWeights(d,cancel)
 if(d?.snap){if(cancel)B.set(d.snap.buf);else if(d.changed)commit(d.snap)}
 paint()
}
function transformLayer(scale,angle){
 if(!current()||drag)return
 setMode('move')
 try{startDrag(0,0);shiftDrag(0,0,scale,angle*Math.PI/180);finishDrag()}catch(e){finishDrag(true);err(e)}
}
overlay.onpointerdown=e=>{
 if(!S||drag)return
 let x=e.offsetX,y=e.offsetY
 overlay.setPointerCapture(e.pointerId)
 if(e.button===1||space||mode==='hand'){drag={x,y,ox,oy,pan:true};return}
 if(playing){toast('请先停止动作预览');return}
 if(mode==='bones'){resetPose();paint();return chainStart(x,y)}
 if(mode==='weights'){resetPose();paint();drag={weights:true,snap:snapshot()};strokeAt(x,y);return}
 if(mode==='mesh'&&e.shiftKey&&selectedNode()){splitAt((x-ox)/zoom,(y-oy)/zoom);return}
 if(mode==='pick'){let m=hit((x-ox)/zoom,(y-oy)/zoom);if(m)choose(m.id,true);return}
 try{startDrag(x,y)}catch(e){err(e)}
}
overlay.onpointermove=e=>{
 let x=e.offsetX,y=e.offsetY;$('pos').textContent=Math.round((x-ox)/zoom)+' , '+Math.round((y-oy)/zoom)
 if(!drag)return
 if(drag.chain){chainMove(x,y);return}
 if(drag.weights){strokeAt(x,y);return}
 if(drag.pan){ox=drag.ox+x-drag.x;oy=drag.oy+y-drag.y;paint();return}
 try{shiftDrag((x-drag.x)/zoom,(y-drag.y)/zoom)}catch(e){finishDrag(true);err(e)}
}
overlay.onpointerup=()=>finishDrag();overlay.onpointercancel=()=>finishDrag(true)
overlay.onwheel=e=>{e.preventDefault();if(!drag)magnify(Math.exp(-e.deltaY*.0014),e.offsetX,e.offsetY)}
function setMode(k){
 if(!S||drag)return
 playing=false;mode=k
 if(mode==='mesh'||mode==='move')tab='part'
 refresh()
}
all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode))
all('[data-bg]').forEach(b=>b.onclick=()=>{vp.className=b.dataset.bg;all('[data-bg]').forEach(t=>t.classList.toggle('on',b===t))})
all('[data-bg]')[0].click()
$('plus').onclick=()=>magnify(1.25);$('minus').onclick=()=>magnify(.8);$('percent').onclick=()=>magnify(1/zoom)
$('whole').onclick=()=>fit(false);$('bust').onclick=()=>fit(true);$('focus').onclick=focusLayer
$('demo').onclick=()=>{if(!model)return;playing=!playing;clock=0;refresh()}
$('reset').onclick=()=>{if(S){resetPose();scope='base';refresh()}}
new ResizeObserver(()=>{if(S)fit(!S.workshop)}).observe(vp)
function loop(ms){
 let dt=clamp((ms-last)/1000,.001,.06);last=ms
 if(playing){clock+=dt;paint(dt)}
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
document.onkeydown=e=>{
 if(window.ShiroExtensions?.isOpen())return
 if(document.querySelector('dialog[open]'))return
 if(e.ctrlKey&&e.code==='KeyS'){e.preventDefault();document.activeElement.blur();if(e.shiftKey)save(true);else flush(true).catch(err);return}
 if(/INPUT|SELECT/.test(e.target.tagName))return
 if(e.ctrlKey&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();history(e.code==='KeyZ'&&!e.shiftKey);return}
 if(e.ctrlKey||e.altKey)return
 if(e.code==='Space'){space=true;e.preventDefault()}
 if(e.code==='Escape')finishDrag(true)
 if(e.code==='KeyF')focusLayer()
 const k={KeyG:'mesh',KeyM:'move',KeyV:'pick'}[e.code];if(k)setMode(k)
}
document.onkeyup=e=>{if(e.code==='Space')space=false};window.onblur=()=>{space=false;if(drag)finishDrag(true)}
function axes(l){
 if(scope==='shape')return l.shape[0]
 if(scope.startsWith('mix:')){let m=l.mix[+scope.split(':')[1]];return m?[m]:[]}
 return []
}
function snapKeys(l){
 for(let [id,keys] of axes(l))pose[id]=keys.reduce((a,b)=>Math.abs(b-pose[id])<Math.abs(a-pose[id])?b:a)
}
function params(){
 let p=$('params');p.replaceChildren()
 if(!current())return
 let keys=Object.keys(S.parameters),main=Object.keys(paramLabels).map(k=>'Param'+k).filter(k=>keys.includes(k))
 const pinned=axes(current()).map(t=>t[0])
 let top=line(p)
 for(let [k,n] of [['main','常用'],['related','当前层'],['all','全部']])btn(top,n,()=>{paramGroup=k;params()},paramGroup===k?'on':'')
 let related=new Set(),l=current()
 while(l){
  for(let t of [l.shape,...Object.values(l.tracks||{})])for(let [id] of t[0])related.add(id)
  for(let [id] of l.mix)related.add(id)
  l=S.layers.find(a=>a.id===l.parent)
 }
 let list=paramGroup==='main'?main:paramGroup==='all'?keys:[...related]
 if(!list.length)info(p,'当前图层还没有绑定参数。')
 for(let k of list){
  let [lo,,hi]=S.parameters[k]
  if(lo===hi)continue
  const set=slider(p,label(k),pose[k]??S.parameters[k][1],lo,hi,(hi-lo)>5?.1:.01,(v,done)=>{
   pose[k]=v;playing=false
   if(done&&pinned.includes(k))toast('预览中。请在编辑范围内选中关键值后再调整网格。')
   paint();buttons()
   if(done)inspect()
  })
  let r=p.lastChild;r.firstChild.title=k;r.firstChild.ondblclick=()=>{pose[k]=S.parameters[k][1];scope='base';refresh()}
 }
}
function expression(p){
 let tiles=el(p,'div','tiles')
 S.expressions.forEach((e,i)=>btn(tiles,e.name,()=>{
  resetPose();scope='base';fx=i
  for(let q of e.paramsList)if(Object.hasOwn(S.parameters,q.Id)){
   let [lo,,hi]=S.parameters[q.Id],v=pose[q.Id]
   pose[q.Id]=clamp(q.Blend==='Add'?v+q.Value:q.Blend==='Multiply'?v*q.Value:q.Value,lo,hi)
  }
  refresh()
 },i===fx?'on':'').title=e.name)
 let name=el(p,'input');name.placeholder='新表情名称';name.maxLength=35;name.value=S.expressions[fx]?.name||''
 function capture(index){
  let n=name.value.trim()
  if(!n||S.expressions.some((e,i)=>i!==index&&e.name===n))return toast('请填写不重复的表情名')
  let paramsList=Object.entries(S.parameters).filter(([k,a])=>pose[k]!=null&&Math.abs(pose[k]-a[1])>.00001).map(([Id])=>({Id,Value:pose[Id],Blend:'Overwrite'}))
  if(!paramsList.length)return toast('请先用下方滑杆调整姿态')
  if(index===-1&&S.expressions.length>=128)return toast('表情数量已达上限')
  edit(()=>{fx=index<0?S.expressions.length:index;S.expressions[fx]={name:n,paramsList}})
 }
 let r=line(p);btn(r,'存为新表情',()=>capture(-1),'primary')
 if(S.expressions[fx]){
  btn(r,'更新',()=>capture(fx))
  btn(r,'删除',()=>edit(()=>{S.expressions.splice(fx,1);resetPose()}),'danger')
 }
 info(p,'先调下方滑杆，再保存。只记录偏离默认值的参数，以覆盖模式应用。面捕时张嘴由实时输入控制。')
}

function part(p,l){
 let node=selectedNode()
 textField(p,display(l),x=>edit(()=>l.name=x)).title='单击重命名'
 info(p,l.count+' 顶点　'+l.triangles.length/3+' 三角形　'+(l.parent?'继承父级':'独立图层'))
 let r=line(p)
 for(let [n,up] of [['上移一层',true],['下移一层',false]]){
  let items=list(),other=items[items.indexOf(l)+(up?-1:1)]
  btn(r,n,()=>edit(()=>{
   let diff=other.order-l.order
   for(let [o,d] of [[l,diff],[other,-diff]]){
    o.order+=d;let t=o.tracks.DRAW_ORDER
    if(t)for(let i=t[1];i<t[1]+frames(t);i++)B[i]+=d
   }
  })).disabled=!other
 }
 btn(r,'删除',()=>{if(confirm('移除该图层？可撤销。'))edit(()=>{erase(l);scope='base';solo=false})},'danger')
 let op=l.tracks.OPACITY
 if(!op){
  const orig=l.alpha
  slider(p,'不透明度 %',Math.round(l.alpha*100),0,100,1,(v,d)=>{
   l.alpha=v/100;paint()
   if(d){l.alpha=orig;edit(()=>l.alpha=v/100)}
  })
 }else info(p,'透明度受参数控制 · '+op[0].map(a=>label(a[0])).join(' / '))
 let opts=[['base','全部姿态 · 基础网格']]
 if(l.shape[0].length)opts.push(['shape','姿态关键帧'])
 l.mix.forEach((m,i)=>{if(!m[3].length)opts.push(['mix:'+i,'绑定 · '+label(m[0])])})
 if(!opts.some(o=>o[0]===scope))scope='base'
 select(row(p,'编辑范围'),opts,scope,v=>{scope=v;playing=false;snapKeys(l);mode='mesh';refresh()})
 for(let [id,keys] of axes(l)){
  sub(p,label(id))
  let r=line(p);r.style.flexWrap='wrap'
  for(let k of keys)btn(r,String(+k.toFixed(3)),()=>{pose[id]=k;playing=false;refresh()},pose[id]===k?'on':'')
 }
 if(scope.startsWith('mix:')&&!S.springs.some(g=>g.owner===l.id&&g.outputs.some(o=>o[0]===axes(l)[0]?.[0])))btn(line(p),'移除此参数绑定',()=>edit(()=>{l.mix.splice(+scope.split(':')[1],1);scope='base'}))
 if(mode==='mesh')slider(p,'影响半径',brush,0,250,1,v=>brush=v)
 if(mode==='move'){
  let r=line(p);for(let [n,k,a] of [['缩小',.95,0],['放大',1.05,0],['↶ 5°',1,-5],['↷ 5°',1,5]])btn(r,n,()=>transformLayer(k,a))
 }
 const keys=Object.keys(S.parameters).map(k=>[k,label(k)])
 let bind=more(p,'添加参数绑定')
 if(S.workshop&&!l.mix.length)bind.open=true
 let pick=select(bind,keys,keys[0][0],()=>{})
 let br=line(bind)
 btn(br,'绑定网格',()=>edit(()=>{
  let id=pick.value;addBind(l,id);scope='mix:'+(l.mix.length-1);pose[id]=S.parameters[id][2];mode='mesh';playing=false
 }),'primary')
 btn(br,'新参数',()=>{
  let id=prompt('输入参数英文 ID，范围为 -1 到 1','ParamCustom')
  if(!id)return
  if(!/^[a-zA-Z][\w.-]{0,127}$/.test(id)||Object.hasOwn(S.parameters,id))return toast('参数名无效或已存在')
  edit(()=>{S.parameters[id]=[-1,0,1];pose[id]=0;addBind(l,id);scope='mix:'+(l.mix.length-1);mode='mesh';pose[id]=1})
 })
 info(bind,'选择端点后拖动网格或整层。演示和面捕会驱动标准参数，自定义参数可用于表情。')
 keyPanel(p,l);channelsPanel(p,l)
 let vis=more(p,'显隐绑定与遮罩')
 let id=select(vis,keys,op?.[0]?.[0]?.[0]||'ParamMouthOpenY',()=>{})
 let vr=line(vis)
 for(let flip of [false,true])btn(vr,flip?'反向淡出':'正向显现',()=>edit(()=>bindVisibility(l,id.value,flip)))
 if(op)btn(line(vis),'解除显隐绑定',()=>edit(()=>{delete l.tracks.OPACITY;l.alpha=1}))
 info(vis,'睁眼层绑定眼睛开合并选正向，闭眼层选反向。张嘴层绑定张嘴并选正向。')
 select(row(vis,'裁剪到'),[['','无'],...list().filter(x=>x!==l).map(o=>[o.id,display(o)])],l.clip[0]||'',v=>edit(()=>l.clip=v?[v]:[]))
 if(S.workshop){
  const parents=lineage(l),immediate=parents[0]
  let parent=more(p,'头部转轴与分组')
  let groups=S.layers.filter(a=>a.control)
  select(parent,[['','无父级'],...groups.map(g=>[g.id,g.name]),['+','＋ 创建头部转轴']],l.parent||'',v=>edit(()=>{
   if(v==='+')makeGroup(l,'头部组 '+(groups.length+1));else assignGroup(l,v)
   resetPose();scope='base'
  }))
  if(immediate?.type==='grid'){
   parent.querySelector('select').disabled=true
   info(parent,'当前部件已包裹在曲面内，可在变形页编辑。')
  }
  let g=parents.find(a=>a.control)
  if(g){
   let c=g.control
   for(let [k,n,max] of [['x','转轴 X',S.size[0]],['y','转轴 Y',S.size[1]],['dx','水平幅度',S.size[0]/3],['dy','垂直幅度',S.size[1]/3],['turn','侧倾角度',45]]){
    slider(parent,n,c[k],0,Math.ceil(max),1,(v,done)=>{if(done)edit(()=>{
     if(k==='x'||k==='y')for(let a of S.layers.filter(a=>a.parent===g.id)){
      let begin=a.type==='grid'?a.shape[1]:a.base,length=a.type==='grid'?frames(a.shape)*(a.cols+1)*(a.rows+1)*2:a.count*2
      for(let i=begin+(k==='y'?1:0);i<begin+length;i+=2)B[i]+=c[k]-v
     }
     c[k]=v;pivotKeys(g)
    })})
   }
  }
  info(parent,'把脸、头发和五官加入同一组。组内共用转轴，会跟随转脸、抬头及侧倾。')
  if(l.grid&&!l.mix.length&&!l.shape[0].length){
   let grid=more(p,'重建规则网格')
   info(grid,'按当前外框重新均分，原网格形状将重置。')
   let rr=line(grid)
   for(let k of [3,6,10,16])btn(rr,k+' × '+k,()=>edit(()=>{
    let x=[],y=[];for(let i=0;i<l.count;i++){x.push(B[l.base+2*i]);y.push(B[l.base+2*i+1])}
    let a=Math.min(...x),b=Math.min(...y);fitGrid(l,k,k,[a,b,Math.max(...x)-a,Math.max(...y)-b]);setUV(l,A)
   }))
  }
 }
}
function inspect(){
 const p=$('inspector');let expanded=[...p.querySelectorAll('details[open]')].map(d=>d.firstChild.textContent)
 p.replaceChildren()
 let l=current()
 if(!l){info(p,'导入素材后，在这里编辑部件、表情和物理。');return}
 if(tab==='warp')warpPanel(p,l);else if(tab==='expression')expression(p);else if(tab==='spring')physical(p,l);else part(p,l)
 for(let d of p.querySelectorAll('details'))if(expanded.includes(d.firstChild.textContent))d.open=true
}
function buttons(){
 $('demo').classList.toggle('on',playing);$('demo').innerHTML=icon(playing?'pause':'play')+(playing?'停止预览':'动作预览')
 $('solo').classList.toggle('on',solo)
 for(let b of all('[data-tab]'))b.classList.toggle('on',b.dataset.tab===tab)
 for(let b of all('[data-mode]'))b.classList.toggle('on',b.dataset.mode===mode)
 overlay.style.cursor=({bones:'move',warp:'crosshair',weights:'crosshair',pick:'default',move:'move',mesh:'crosshair',hand:'grab'})[mode]
 $('hint').textContent=!S?'支持分层 PSD、PNG、.shiroproj 和 .shiro':playing?'正在演示标准面捕动作与物理响应':({bones:'拖动紫色发根或白色关节 · 滚轮缩放 · Esc 取消',warp:'拖动青色曲面控制点 · 只修改当前关键姿态',weights:'拖动涂抹权重 · 蓝色固定，橙色跟随',pick:'点选部件　·　滚轮缩放　·　空格拖动画布',move:'拖动当前图层　·　F 聚焦　·　Esc 取消',mesh:'拖动网格顶点　·　Shift 点击三角形加点',hand:'拖动画布　·　滚轮缩放'})[mode]
}
function refresh(){
 if(!S)return
 sanitizeMode()
 $('bodyBind').disabled=!model
 $('auto').disabled=!S?.workshop||!model
 $('auto').title=S?.workshop?'按图层用途批量绑定':'从 PSD 或 PNG 新建工程后可用'
 $('demo').disabled=$('save').disabled=$('solo').disabled=!model
 buttons();layers();paint();inspect();params()
}
for(let b of all('[data-tab]'))b.onclick=()=>{if(S){if(mode==='warp'||mode==='weights'||mode==='bones')mode='pick'
 tab=b.dataset.tab;
 if(tab==='warp'){let active=lineage(current()).find(g=>g.type==='grid');if(active)chooseWarp(active)}
 if(tab==='spring')chainFocus=''
 $('side').scrollTop=0;refresh()}}
for(let k of ['all','project','solo','query','save','demo','undo','redo','bodyBind'])$(k).disabled=true
$('hint').textContent='支持分层 PSD、PNG、.shiroproj 和 .shiro'
$('total').textContent='0';$('size').textContent='未创建工程'
el($('layers'),'div','empty','拖入分层 PSD 或 PNG 开始制作。右键点击图层可分类、复制或翻转。')
info($('inspector'),'选中图层后编辑网格、显隐和参数绑定。')
buttons()
chrome.webview.addEventListener('message',async({data:m})=>{
 try{
  if(typeof m==='string')return
  if(draftMessage(m))return
  if(m.type==='batch'){await runBatch(m);return}
  if(m.type==='sheetSaved')toast('检查图已保存')
  if(m.type==='model'){install(await unpack(m.data),m.title);if(m.proj)$('suffix').textContent='.shiroproj';send('loaded')}
  if(m.type==='error')throw Error(m.message)
  if(m.type==='saved'){
   if(m.proj&&!autoEnabled){title=m.title.slice(0,-10);$('file').textContent=title;$('suffix').textContent='.shiroproj'}
   if(!autoEnabled&&(m.proj||!S.workshop)){saved=id;mark()}
   toast((m.proj?'工程已保存 · ':'已导出 · ')+m.title)
  }
  busy()
  if(m.tests||window.testing)await verify(m)
 }catch(e){err(e);if(window.testing)send('finish',{report:e.stack})}
})
$('leaveSheet').onclick=()=>$('sheet').close()
$('saveSheet').onclick=()=>send('sheet',{data:$('sheetImage').toDataURL().split(',')[1]})
send('init')
window.ShiroExtensions?.connect({
 host:'editor',toast,revision:()=>id,
 context:()=>S?{selection,size:S.size,parameters:S.parameters,pose,layers:S.layers.map(l=>({id:l.id,name:l.name,type:l.type,parent:l.parent,count:l.count,category:l.category,axes:l.shape[0]}))}:{},
 apply(m,name){
  if(!m.actions?.length)return
  ensure(S&&model&&!drag&&$('loading').hidden&&!exitPending,'请先打开含有部件的工程。')
  const allowed=new Set(['axis','key','move','mask','visibility','channel','expression','tune','weights','spring','split','warp','nine','refine','hair','quick_bind'])
  const summary=m.actions.map((a,i)=>{
   ensure(a&&allowed.has(a.op),'不支持的扩展操作。')
   return (i+1)+' · '+a.op+'  '+String(a.layer??a.name??'').replace(/[\r\n]/g,' ').slice(0,60)
  })
  if(!confirm('「'+name+'」请求修改当前工程，共 '+summary.length+' 项。可一次撤销。\n\n'+summary.slice(0,12).join('\n')+(summary.length>12?'\n…其余 '+(summary.length-12)+' 项':'')+'\n\n确认应用吗？'))return '已取消修改。'
  playing=false;mode='pick';scope='base'
  let cause
  const ok=edit(()=>{try{for(let op of m.actions)perform(op);resetPose()}catch(e){cause=e;throw e}})
  if(!ok)throw cause||Error('修改失败，已还原。')
  return '已应用 '+m.actions.length+' 项修改，可用 Ctrl+Z 撤销。'
 }
})
