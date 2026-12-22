import neutralMesh from './neutral.js'
import {FaceLandmarker as F} from './vision/vision_bundle.mjs'
const $=id=>document.getElementById(id),video=document.querySelector('video'),host=window.chrome.webview,frame=document.querySelector('iframe')
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi))
function read(k){try{return JSON.parse(localStorage.getItem('studio.'+k))||{}}catch{return {}}}
function save(k,data){try{localStorage.setItem('studio.'+k,JSON.stringify(data))}catch{}}
let pref={id:'shiro',bg:'#303b53',wire:true,...read('prefs')}
if(!/^[0-9a-f]{32}$/.test(pref.id))pref.id='shiro'
let meta,settings,tracker,stream=null,stopped=0,busy=false,lastVideo=-1,neutral=null,calibration=[],lastFace=0,points=null,signal=null
const state={mode:'idle',fx:0,zoom:1,id:pref.id,q:{},test:false,bg:''}
const ext=window.ShiroExtensions
const send=()=>{
 const values=ext?.frame(state.mode==='live'?state.q:null)
 host.postMessage(JSON.stringify(values&&values!==state.q?{...state,q:values}:state))
 ext?.state?.(state)
}
function status(t){$('status').classList.toggle("warn",/失败|未获|不可用|断开|无法读取/.test(t));if($('status').textContent!==t)$('status').textContent=t}
let timer
function toast(text){clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4400)}
// Forward only a user-dropped package, never a path string supplied by page content.
const dropScopes=new WeakSet()
function dropArea(scope){
 if(dropScopes.has(scope.document))return
 dropScopes.add(scope.document)
 const reset=()=>document.body.classList.remove('model-drop')
 scope.addEventListener('dragover',e=>{
  if(!e.dataTransfer.types.includes('Files'))return
  e.preventDefault();e.dataTransfer.dropEffect='copy';document.body.classList.add('model-drop')
 })
 scope.addEventListener('dragleave',reset)
 scope.addEventListener('drop',e=>{
  e.preventDefault();reset()
  const files=e.dataTransfer.files
  if(files.length!==1||!files[0].name.toLowerCase().endsWith('.shiro'))return toast('请拖入一个 .shiro 角色包')
  try{host.postMessageWithAdditionalObjects('drop-model',[files[0]])}
  catch{toast('请点击「导入模型」选择角色包')}
 })
}
dropArea(window)
frame.addEventListener('load',()=>dropArea(frame.contentWindow))
if(frame.contentDocument?.readyState==='complete')dropArea(frame.contentWindow)
function choose(id,n){[...$(id).children].forEach((e,i)=>{e.classList.toggle('on',n===i);e.setAttribute('aria-pressed',String(n===i))})}
function group(id,n,cb){[...$(id).children].forEach((e,i)=>e.onclick=()=>{choose(id,i);cb(i)});choose(id,n)}
group('tabs',0,n=>{[...$('pages').children].forEach((el,i)=>el.hidden=n!==i);$('pages').scrollTop=0})
$('goBg').onclick=()=>$('tabs').children[5].click()
$('copy').onclick=$('copy2').onclick=()=>host.postMessage('copy')
$('obs').onclick=$('openObs').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
const defaults={quality:'standard',renderScale:1.5,detail:.15,up:1.32,down:1,lean:1,forward:1,sway:1,tilt:1,inertia:1,back:1,outward:1,response:1,upper:1,arms:1,wrists:1,cloth:1,lift:1,fringe:1,mirror:true,gain:4.5,threshold:.006,X:1.05,Y:1.08,Z:1,revX:false,revY:false,revZ:true,blink:1,smooth:1,dx:0,dy:0,scale:1,map:{}}
const inputs=[]
function update(persist=true){
 const {quality,renderScale,detail,lean,forward,sway,tilt,inertia,back,outward,response,upper,arms,wrists,cloth,lift,fringe}=settings
 Object.assign(state,{quality,renderScale,detail,follow:{lean,forward,sway,tilt,inertia,back,outward,response,upper,arms,wrists,cloth,lift,fringe},scale:settings.scale,dx:settings.dx,dy:settings.dy,smooth:settings.smooth,map:settings.map,zoom:settings.zoom})
 state.wear=meta?.wearable?settings.wear:null
 if(persist)save(state.id,settings)
 send()
}
function slider(parent,key,name,min,max,step,format=v=>v.toFixed(2)+'×'){
 let row=document.createElement('div'),axis=parent==='axes'
 row.className='slider'+(axis?' axis':'')
 row.innerHTML='<span></span><input type="range"><output></output>'+(axis?'<label><input type="checkbox">反转</label>':'')
 let input=row.children[1],out=row.children[2]
 row.firstChild.textContent=name
 Object.assign(input,{min,max,step,id:'ctl'+key})
 input.setAttribute('aria-label',name)
 input.oninput=()=>{settings[key]=input.valueAsNumber;out.textContent=format(settings[key]);update()}
 let ck=row.querySelector('[type=checkbox]')
 if(ck){ck.id='rev'+key;ck.setAttribute('aria-label',name+'反转');ck.onchange=()=>{settings[ck.id]=ck.checked;update()}}
 inputs.push(()=>{input.value=settings[key];out.textContent=format(settings[key]);if(ck)ck.checked=settings[ck.id]})
 $(parent).append(row)
}
slider('lips','gain','张嘴灵敏度',.5,10,.1,v=>v.toFixed(1)+'×')
slider('lips','threshold','起动阈值',0,.1,.001,v=>(v*100).toFixed(1)+'%')
for(const [axis,text] of [['Z','侧倾 Z'],['X','左右转脸 X'],['Y','抬头低头 Y']])slider('axes',axis,text,0,2.5,.01)
for(const [key,name] of [['up','抬头增益'],['down','低头增益']])slider('pitchGain',key,name,0,2,.05)
for(const [key,name] of [['lean','横向探头'],['forward','前后探头'],['sway','转头带肩'],['tilt','侧倾带腰'],['lift','抬颏幅度'],['fringe','刘海惯性'],['response','摆臂灵敏度'],['outward','向外摆幅'],['back','身后摆幅'],['inertia','摆臂惯性'],['upper','大臂摆动'],['arms','小臂跟随'],['wrists','手腕惯性'],['cloth','衣摆惯性']])slider('posture',key,name,0,2,.05)
slider('customQuality','renderScale','渲染倍率',.5,4,.1)
slider('sharpness','detail','细节增强',0,.5,.01,v=>Math.round(100*v)+'%')
$('quality').onchange=()=>{settings.quality=$('quality').value;$('customQuality').hidden=settings.quality!=='custom';update()}
inputs.push(()=>{$('quality').value=settings.quality;$('customQuality').hidden=settings.quality!=='custom'})
slider('extra','blink','眨眼灵敏度',.3,2.4,.05)
slider('extra','smooth','平滑强度',.3,3,.1)
slider('crop','scale','缩放',.4,3,.01)
for(let [k,t] of [['dx','水平位置'],['dy','垂直位置']])slider('crop',k,t,-80,80,1,v=>v+'%')
function restore(){inputs.forEach(f=>f());$('mirror').checked=settings.mirror;choose('zoom',settings.zoom)}
$('mirror').onchange=()=>{settings.mirror=$('mirror').checked;update()}
group('zoom',1,i=>{settings.zoom=i;update()})
$('center').onclick=()=>{Object.assign(settings,{dx:0,dy:0,scale:1});restore();update()}
$('reset').onclick=()=>{let {dx,dy,scale,map,quality,renderScale,detail}=settings;Object.assign(settings,defaults,{dx,dy,scale,map,quality,renderScale,detail});restore();update();toast('已恢复跟踪默认值')}
let pitchTimer,testingPitch=false
function pitchRange(){
 const key=settings.map.AngleY||meta?.defaults.AngleY
 const r=meta?.ranges[meta.params.indexOf(key)]
 if(!r||r[1]<=2)return [-14,14]
 return [Math.max(-20,r[0]),Math.min(20,r[1])]
}
function pitchTest(on){
 clearTimeout(pitchTimer)
 const draw=frame.contentWindow
 if(on&&(!meta||!draw.runPitch||!(settings.map.AngleY||meta.defaults.AngleY))){toast('还没有匹配到抬头参数，请查看「模型 → 参数映射」。');return}
 testingPitch=on
 draw.runPitch?.(on?pitchRange():null)
 $('pitchTest').textContent=on?'结束测试':'测试抬头 / 低头'
 $('pitchTest').classList.toggle('on',on)
 if(on)pitchTimer=setTimeout(()=>pitchTest(false),5100)
}
$('pitchTest').onclick=()=>pitchTest(!testingPitch)
let mouthTimer
function test(on){
 clearTimeout(mouthTimer);state.test=on
 $('mouthTest').textContent=on?'结束测试':'测试开口';$('mouthTest').classList.toggle('on',on)
 if(on)mouthTimer=setTimeout(()=>{test(false);send()},1800)
}
$('mouthTest').onclick=()=>{
 if(!state.test&&meta&&!settings.map.MouthOpenY&&!meta.defaults.MouthOpenY){toast('未匹配开口参数。若模型自带口型，可到「模型 → 参数映射」指定。');return}
 test(!state.test);send()
}
const names={MouthOpenY:'张嘴',MouthForm:'嘴角',AngleZ:'侧倾 Z',AngleX:'转脸 X',AngleY:'抬头 Y',EyeLOpen:'左眼开合',EyeROpen:'右眼开合',EyeBallX:'眼球 X',EyeBallY:'眼球 Y',BrowLY:'左眉',BrowRY:'右眉'}
function mapping(){
 $('mapping').replaceChildren()
 for(let [k,label] of Object.entries(names)){
  let row=document.createElement('label'),select=document.createElement('select')
  select.add(new Option('自动 · '+(meta.defaults[k]||'未匹配'),''));for(let id of meta.params)select.add(new Option(id,id))
  select.value=settings.map[k]||''
  select.onchange=()=>{if(select.value)settings.map[k]=select.value;else delete settings.map[k];update();modelInfo()}
  row.append(label,select);$('mapping').append(row)
 }
}
$('auto').onclick=()=>{settings.map={};if(meta)mapping();update();modelInfo()}
$('natural').onclick=()=>{state.fx=0;choose('express',0);send()}
const wearKeys=['hat','glasses','whiskers','pop','sock','shorts']
const wearNames=['圣诞帽','圆框眼镜','猫咪胡须','彩虹棒棒糖','丝袜头套','三角裤头巾']
const headwear=['hat','sock','shorts']
function wearLimits(key,field){
 if(field==='size')return key==='sock'?[95,105]:headwear.includes(key)?[85,120]:[70,130]
 const range=key==='sock'?9:key==='pop'?12:35
 return [-range,range]
}
function setWorn(key,on){
 if(on&&headwear.includes(key))for(const other of headwear)settings.wear[other].on=false
 settings.wear[key].on=on
}
const wearIcons=[
 '<path d="M10 23Q21 -4 36 7Q44 11 44 23Q38 14 33 15L37 25Z" fill="#df4052"/><path d="M7 22Q20 17 37 24L36 31Q22 24 6 29Z" fill="#fff7ee"/><circle cx="44" cy="24" r="4" fill="#fff7ee"/>',
 '<g fill="#e2edfc"><circle cx="14" cy="19" r="10"/><circle cx="38" cy="19" r="10"/></g><path d="M24 17Q26 15 28 17M4 16H1M48 16H51M9 18L13 14M33 18L37 14"/>',
 '<path d="M3 11L16 15M2 19L15 19M5 27L16 23M49 11L36 15M50 19L37 19M47 27L36 23M26 19Q26 25 20 24M26 19Q26 25 32 24" fill="none"/><path d="M22 14Q26 12 30 14L26 19Z" fill="#e28482"/>',
 '<g transform="translate(52 0) scale(-1 1)"><path d="M22 20L9 34" stroke-width="4"/><circle cx="30" cy="14" r="12" fill="#ff8b7b"/><path d="M19 14Q24 -1 35 6T35 22Q27 26 25 18T32 13" fill="none" stroke="#ffed87" stroke-width="3.5"/><path d="M21 13Q27 4 32 7T37 16" stroke="#69cce0" fill="none" stroke-width="3.5"/></g>',
 '<path d="M25 7Q11 -1 22 1L27 4L30 1Q36 0 30 8Q44 11 40 24Q27 43 12 24Q8 10 25 7" fill="#716378"/><g fill="#fff3dd"><ellipse cx="20" cy="19" rx="4" ry="2.7"/><ellipse cx="32" cy="19" rx="4" ry="2.7"/><ellipse cx="26" cy="27" rx="4" ry="2"/></g>',
 '<path d="M4 30H48L46 20Q34 19 30 6H22Q16 19 6 20Z" fill="#b2e6ef"/><path d="M4 31H48V25H4Z" fill="#fffcf0"/><path d="M14 19H38M19 14H33" stroke="#fff" stroke-width="3"/><circle cx="26" cy="18" r="4" fill="#ffda56"/>'
]
const wearSliders=[]
function wearDefaults(key,stored={}){
 const num=(k,d,min,max)=>Number.isFinite(stored?.[k])?clamp(stored[k],min,max):d
 return {on:stored?.on===true,x:num('x',0,...wearLimits(key,'x')),y:num('y',0,...wearLimits(key,'y')),size:num('size',100,...wearLimits(key,'size'))}
}
function showWear(){
 const enabled=!!meta?.wearable
 $('wearPanel').hidden=!enabled;$('takeOff').disabled=!enabled
 $('wearInfo').textContent=enabled?'':meta?'此模型缺少小扒菜的头部定位点。请选择小扒菜内置模型。':'正在读取角色…'
 const active=wearKeys.some(k=>settings.wear[k].on)
 $('wearTab').classList.toggle('active',enabled&&active)
 wearKeys.forEach((k,j)=>{
  const b=$('wearItems').children[j]
  b.setAttribute('aria-pressed',String(settings.wear[k].on))
  b.disabled=$('wearSelect').options[j].disabled=!meta?.wearMouth&&['pop','sock'].includes(k)
  b.title=b.disabled?'当前模型缺少嘴部定位点':wearNames[j]
 })
 if($('wearSelect').selectedOptions[0]?.disabled)$('wearSelect').value='hat'
 wearSliders.forEach(refresh=>refresh())
}
function changeWear(){
 showWear();state.wear=settings.wear
 if(location.port!=='17847')save(state.id,settings)
 send()
}
wearKeys.forEach((key,j)=>{
 const b=document.createElement('button')
 b.innerHTML='<svg aria-hidden="true" viewBox="0 0 52 36" stroke="#553a4c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+wearIcons[j]+'</svg>'+wearNames[j]
 b.onclick=()=>{
  const opt=settings.wear[key]
  setWorn(key,!opt.on);$('wearSelect').value=key;changeWear()
 }
 $('wearItems').append(b);$('wearSelect').add(new Option(wearNames[j],key))
})
for(const [field,title] of [['size','大小'],['x','左右位置'],['y','上下位置']]){
 const row=document.createElement('label');row.className='slider'
 row.innerHTML='<span>'+title+'</span><input type="range" step="1"><output></output>'
 const input=row.children[1],out=row.lastChild
 input.setAttribute('aria-label','饰品'+title)
 input.oninput=()=>{
  const opt=settings.wear[$('wearSelect').value]
  opt[field]=input.valueAsNumber;setWorn($('wearSelect').value,true);changeWear()
 }
 wearSliders.push(()=>{
  const k=$('wearSelect').value,v=settings.wear[k][field]
  const [lo,hi]=wearLimits(k,field)
  input.min=lo;input.max=hi;input.value=v;out.textContent=v+(field==='size'?'%':' px')
 })
 $('wearSliders').append(row)
}
$('wearSelect').onchange=showWear
$('wearReset').onclick=()=>{
 const k=$('wearSelect').value
 settings.wear[k]=wearDefaults(k,{on:settings.wear[k].on});changeWear()
}
$('takeOff').onclick=()=>{for(const k of wearKeys)settings.wear[k].on=false;changeWear()}
function selectModel(id){
 if(meta?.id===id&&state.id===id)return
 ext?.reset();state.revision=(state.revision||0)+1;state.id=id;state.fx=0;test(false);pitchTest(false);meta=null;$('toast').hidden=true
 const saved=read(id),fresh=!Object.keys(saved).length
 settings={...defaults,map:{},zoom:id==='shiro'?1:2,...saved}
 // v0.13.0: enhancement moved out of the core into an extension; drop leftover built-in keys from saves.
 for(const k of ['enhanceMode','enhanceSS','enhanceSR','enhanceSharpen','enhanceContrast','enhanceSaturation','enhanceFXAA','upscaleEngine','upQuality','upSharp','v120Migrated'])delete settings[k]
 settings.wear=Object.fromEntries(wearKeys.map(k=>[k,wearDefaults(k,settings.wear?.[k])]))
 showWear()
 $('models').value=id;$('express').replaceChildren();$('mapping').replaceChildren();$('modelInfo').textContent=''
 $('loading').hidden=false;$('loading').textContent='正在加载角色…';restore();update(false)
}
$('models').onchange=()=>selectModel($('models').value)
function modelInfo(){
 const info=meta;if(!info)return
 const m=settings.map.MouthOpenY||info.defaults.MouthOpenY
 $('modelInfo').textContent=info.params.length+' 个参数　·　'+info.names.length+' 个表情　·　'+(m?'口型 '+m:'未匹配开口参数')+(info.warn.length?'　'+info.warn.join('，'):'')
}
function ready(info){
 $('bodyControls').hidden=!info.params.includes('ParamReachX')
 meta=info
 if(!info.wearMouth){settings.wear.pop.on=false;settings.wear.sock.on=false}
 showWear();state.wear=info.wearable?settings.wear:null;send();pref.id=info.id;save('prefs',pref);$('loading').hidden=true
 $('express').replaceChildren()
 const zh={smile:'微笑',sad:'难过',angry:'生气',surprised:'惊讶',shy:'害羞',sleepy:'困倦',gloom:'低落',gloomy:'低落'}
 for(let n of ['自然',...info.names]){let btn=document.createElement('button');btn.textContent=zh[String(n).toLowerCase()]||n;$('express').append(btn)}
 group('express',state.fx,i=>{state.fx=i;send()})
 modelInfo()
 mapping()
 if(!settings.map.MouthOpenY&&!info.defaults.MouthOpenY)toast('未匹配开口参数。若模型自带口型，可在「模型」中手动指定。')
}
const swatches=[['#303b53','夜蓝'],['#e4e9ef','雾灰'],['#ffffff','白色'],['#17191e','墨黑'],['#f5dcd9','淡粉'],['#bddbdc','水蓝'],['#21db71','绿幕'],['','透明']]
for(let [color,title] of swatches){
 let b=document.createElement('button');b.title=title;b.setAttribute('aria-label',title)
 if(color)b.style.background=color;else b.className='check'
 b.onclick=()=>background(color);$('swatches').append(b)
}
function background(b){
 let rgb=/^#[0-9a-f]{6}$/i.test(b),img=/^[0-9a-f]{32}$/.test(b)
 if(!rgb&&!img)b=''
 pref.bg=b;save('prefs',pref)
 $('stage').className=b?'':'check';$('stage').style.background=rgb?b:img?'url("/asset/'+b+'/image.png") center / cover no-repeat':''
 $('decor').hidden=b!=='#303b53'
 const light=rgb&&[1,3,5].reduce((s,k,i)=>s+[.299,.587,.114][i]*parseInt(b.slice(k,k+2),16),0)>163
 document.querySelector('.brand').style.color=light||!b?'#303b53':'white'
 document.querySelector('.brand').style.textShadow=img?'0 1px 5px #10152399':'none'
 choose('swatches',swatches.findIndex(pair=>pair[0]===b))
 if(rgb)$('picker').value=b
 $('images').value=img?b:'';$('hex').textContent=rgb?b.toUpperCase():img?'图片背景':'透明'
 if(!b)$('sync').checked=false
 $('sync').disabled=!b
 state.bg=$('sync').checked?b:''
 state.bgColor=rgb?b:'#303b53'
 $('output').textContent=state.bg?'OBS 带背景输出':'OBS 透明输出'
 $('bgNote').textContent=state.bg?'当前背景将出现在直播画面。取消勾选即可恢复透明。':'OBS 只显示角色。棋盘格代表透明区域，背景同步每次启动默认关闭。'
 send()
}
$('sync').checked=false
$('sync').onchange=()=>background(pref.bg)
$('picker').oninput=()=>background($('picker').value)
$('images').onchange=()=>background($('images').value)
for(let [id,action] of [['import','model'],['image','image'],['folder','folder']])$(id).onclick=()=>host.postMessage(action)
host.addEventListener('message',({data})=>{
 if(data==='copied'){for(let id of ['copy','copy2']){$(id).textContent='已复制';setTimeout(()=>$(id).textContent='复制地址',1300)}}
 if(data.startsWith('viewers:')){let n=Number(data.split(':')[1]);$('obs').textContent=n?'输出已连接':'OBS 等待连接';$('obs').classList.toggle('ok',n>0)}
 if(data.startsWith('library:')){
  let {list,select,error}=JSON.parse(data.slice(8))
  if(error)toast(error)
  if(!list)return
  $('models').replaceChildren(new Option('小扒菜　·　内置模型','shiro'))
  $('images').replaceChildren(new Option('选择已导入的背景图',''))
  for(let item of list)$(item.kind==='model'?'models':'images').add(new Option(item.label,item.id))
  let target=list.find(i=>i.id===select)
  if(target?.kind==='model')selectModel(target.id)
  else if(state.id!=='shiro'&&!list.some(i=>i.id===state.id))selectModel('shiro')
  $('models').value=state.id
  if(target?.kind==='bg')background(target.id)
  else if(/^[0-9a-f]{32}$/.test(pref.bg)&&!list.some(i=>i.id===pref.bg))background('#303b53')
  else $('images').value=list.some(i=>i.id===pref.bg)?pref.bg:''
 }
})
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame.contentWindow)return
 let d=e.data
 if(d.ready&&d.ready.id===state.id)ready(d.ready)
 if(d.error&&(!d.id||d.id===state.id)){
  toast(d.error)
  if(state.id!=='shiro')selectModel(d.previous||'shiro')
  else $('loading').textContent=d.error
 }
 if(d.meter)meter(d)
 if(d.restyleSaved){const p=d.restyleSaved;toast(/^(导出|还没有)/.test(p)?p:'对比图已保存：'+p+'（已打开所在文件夹）')}
})
setTimeout(()=>{if(!$('loading').hidden)$('loading').textContent='请重启助手并检查图形加速'},18000)
function demo(enabled){
 state.shift=state.approach=0;$('shiftReadout').textContent='等待面捕';state.q={};state.mode=enabled?'demo':'idle'
 $('demo').textContent=enabled?'Ⅱ　停止':'▷　演示';$('demo').classList.toggle('on',enabled);send()
 status(enabled?'正在演示预设动作，摄像头未开启。':audio?'口型正跟随麦克风。开启面捕可同时跟踪头部和眼睛。':'开启面捕后正视镜头，自然闭嘴，保持一秒完成校准。')
}
$('demo').onclick=()=>{if(!stream)demo(state.mode!=='demo')}

const bars=['识别张嘴','模型开口','转脸 X','抬头 Y','侧倾 Z'].map((label,i)=>{
 let el=document.createElement('div');el.className='bar'
 el.innerHTML='<span>'+label+'</span><div class="track'+(i>1?' mid':'')+'"><i></i></div><strong>—</strong>'
 $('bars').append(el)
 return v=>{
  const fill=el.querySelector('i'),out=el.lastChild
  let x=Number.isFinite(v)?v:0
  out.textContent=v==null?'—':i<2?Math.round(x*100)+'%':Math.round(x)+'°'
  if(i===0)out.textContent=v==null?'—':(v*100).toFixed(v<.1?1:0)+'%'
  let f=i<2?clamp(x)*100:clamp(x/(i===2?23:i===3?Math.max(1,Math.abs(pitchRange()[x<0?0:1])):14),-1,1)*50
  fill.style.left=(i<2?0:50+Math.min(f,0))+'%';fill.style.width=Math.abs(f)+'%'
 }
})
$('bars').firstChild.title='相对自然闭嘴时的动作幅度。低于起动阈值时保持闭嘴。'
let lastReach=null
function meter(d){
 lastReach=d.reach
 if(d.resolution)$('resolution').textContent='预览内部画布　'+d.resolution+(settings.quality==='eco'?'　流畅模式关闭增强':'')
 let live=points&&neutral&&state.mode==='live',demo=state.mode==='demo'
 $('shiftReadout').textContent=!Number.isFinite(d.reach)?'模型无探头绑定':live||demo?
  '身体横移 '+Math.round(d.reach*100)+'%　前后 '+Math.round(d.approach*100)+'%':'等待面捕'
 let angles=testingPitch?d.angles:live?['AngleX','AngleY','AngleZ'].map(k=>state.q[k]):demo?d.angles:[null,null,null]
 ;[live?signal:null,d.mouth,...angles].forEach((x,i)=>bars[i](x))
 let [x,y,z]=angles,a=[]
 if(testingPitch)a.push(y>2?'测试 · 抬头':y< -2?'测试 · 低头':'测试 · 回正')
 else if(state.test)a.push('测试开口')
 else if(live||demo||audio){
  if((audio?d.mouth:live?state.q.MouthOpenY:d.mouth)>.045)a.push('张嘴')
  if(Math.abs(y)>3)a.push(y>0?'抬头':'低头')
  if(Math.abs(z)>3)a.push(z<0?'左倾':'右倾')
  if(Math.abs(x)>5)a.push('转脸')
  if(live?state.q.EyeLOpen<.25&&state.q.EyeROpen<.25:demo&&d.eye.every(e=>e<.25))a.push('闭眼')
 }
 let text=a.join(' · ')||(live?'正视 · 闭嘴':demo?'动作演示':audio?'麦克风 · 闭嘴':state.mode==='live'?(points?'校准中':'寻找人脸'):'等待面捕')
 $('motion').textContent=a.length>2?a.join(' '):text;$('motion').title=text
}
const pen=$('wire').getContext('2d')
let lastMesh=0
function drawMesh(force=false){
 const now=performance.now()
 if(!force&&(now-lastMesh<48||!pref.wire))return
 lastMesh=now
 $('tag').textContent=!pref.wire?'网格已隐藏':points?(neutral?'实时跟踪':'校准中'):state.mode==='live'?'寻找人脸':'待机示意'
 $('meshToggle').textContent=pref.wire?'网格开':'网格关'
 $('meshToggle').setAttribute('aria-pressed',String(pref.wire))
 pen.clearRect(0,0,360,290)
 if(!pref.wire||(!points&&state.mode==='live'))return
 let data=points||neutralMesh
 let xs=data.map(p=>p.x*(points?video.videoWidth/video.videoHeight:1)),ys=data.map(p=>p.y)
 const minX=Math.min(...xs),minY=Math.min(...ys),w=Math.max(...xs)-minX,h=Math.max(...ys)-minY
 let s=Math.min(310/w,251/h)
 const X=xs.map(x=>180+(x-minX-w/2)*s*(points&&settings.mirror?-1:1)),Y=ys.map(y=>141+(y-minY-h/2)*s)
 function lines(edges,color,width){
  pen.strokeStyle=color;pen.lineWidth=width;pen.beginPath()
  for(const {start:a,end:b} of edges){pen.moveTo(X[a],Y[a]);pen.lineTo(X[b],Y[b])}
  pen.stroke()
 }
 lines(F.FACE_LANDMARKS_TESSELATION,points?'#89c8ef60':'#8ab5d44a',.88)
 lines(F.FACE_LANDMARKS_CONTOURS,points?'#b4e7fe':'#9fc4de',1.7)
 if(points)lines(F.FACE_LANDMARKS_LIPS,signal>settings.threshold?'#ffaaa3':'#dff7ff',2.4)
}
$('meshToggle').onclick=()=>{pref.wire=!pref.wire;save('prefs',pref);drawMesh(true)}
function clearMesh(){points=null;signal=null;drawMesh(true)}

// Device IDs stay in this WebView's local profile, never in the OBS state.
const picks=read('inputs')
const inputSelectors=[['device','videoinput','摄像头'],['audioDevices','audioinput','麦克风']]
const cameraType=name=>/virtual|obs |oculus|meta quest|虚拟|snap camera/i.test(name)?'虚拟':/infrared|\bIR\b|红外/i.test(name)?'红外':''
let refreshNo=0
function describeInput(id){
 const sel=$(id)
 sel.title=sel.selectedOptions[0]?.text||''
 const t=id==='device'?stream?.getVideoTracks()[0]:audio?.stream?.getAudioTracks()[0]
 if(t?.label)sel.title='使用中 · '+t.label
 sel.closest('label').classList.toggle('inuse',!!t)
}
function populate(id,kind,title,all){
 const sel=$(id),isVideo=id==='device'
 const entries=all.filter(d=>d.kind===kind&&d.deviceId&&!['default','communications'].includes(d.deviceId))
 const actual=(isVideo?stream?.getVideoTracks()[0]:audio?.stream?.getAudioTracks()[0])
 const defaultName=all.find(d=>d.kind===kind&&d.deviceId==='default')?.label
 const active=actual?.label
 const def=active||defaultName?.replace(/^(Default|默认)\s*[-–]\s*/i,'')
 sel.replaceChildren(new Option(def?'默认 · '+def:'系统默认',''))
 const saved=picks[id]
 let selected=saved?.id||''
 if(isVideo&&!saved&&entries.length&&!actual){
  const hd=entries.find(d=>/HD Webcam/i.test(d.label)&&!cameraType(d.label))
  if(hd){picks[id]={id:hd.deviceId,name:hd.label};selected=hd.deviceId}
 }
 if(selected&&!entries.some(d=>d.deviceId===selected)){
  const same=entries.filter(d=>saved?.name&&saved.name===d.label)
  if(same.length===1){selected=same[0].deviceId;saved.id=selected;save('inputs',picks)}
  else sel.add(new Option((entries.length?'未连接 · ':'上次 · ')+(saved?.name||title),selected))
 }
 entries.forEach((d,i)=>{
  const tag=isVideo?cameraType(d.label):''
  sel.add(new Option((tag?'['+tag+'] ':'')+(d.label||title+' '+(i+1)),d.deviceId))
 })
 if(!entries.length||!entries.some(d=>d.label))sel.add(new Option('授权显示'+title+'列表…','@permission'))
 sel.value=selected
 sel.dataset.count=String(entries.length)
 describeInput(id)
}
async function devices(report=false){
 const generation=++refreshNo
 try{
  const all=await navigator.mediaDevices.enumerateDevices()
  if(generation!==refreshNo)return
  for(const row of inputSelectors)populate(...row,all)
  if(report===true)toast('设备列表已刷新。首次使用可在下拉框中选择「授权显示」。')
 }catch{if(report===true)toast('获取设备列表失败，请检查系统权限。')}
}
$('refreshInputs').onclick=()=>devices(true)
navigator.mediaDevices?.addEventListener('devicechange',()=>devices())
host.addEventListener('message',({data})=>{
 if(typeof data==='string'&&data.startsWith('devices:')){
  devices()
  toast(data.slice(8))
 }
})
for(const [id,kind,label] of inputSelectors){
 const el=$(id)
 el.onchange=async()=>{
  if(el.value==='@permission'){
   el.value=picks[id]?.id||''
   host.postMessage('permission:'+kind)
   return
  }
  const name=el.selectedOptions[0]?.text.replace(/^\[(虚拟|红外)\] /,'')||''
  picks[id]={id:el.value,name:el.value?name:''}
  save('inputs',picks)
  describeInput(id)
  if(id==='device'){
   if(stream){end();await startCamera()}
   else status(cameraType(name)==='虚拟'?'已选择虚拟摄像头，请先启动对应的视频输出。':cameraType(name)==='红外'?'红外镜头可能无法面捕，建议选择普通彩色摄像头。':'摄像头已选择，点「开启面捕」开始。')
  }else if(audio){stopMic();await toggleMic()}
  else micStatus('已选择麦克风，点「开启麦克风」开始。')
 }
}
$('inputHelp').onclick=()=>$('inputGuide').showModal()
$('closeInputHelp').onclick=()=>$('inputGuide').close()
for(const k of ['camera','microphone'])$('privacy-'+k).onclick=()=>host.postMessage('privacy:'+k)
function inputFailure(err,cam){
 const label=cam?'摄像头':'麦克风'
 const sel=$(cam?'device':'audioDevices')
 const name=sel.selectedOptions[0]?.text||label
 const type=cam?cameraType(name):''
 let msg
 switch(err?.name){
  case 'NotAllowedError':case 'SecurityError':msg=label+'权限未获允许，请在「设备帮助」中检查隐私设置。';break
  case 'NotFoundError':case 'OverconstrainedError':msg='所选'+label+'不可用，请刷新列表后重新选择。';break
  case 'NotReadableError':case 'AbortError':
   msg=type==='虚拟'?'虚拟摄像头无画面，请启动其输出或改选实体镜头。':
       type==='红外'?'红外镜头无法读取，请改选普通彩色摄像头。':
       label+'读取失败，可能是设备占用或驱动异常，请换设备重试。'
   break
  default:msg=label+'启动失败，请检查设备和权限。'
 }
 $('inputDetail').textContent=name+' · '+(err?.name||'Error')+(err?.message?' · '+err.message:'')
 return msg
}

async function load(){
 if(tracker)return tracker
 const {FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(location.origin+'/vision')
 tracker=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:location.origin+'/vision/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true})
 return tracker
}
function reset(){clearMesh();neutral=null;calibration=[];lastFace=performance.now();state.shift=state.approach=0;$('shiftReadout').textContent='等待面捕';state.q={};send();status('正视镜头，保持双眼睁开、嘴巴自然闭合，等待校准。')}
$('cal').onclick=reset
function end(message){
 stopped++;let s=stream;stream=null;s?.getTracks().forEach(t=>t.stop());video.srcObject=null
 busy=false;$('camera').disabled=false;$('camera').classList.remove('on');$('camera').querySelector('span').textContent='开启面捕'
 $('cal').disabled=true;$('device').disabled=false;$('demo').disabled=false
 state.mode='idle';state.shift=state.approach=0;$('shiftReadout').textContent='等待面捕';state.q={};clearMesh();send();describeInput('device');status(message||(audio?'已停止面捕。口型仍跟随麦克风。':'已停止面捕。角色正在待机。'))
}
function cameraError(e,stage){
 if(stage==='tracker'||stage==='play'){
  $('inputDetail').textContent=(stage==='tracker'?'面捕引擎':'视频预览')+' · '+e.name+' · '+e.message
  end(stage==='tracker'?'本地面捕引擎启动或跟踪失败，详情见设备帮助。':'已连接摄像头，但无法播放画面，请更换设备。')
 }else end(inputFailure(e,true))
 devices()
}
$('camera').onclick=()=>stream?end():startCamera()
async function startCamera(){
 if(busy||stream)return
 demo(false)
 const session=++stopped,id=$('device').value
 let stage='capture'
 busy=true;$('camera').disabled=true;$('device').disabled=true;$('demo').disabled=true
 try{
  status('正在连接摄像头，首次使用请允许访问。')
  const exact=id?{deviceId:{exact:id}}:{}
  const capture=constraints=>navigator.mediaDevices.getUserMedia({audio:false,video:constraints})
  let media
  try{media=await capture({...exact,width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}})}
  catch(error){
   if(!['NotReadableError','AbortError','OverconstrainedError'].includes(error.name))throw error
   status('正在用同一摄像头的默认规格重试…')
   await new Promise(resolve=>setTimeout(resolve,350))
   if(session!==stopped)return
   media=await capture(id?exact:true)
  }
  if(session!==stopped){media.getTracks().forEach(t=>t.stop());return}
  stream=media
  const track=stream.getVideoTracks()[0]
  track.onended=()=>{if(session===stopped){end('摄像头已断开，请刷新后重选。');devices()}}
  $('camera').querySelector('span').textContent='停止面捕'
  $('camera').classList.add('on');$('camera').disabled=false
  stage='play'
  video.srcObject=stream;await video.play()
  if(session!==stopped)return
  devices()
  status('正在加载本地人脸识别模型…')
  stage='tracker';await load()
  if(session!==stopped)return
  state.mode='live';busy=false;$('device').disabled=false;$('cal').disabled=false;lastVideo=-1;reset();processFrame(session)
 }catch(e){if(session===stopped)cameraError(e,stage)}
}
function processFrame(session){
 if(session!==stopped)return
 try{
 let now=performance.now()
 if(video.readyState>=2&&lastVideo!==video.currentTime){
  lastVideo=video.currentTime
  const data=tracker.detectForVideo(video,now)
  if(data.faceBlendshapes.length&&data.facialTransformationMatrixes.length)trackPose(data,now)
 }
 if(now-lastFace>450){
  if(points)clearMesh();if(!neutral)calibration=[]
  status('未检测到人脸。请正对镜头并检查光线，角色暂时待机。')
  if(Object.keys(state.q).length){state.shift=state.approach=0;$('shiftReadout').textContent='等待面捕';state.q={};send()}
 }
 setTimeout(()=>processFrame(session),Math.max(6,34-(performance.now()-now)))
 }catch(e){if(session===stopped)cameraError(e,'tracker')}
}

const limit=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v))
function trackPose(data,now){
 const s=Object.fromEntries(data.faceBlendshapes[0].categories.map(x=>[x.categoryName,x.score]))
 let m=data.facialTransformationMatrixes[0].data,rad=180/Math.PI
 const p=data.faceLandmarks[0];if(!p)return
 const dist=(a,b)=>Math.hypot((p[a].x-p[b].x)*video.videoWidth,(p[a].y-p[b].y)*video.videoHeight)
 // Temple midpoint follows translation better than the tip of the nose during yaw.
 const centre=(p[234].x+p[454].x)*.5
 const depth=Math.abs(m[14])
 let raw={centre,depth,width:Math.max(.04,Math.abs(p[234].x-p[454].x)),height:dist(10,152),gap:dist(13,14)/Math.max(1,dist(61,291)),x:Math.atan2(m[8],m[10])*rad,y:Math.asin(limit(m[9]))*rad,z:Math.atan2(m[1],m[0])*rad,
 l:s.eyeBlinkLeft,r:s.eyeBlinkRight,jaw:s.jawOpen,smile:(s.mouthSmileLeft+s.mouthSmileRight-s.mouthFrownLeft-s.mouthFrownRight)/2,
 bx:(s.eyeLookInLeft+s.eyeLookOutRight-s.eyeLookOutLeft-s.eyeLookInRight)/2,by:(s.eyeLookUpRight+s.eyeLookUpLeft-s.eyeLookDownRight-s.eyeLookDownLeft)/2,
 bl:s.browOuterUpLeft+.5*s.browInnerUp-s.browDownLeft,br:s.browOuterUpRight+.5*s.browInnerUp-s.browDownRight}
 if(!Object.values(raw).every(Number.isFinite))return
 lastFace=now;points=p
 if(!neutral){
  drawMesh();if(raw.l>.48||raw.r>.48||raw.jaw>.3||raw.gap>.2){status('校准时请睁眼，放松嘴巴，保持自然闭合。');return}
  calibration.push(raw)
  if(calibration.length<18){status('正在校准　'+Math.round(100*calibration.length/18)+'%　请保持自然表情');return}
  neutral=Object.fromEntries(Object.keys(raw).map(k=>[k,calibration.map(x=>x[k]).sort((a,b)=>a-b)[9]]))
 }
 const d=k=>raw[k]-neutral[k],mir=$('mirror').checked?-1:1
 const blink=k=>1-limit(settings.blink*(d(k)-.04)/Math.max(.28,.59-neutral[k]*.68),0,1)
 let L=mir===1?'l':'r',R=L==='l'?'r':'l'
 const axis=(k,v,max)=>limit((settings['rev'+k]?-1:1)*v*settings[k],-max,max)
 signal=clamp(Math.max(d('jaw'),d('gap')*.7))
 const opening=clamp((signal-settings.threshold)*settings.gain)**.78
 const dead=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d)
 state.shift=limit(mir*dead(d('centre')/neutral.width,.03)*2.1)
 const scale=neutral.depth>1&&raw.depth>1?neutral.depth/raw.depth:raw.height/Math.max(1,neutral.height)
 state.approach=limit(dead(scale-1,.025)*3.85)
 const pitch=axis('Y',d('y'),40)
 state.q={AngleX:axis('X',mir*d('x'),23),AngleY:clamp(pitch*(pitch>=0?settings.up:settings.down),...pitchRange()),AngleZ:axis('Z',mir*d('z'),14),
 EyeLOpen:blink(L),EyeROpen:blink(R),MouthOpenY:opening,MouthForm:limit(d('smile')*2.5),
 EyeBallX:limit(-mir*d('bx')*2.3),EyeBallY:limit(d('by')*2.2),BrowLY:limit(d('b'+L)*1.75),BrowRY:limit(d('b'+R)*1.75)}
 drawMesh();status('正在跟随你的动作。位置改变时，正视镜头再点「重新校准」。')
 send()
}
addEventListener('pagehide',()=>{stopped++;stream?.getTracks().forEach(track=>track.stop());tracker?.close()})

// The capture stream has no speaker or recording connection. Only a normalized mouth value goes to the renderer.
const voiceDefaults={mix:'both',floor:-48,boost:1,decay:100}
let voice={...voiceDefaults,...read('audio')},audio=null,request=0,noise=null
function control(parent,k,name,min,max,step,fmt,obj,get,oninput){
 const wrap=document.createElement('label')
 wrap.className='slider'
 wrap.innerHTML='<span></span><input type="range"><output></output>'
 const [text,input,out]=wrap.children;text.textContent=name
 Object.assign(input,{min,max,step,id:k})
 input.setAttribute('aria-label',name)
 const refresh=()=>{input.value=obj[k];out.textContent=fmt(obj[k])}
 input.oninput=()=>{obj[k]=input.valueAsNumber;refresh();oninput()}
 $(parent).append(wrap);get.push(refresh);refresh()
}
const voiceControls=[]
function voiceRead(){
 voiceControls.forEach(f=>f());$('mix').value=voice.mix
 $('gateMark').style.left=clamp((voice.floor+75)/75)*100+'%'
}
function voiceUpdate(){voiceRead();save('audio',voice);state.voiceOnly=voice.mix==='voice';send()}
control('voicectl','floor','噪声门限',-70,-18,1,v=>v+' dB',voice,voiceControls,voiceUpdate)
control('voicectl','boost','开口灵敏度',.2,3,.05,v=>v.toFixed(2)+'×',voice,voiceControls,voiceUpdate)
control('voicectl','decay','闭嘴缓冲',30,260,10,v=>v+' ms',voice,voiceControls,voiceUpdate)
voiceRead()
$('mix').onchange=()=>{voice.mix=$('mix').value;voiceUpdate()}
$('audioReset').onclick=()=>{Object.assign(voice,voiceDefaults);voiceUpdate()}
function micStatus(t){$('audioStatus').textContent=t}
function setMic(on){
 $('micPower').textContent=on?'关闭麦克风':'开启麦克风';$('micPower').classList.toggle('on',on)
 $('micQuick').classList.toggle('on',on);$('micQuick').querySelector('span').textContent=on?'麦克风开':'麦克风'
 $('audioTab').classList.toggle('active',on)
 $('audioDevices').disabled=false;$('noise').disabled=!on
 for(let k of ['micPower','micQuick']){$(k).disabled=false;$(k).setAttribute('aria-pressed',String(on))}
}

function releaseSound(a){if(!a)return;clearInterval(a.tick);a.stream?.getTracks().forEach(t=>t.stop());a.ctx?.close().catch(()=>{})}
function stopMic(reason){
 request++;releaseSound(audio);audio=null;noise=null
 state.voice=null;delete state.beat;delete state.voiceOnly
 $('volume').style.width='0';$('db').textContent='— dB';$('noise').textContent='测量环境底噪'
 setMic(false);describeInput('audioDevices');if(!stream&&state.mode!=='demo')status('开启面捕后正视镜头，自然闭嘴，保持一秒完成校准。');micStatus(reason||'麦克风已关闭。开启面捕时，嘴部继续跟随摄像头。');send()
}
$('noise').onclick=()=>{
 if(!audio)return
 noise={since:performance.now(),db:[]}
 $('noise').textContent='正在测量…';$('noise').disabled=true
 micStatus('请安静两秒，让麦克风测量周围的声音。')
}
function levels(a){
 if(a!==audio)return
 const now=performance.now()
 a.node.getFloatTimeDomainData(a.samples)
 let sum=0;for(const v of a.samples)sum+=v*v
 let db=clamp(10*Math.log10(sum/a.samples.length+1e-10),-90,0)
 $('volume').style.width=clamp((db+75)/75)*100+'%';$('db').textContent=Math.round(db)+' dB'
 if(noise){
  noise.db.push(db)
  if(now-noise.since>=2000){
   let baseline=noise.db.sort((x,y)=>x-y)[Math.floor(noise.db.length*.9)]
   if(baseline < -82||baseline > -28)micStatus(baseline < -82?'输入几乎无声，请检查设备静音状态。原门限已保留。':'环境声音较大，请安静后重试。原门限已保留。')
   else{voice.floor=clamp(Math.round(baseline)+7,-70,-18);voiceUpdate();micStatus('已设置门限 '+voice.floor+' dB。请正常说话，观察模型开口。')}
   noise=null;$('noise').textContent='测量环境底噪';$('noise').disabled=false
  }
 }
 const raw=clamp((db-voice.floor)/Math.max(15,-14-voice.floor))
 const target=noise?0:clamp(raw**1.25*voice.boost)
 const dt=clamp(now-a.last,1,180);a.last=now
 a.open+=(target-a.open)*(1-Math.exp(-dt/(target>a.open?24:voice.decay*.56)))
 state.voice=a.open<.012?0:Math.round(1000*a.open)/1000
 state.voiceOnly=voice.mix==='voice';state.beat=Math.floor(now/500);send()
}
async function toggleMic(){
 if(audio){stopMic();return}
 const token=++request,dev=$('audioDevices').value
 $('audioDevices').disabled=$('micPower').disabled=$('micQuick').disabled=true
 micStatus('请选择允许使用麦克风。声音仅用于本地计算口型。')
 let a={open:0}
 try{
  a.ctx=new AudioContext({latencyHint:'interactive'});const ready=a.ctx.resume().catch(()=>{})
  a.stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:false,...(dev?{deviceId:{exact:dev}}:{})}})
  if(token!==request){releaseSound(a);return}
  await ready
  if(a.ctx.state!=='running')await a.ctx.resume()
  a.source=a.ctx.createMediaStreamSource(a.stream);a.node=a.ctx.createAnalyser();a.node.fftSize=2048
  a.source.connect(a.node);a.samples=new Float32Array(a.node.fftSize)
  const track=a.stream.getAudioTracks()[0]
  track.onended=()=>{if(a===audio){stopMic('麦克风已断开，请重新选择设备。');toast('麦克风已断开，请重新选择设备。');devices()}}
  track.onmute=()=>{if(a===audio)micStatus('输入已静音，请检查麦克风。')}
  track.onunmute=()=>{if(a===audio)micStatus('麦克风已恢复。')}
  audio=a;a.last=performance.now();setMic(true);devices()
  if(state.mode==='demo')demo(false)
  if(!stream)status('口型正跟随麦克风。开启面捕可以同时跟踪头部和眼睛。')
  micStatus('麦克风正在工作。说话时观察输入音量和上方的模型开口。')
  a.tick=setInterval(()=>levels(a),33);levels(a)
 }catch(error){
  releaseSound(a)
  if(token===request){
   const msg=inputFailure(error,false)
   stopMic(msg);devices();toast(msg)
  }
 }
}
$('micPower').onclick=toggleMic
$('micQuick').onclick=()=>{if(!audio)$('audioTab').click();toggleMic()}
$('resetAccess').onclick=()=>{
 if(audio||stream||busy||$('micQuick').disabled){toast('请先关闭面捕和麦克风');$('inputGuide').close();return}
 $('inputGuide').close();host.postMessage('reset-input-access')
}
addEventListener('pagehide',()=>{request++;releaseSound(audio)})
const desk={height:480,top:true,...read('float'),through:false,on:false}
let surface=null,painted=0,waiting=false
const off=document.createElement('canvas'),ctx=off.getContext('2d',{willReadFrequently:true}),deskControls=[]
function drop(){
 if(surface){host.releaseBuffer(surface.buffer);surface=null}
 waiting=false
}
function deskUi(){
 $('floatPower').textContent=desk.on?'关闭悬浮窗':'显示角色'
 $('floatPower').classList.toggle('on',desk.on);$('floatQuick').classList.toggle('on',desk.on)
 $('floatQuick').setAttribute('aria-pressed',String(desk.on));$('deskTab').classList.toggle('active',desk.on)
 $('floatStatus').textContent=desk.on?(desk.through?'已开启鼠标穿透。取消下方勾选即可恢复拖动。':'悬浮窗已开启，跟随左侧构图。拖动角色可以移动，滚轮可缩放。'):'只在桌面显示角色，跟随左侧构图。即使预览和 OBS 有背景，悬浮窗也保持透明。'
 $('topmost').checked=desk.top;$('passthrough').checked=desk.through;deskControls.forEach(f=>f())
}
function updateDesk(reset=false){
 save('float',{height:desk.height,top:desk.top})
 deskUi()
 if(!desk.on)drop()
 host.postMessage('desktop:'+JSON.stringify({...desk,reset}))
}
control('deskctl','height','角色窗口高度',180,1100,10,v=>v+' px',desk,deskControls,()=>updateDesk())
$('topmost').onchange=()=>{desk.top=$('topmost').checked;updateDesk()}
$('passthrough').onchange=()=>{desk.through=$('passthrough').checked;updateDesk()}
$('deskCenter').onclick=()=>{desk.on=true;desk.through=false;desk.height=480;updateDesk(true)}
$('floatPower').onclick=()=>{desk.on=!desk.on;updateDesk()}
$('floatQuick').onclick=()=>{$('deskTab').click();$('floatPower').click()}
host.addEventListener('sharedbufferreceived',e=>{
 const buffer=e.getBuffer()
 if(!desk.on||!e.additionalData?.desk){host.releaseBuffer(buffer);return}
 drop();surface={ticket:e.additionalData.desk,buffer,pixels:new Uint8ClampedArray(buffer)}
})
host.addEventListener('message',({data})=>{
 if(!data.startsWith('desktop:'))return
 let action=data.slice(8)
 if(surface&&action==='ack:'+surface.ticket)waiting=false
 else if(action==='failed'){drop();desk.on=false;deskUi();toast('创建悬浮窗失败，请关闭后重试。')}
 else if(action==='panel')$('deskTab').click()
 else if(action==='up'||action==='down'){desk.height=clamp(desk.height+(action==='up'?40:-40),180,1100);updateDesk()}
})
// Copy only the model canvas into shared memory before Chromium releases its WebGL back buffer.
window.desktopFrame=(canvas,ms)=>{
 if(!desk.on||!surface||waiting||ms-painted<32)return
 try{
  let h=desk.height,w=Math.round(h*canvas.width/canvas.height)
  if(w>1440){h=Math.max(1,Math.round(h*1440/w));w=1440}
  if(off.width!==w||off.height!==h){off.width=w;off.height=h;ctx.imageSmoothingQuality='high'}
  ctx.clearRect(0,0,w,h);ctx.drawImage(canvas,0,0,w,h)
  surface.pixels.set(ctx.getImageData(0,0,w,h).data)
  waiting=true;painted=ms
  host.postMessage(['deskFrame',surface.ticket,w,h].join(':'))
 }catch{desk.on=false;updateDesk();toast('悬浮窗绘制异常，请重试。')}
}
deskUi()
addEventListener('pagehide',()=>{if(desk.on){desk.on=false;updateDesk()}})

selectModel(pref.id);background(pref.bg);clearMesh();devices();host.postMessage('list')
window.runDiagnostics=async()=>{
 let log=x=>host.postMessage('verify:'+x)
 try{
  let can=document.querySelector('iframe').contentDocument.querySelector('canvas')
  log('render '+can.dataset.ready+' '+can.width+'x'+can.height)
  const model=await load(),c=document.createElement('canvas');c.width=320;c.height=240
  c.getContext('2d').fillRect(0,0,320,240)
  log('detector on blank '+model.detectForVideo(c,performance.now()).faceLandmarks.length)
  const frame=document.querySelector('iframe').contentWindow
  log('alpha result '+JSON.stringify(frame.testAlpha()))
  log('bounds '+[innerWidth,innerHeight,document.querySelector('main').scrollHeight,document.querySelector('main').clientHeight])
  log('controls '+JSON.stringify(state))
 }catch(e){log('error '+e.message)}
}
// ---- v1.0.0: extension UI customization (studio.ui) ----
// Rebuild the top tool strip from the original 3 buttons plus patches from running extensions.
// "openExtensions" is always kept visible so an extension can never lock the user out.
let uiBase=null
function setLabel(el,text){
 const svg=el.querySelector('svg');el.textContent=text;if(svg)el.prepend(svg)
}
function applyUi(patches){
 const bar=$('topTools');if(!bar)return
 if(!uiBase)uiBase=['openExtensions','goBg'].map(id=>{
  const el=$(id);return el&&{id,el,label:el.textContent.trim(),title:el.title||''}
 }).filter(Boolean)
 for(const b of uiBase){setLabel(b.el,b.label);b.el.title=b.title;b.el.hidden=false}
 bar.querySelectorAll('button.ext-ui-btn').forEach(el=>el.remove())
 const hidden=new Set(),rename={},order=[],adds=[]
 const topIds=uiBase.map(b=>b.id)
 for(const {id,name,ui,settings} of patches||[]){
  const sv=settings||{}
  for(const h of ui.hide||[])hidden.add(h)
  for(const [k,v] of Object.entries(ui.rename||{}))rename[k]=v
  for(const o of ui.order||[])if(!order.includes(o))order.push(o)
  for(const b of ui.buttons||[]){
   // v0.13.0: plugin settings may drive its own top-bar buttons (hide/rename/move) — generic for every studio.ui extension.
   const raw=sv[b.showSetting]
   if(b.showSetting&&(raw===false||raw==='false'))continue
   let label=b.label
   if(b.labelSetting&&typeof sv[b.labelSetting]==='string'&&sv[b.labelSetting].trim())label=Array.from(sv[b.labelSetting].trim()).slice(0,14).join('')
   let after=b.after||null
   if(b.afterSetting&&topIds.includes(sv[b.afterSetting]))after=sv[b.afterSetting]
   adds.push({...b,label,after,extId:id})
  }
 }
 const seq=[...order,...uiBase.map(b=>b.id)].filter((x,i,a)=>a.indexOf(x)===i)
 const final=[...seq.filter(x=>x!=='openExtensions'),'openExtensions']
 const mkAdd=b=>{
  const el=document.createElement('button');el.className='ext-ui-btn'
  el.textContent=b.label;el.title=b.title||b.label
  el.dataset.extId=b.extId;el.dataset.extCmd=b.command
  el.onclick=()=>window.ShiroExtensions?.runCommand?.(b.extId,b.command)
  return el
 }
 let anchor=null
 for(const id of final){
  const base=uiBase.find(b=>b.id===id);if(!base)continue
  base.el.hidden=hidden.has(id)
  if(rename[id])setLabel(base.el,rename[id])
  anchor?.after(base.el)
  anchor=base.el
  for(const b of adds.filter(x=>x.after===id)){const el=mkAdd(b);anchor.after(el);anchor=el}
 }
 for(const b of adds.filter(x=>!x.after)){const el=mkAdd(b);anchor?.after(el);anchor=el}
}

ext?.connect({
 host:'studio',toast,revision:()=>state.revision,applyUi,
 context:()=>({mode:state.mode,pose:state.mode==='live'?state.q:{},expressions:['自然',...(meta?.names||[])],expression:state.fx}),
 apply(m){
  let note=''
  if(m.expression!=null){
   const n=m.expression
   if(!Number.isInteger(n)||n<0||!$('express').children[n])throw Error('当前模型没有该表情。')
   $('express').children[n].click()
   note+='已切换表情。'
  }
  if(m.render!==undefined)note+='已更新画面增强参数。'
  return note||undefined
 }
})

// Optional --verify --motion. Only the synthetic demo canvas is recorded.
window.recordMotion=async()=>{
 if(stream||audio||state.mode==='live'||location.port!=='17847')return
 const wait=ms=>new Promise(done=>setTimeout(done,ms)),log=x=>host.postMessage('verify:'+x)
 const before=structuredClone(settings)
 try{
  const draw=frame.contentWindow,source=frame.contentDocument.querySelector('canvas')
  if(!meta.wearable)throw Error('missing head anchors')
  $('wearTab').click();$('takeOff').click()
  settings.zoom=0;settings.scale=1;settings.quality='qhd';restore();update(false)
  const sheet=document.createElement('canvas');sheet.width=1840;sheet.height=495
  const ink=sheet.getContext('2d')
  const poses=[[0,0,0,[]],[0,0,0,[4,5]],[14,8,9,[1,3,4,5]],[-12,-5,-8,[5]],[-22,20,-13,[5,3]],[23,-20,14,[5]],[23,20,14,[5,1]],[-23,-20,-14,[5,3]]]
  for(const [j,[x,y,z,keys]] of poses.entries()){
   state.mode='live';state.q={AngleX:x,AngleY:y,AngleZ:z,MouthOpenY:j===3?.55:0,MouthForm:.6,EyeLOpen:1,EyeROpen:j===2?0:1}
   $('takeOff').click()
   for(const key of keys)$('wearItems').children[key].click()
   if(headwear.filter(k=>state.wear[k].on).length>1)throw Error('headwear conflict')
   await wait(710)
   const alpha=draw.testAlpha(keys.includes(5))
   // At extreme tilt a shoulder can enter the bottom of the close-up.
   // testAlpha also checks every pixel against the same pose without cloth.
   log('pose '+j+' corners '+alpha.corners+' error '+alpha.err)
   if(alpha.err||alpha.corners.slice(2).some(x=>x!==0))throw Error('accessory alpha')
   draw.redrawDemo()
   if(j===4)host.postMessage('wearSheet:'+sheet.toDataURL().split(',')[1])
   const w=source.width/source.height*sheet.height
   ink.save();ink.translate(460*(j%4),0);ink.beginPath();ink.rect(0,0,460,495);ink.clip()
   ink.fillStyle=['#644457','#644457','#363954','#243249'][j%4];ink.fillRect(0,0,460,495)
   ink.drawImage(source,230-w/2,0,w,495);ink.restore()
  }
  log('PASS headband kept original silhouette in 7 poses')
  host.postMessage('wearSweep:'+sheet.toDataURL().split(',')[1])
  // Use the live IPC / renderer path without opening capture devices.
  state.mode='live'
  for(const [z,x] of [[10,0],[0,-.6]]){
   state.q={AngleX:0,AngleY:0,AngleZ:z,MouthOpenY:0}
   state.shift=x
   send();await wait(900)
   log('live pose '+z+' '+x+' reach '+lastReach)
   if(!(z?lastReach>.28:lastReach<-.54))throw Error('body follow failed')
  }
  demo(false)
  for(const quality of ['eco','qhd','uhd','custom','standard']){
   settings.quality=quality;restore();update(false);await wait(380)
   log(quality+' '+source.width+'x'+source.height+' '+JSON.stringify(draw.testAlpha()))
  }
  settings.zoom=2;settings.scale=1.045;settings.quality='qhd';restore();update(false);await wait(750)
  const c=document.createElement('canvas');c.width=1440;c.height=1080
  const pen=c.getContext('2d',{alpha:false})
  const type=['video/mp4;codecs=avc1.42002a','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
  const rec=new MediaRecorder(c.captureStream(30),{mimeType:type,videoBitsPerSecond:13000000}),chunks=[]
  const done=new Promise(resolve=>rec.onstop=resolve)
  rec.ondataavailable=e=>chunks.push(e.data)
  rec.start();demo(true)
  let segment=-1
  const start=performance.now()
  while(performance.now()-start<12000){
   await new Promise(requestAnimationFrame)
   const part=Math.floor((performance.now()-start)/4000)
   if(part!==segment){
    segment=part;$('takeOff').click()
    for(const k of ([[5],[5,3],[5,1,3]][part]||[5,1,3]))$('wearItems').children[k].click()
   }
   // Fixed framing keeps head-to-body proportions comparable throughout the take.
   const h=1080,w=source.width/source.height*h
   draw.redrawDemo()
   pen.fillStyle='#303b53';pen.fillRect(0,0,c.width,h)
   pen.drawImage(source,265-w*.5,0,w,h)
   pen.fillStyle='#485572';pen.fillRect(529,36,2,h-72)
   pen.drawImage(source,980-w*.825,-5,1.65*w,1.65*h)
  }
  rec.stop();await done
  const blob=new Blob(chunks,{type})
  const video=document.createElement('video'),url=URL.createObjectURL(blob)
  video.muted=true;video.src=url
  await new Promise((yes,no)=>{video.onloadeddata=yes;video.onerror=no})
  log('clip '+type+' '+video.videoWidth+'x'+video.videoHeight+' bytes '+blob.size)
  URL.revokeObjectURL(url)
  const reader=new FileReader()
  reader.onload=()=>host.postMessage('motionClip:'+(type.includes('mp4')?'mp4':'webm')+':'+reader.result.split(',')[1])
  reader.readAsDataURL(blob)
 }catch(e){log('motion error '+String(e))}
 finally{settings=before;demo(false);restore();update(false)}
}
