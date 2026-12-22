'use strict'
window.ShiroExtensions=(()=>{
 const bridge=window.chrome?.webview
 if(!bridge)return null
 const root=document.createElement('div')
 document.body.append(root)
 const dom=root.attachShadow({mode:'open'})
 dom.innerHTML=`<style>
 *{box-sizing:border-box}dialog{width:min(752px,92vw);height:min(760px,90vh);max-width:none;max-height:none;min-width:0;margin:auto;border:1px solid #e0e5f0;padding:0;border-radius:20px;color:#1f2c45;background:white;font:14px "Segoe UI","Microsoft YaHei UI",sans-serif;box-shadow:0 24px 90px #101a3644;overflow:hidden;--accent:#4f5fd0;--tint:#eef1ff;--ink:#22314e;--muted:#71809a}
 dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#111e3780;backdrop-filter:blur(3px)}
 dialog.studio{--accent:#33486b;--tint:#e9eff8}
 h1,h2,p{margin:0}h1{font-size:21px;letter-spacing:-.2px}h2{font-size:16px}small,p{font-size:13px;color:#60718b;line-height:1.7}
 button,input,select{font:inherit;border:1px solid #dfe4ee;background:white;color:#344563;border-radius:9px;height:35px;padding:0 12px;outline-offset:2px}
 button{cursor:pointer;white-space:nowrap}button:hover{border-color:var(--accent);color:var(--accent);background:var(--tint)}
 button.primary{color:white;border-color:var(--accent);background:var(--accent);font-weight:600}
 button.primary:hover{filter:brightness(1.1);color:#fff;background:var(--accent)}button:disabled{opacity:.55;cursor:default}
 .line,header,footer{display:flex;align-items:center;gap:10px}header{padding:20px 24px 15px}header span{font-size:13px;color:var(--accent);background:var(--tint);border-radius:7px;padding:4px 9px}
 .fill{flex:1;min-width:0}#x{font-size:23px;border:0;padding:0;width:32px}#bar{padding:0 24px 17px;border-bottom:1px solid #e8ebf1}
 #query{background:#f7f8fb}#body{overflow:auto;flex:1;padding:0 24px;min-height:0}#body:has(.empty){display:grid;place-items:center}
 .empty{text-align:center;padding:20px 0}.empty h2{margin:14px 0 5px}.empty svg{display:block;box-sizing:content-box;width:34px;height:34px;padding:15px;border-radius:18px;background:var(--tint);color:var(--accent);margin:auto}
 footer{padding:14px 24px;border-top:1px solid #e8ebf1;background:#fafbfe}footer button{font-size:13px;height:31px;padding:0 9px}
 #notice{margin:0;padding:9px 24px;color:var(--accent);background:var(--tint);font-size:13px;overflow:auto;max-height:86px;white-space:pre-line;overflow-wrap:anywhere}
 article{padding:18px 0;border-bottom:1px solid #ebedf4;overflow-wrap:anywhere}article:last-child{border:0}
 article p{margin-top:5px}article h2{font-size:16px;font-weight:700;color:var(--ink)}
 article button{height:31px;font-size:13px}
 .state{font-size:12px;background:#eef1f6;color:#65738b;padding:3px 10px;border-radius:12px;flex:none}
 .ok{background:#ddf6ed;color:#0b795e}.error{color:#ac453e}.tag{font-size:12px;color:#7a879d}
 .commands{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
 .commands button{height:34px;padding:0 15px;font-size:13px;background:var(--accent);color:#fff;border-color:var(--accent);font-weight:600}
 .commands button:hover{filter:brightness(1.08);background:var(--accent);color:#fff}
 .commands button+button{background:#fff;color:var(--accent);border-color:#d8deea;font-weight:600}
 .commands button+button:hover{background:var(--tint);border-color:var(--accent)}
 .settings{margin-top:13px;padding:13px 15px 14px;border:1px solid #e4e8f1;border-radius:14px;background:linear-gradient(180deg,#fbfcfe,#f5f7fc)}
 .shead{display:flex;align-items:baseline;gap:8px;margin-bottom:11px}.shead b{font-size:13px;color:#2a3d5e}.sgrow{font-size:12px;color:#8a97ad}
 .sgroup+.sgroup{margin-top:12px;padding-top:12px;border-top:1px dashed #e1e7f1}
 .sgtitle{font-size:12px;font-weight:700;color:#536688;letter-spacing:.3px;margin-bottom:8px;display:flex;align-items:center;gap:6px}
 .sgtitle:before{content:'';width:3px;height:11px;border-radius:2px;background:var(--accent);opacity:.75}
 .sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:9px 12px}
 .f{display:flex;flex-direction:column;align-items:stretch;gap:4px;min-width:0;white-space:normal;cursor:default}
 .f.wide{grid-column:1/-1}
 .f.toggle{flex-direction:row;align-items:center;gap:7px;align-self:end;height:33px}
 .f .cap{font-size:12px;color:#5b6c88;font-weight:600;display:flex;gap:4px;align-items:baseline;white-space:normal}
 .f .cap .unit{font-style:normal;font-weight:400;color:#95a2b6;font-size:11px}
 .f .ctl{display:flex;align-items:center;gap:5px}
 .f input[type=number],.f input[type=text],.f select{height:33px;border:1px solid #dce2ed;border-radius:9px;background:#fff;padding:0 9px;font-size:13px;color:#263955;width:100%;min-width:0}
 .f input[type=number]{font-family:Consolas,"Segoe UI",monospace}
 .f input:focus,.f select:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px #505fd21c}
 .f.toggle input{width:17px;height:17px;accent-color:var(--accent);margin:0}
 .f.toggle .cap{font-weight:500;color:#3f4f6a}
 .sadv{margin-top:12px;padding-top:11px;border-top:1px dashed #e1e7f1}
 .sadv summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--accent);list-style:none;display:flex;align-items:center;gap:6px;user-select:none}
 .sadv summary::-webkit-details-marker{display:none}
 .sadv summary:before{content:'▸';display:inline-block;transition:.15s;font-size:13px}
 .sadv[open] summary:before{transform:rotate(90deg)}
 .sadv[open] summary{margin-bottom:10px}
 </style><dialog aria-labelledby="title"><header><h1 id="title">扩展管理</h1><span id="app"></span><div class="fill"></div><button id="x" aria-label="关闭">×</button></header>
 <div id="bar" class="line"><input id="query" autofocus class="fill" type="search" aria-label="搜索扩展" placeholder="搜索扩展名称或 ID"><select id="filter" aria-label="筛选"><option value="all">全部扩展</option><option value="mine">适用当前程序</option><option value="on">运行中</option><option value="off">未运行</option></select><button class="primary" id="add">＋ 安装本地扩展</button></div>
 <div role="status" id="notice" hidden></div><div id="body"></div>
 <footer><small id="count" class="fill"></small><button id="path">扩展文件夹</button><button id="refresh" title="重启当前程序中的已启用扩展">重新加载</button></footer></dialog>`
 const $=id=>dom.getElementById(id),box=dom.querySelector('dialog'),main=$('body')
 const rights={'editor.read':'读取图层和参数','editor.actions':'请求编辑工程','studio.read':'读取面捕参数','studio.write':'修改直播动作','studio.expression':'切换表情','studio.render':'提交后处理着色器与画面增强参数','studio.ui':'调整顶部按钮与布局','storage':'保存扩展数据'}
 const names={editor:'制作工坊',studio:'直播助手'}
 let api,catalog={items:[],issues:[]},seq=0,pending,frameToken=0,frameStart=0,patch={},frameActive=false,frameWait=false,last=0,applied=-1,lastState=''
 const renders=new Map()
 const mergedRenders=()=>{const o={};for(const r of renders.values())Object.assign(o,r);return o}
 const send=(op,data={})=>bridge.postMessage('ext:'+JSON.stringify({op,...data}))
 function note(text){$('notice').textContent=text;$('notice').hidden=!text}
 function item(parent,type,cls,text){
  const n=document.createElement(type);n.className=cls;n.textContent=text;parent.append(n);return n
 }
 function button(p,title,fn,cls=''){
  let b=item(p,'button',cls,title);b.onclick=fn;return b
 }
 // v0.8.0: grouped setting cards. Settings may carry optional "group", "unit" and "advanced";
 // advanced ones fold into a <details> block so the card stays readable.
 function settingsBox(wrap,p,ref){
  const vals=p.settings||{},commit=values=>send('settings',{...ref,values})
  const holder=item(wrap,'div','settings','')
  const head=item(holder,'div','shead','');item(head,'b','','设置');item(head,'span','sgrow','修改后自动保存')
  const groups=new Map(),adv=[]
  for(const s of p.manifest.settings){
   if(s.advanced){adv.push(s);continue}
   const g=s.group||'基本';if(!groups.has(g))groups.set(g,[]);groups.get(g).push(s)
  }
  const field=(grid,s)=>{
   let el
   if(s.type==='toggle'){
    const lab=item(grid,'label','f toggle','')
    el=document.createElement('input');el.type='checkbox';el.checked=!!vals[s.key];el.onchange=()=>commit({[s.key]:el.checked})
    lab.append(el);item(lab,'span','cap',s.title)
   }else{
    const lab=item(grid,'label','f'+(s.type==='select'||s.type==='text'?' wide':''),'')
    const cap=item(lab,'span','cap',s.title);if(s.unit)item(cap,'em','unit',s.unit)
    if(s.type==='number'){
     const ctl=item(lab,'span','ctl','')
     el=document.createElement('input');el.type='number';el.min=s.min;el.max=s.max;el.step=s.step??'any';el.value=vals[s.key]
     el.onchange=()=>{const v=el.valueAsNumber;if(!Number.isFinite(v)){el.value=vals[s.key];return}commit({[s.key]:v})}
     ctl.append(el)
    }else if(s.type==='select'){
     el=document.createElement('select');for(const o of s.options)el.add(new Option(o.label,o.value));el.value=vals[s.key]
     el.onchange=()=>commit({[s.key]:el.value});lab.append(el)
    }else{
     el=document.createElement('input');el.type='text';el.maxLength=s.maxLength||80;el.value=vals[s.key]??''
     el.onchange=()=>commit({[s.key]:el.value});lab.append(el)
    }
   }
   el.setAttribute('aria-label',s.title);if(s.hint)el.title=s.hint
  }
  for(const [g,list] of groups){
   const sec=item(holder,'div','sgroup','');item(sec,'div','sgtitle',g)
   const grid=item(sec,'div','sgrid','');list.forEach(s=>field(grid,s))
  }
  if(adv.length){
   const det=document.createElement('details');det.className='sadv'
   const sum=document.createElement('summary');sum.textContent='高级设置 · 自定义细项（'+adv.length+' 项）';det.append(sum)
   const grid=item(det,'div','sgrid','');adv.forEach(s=>field(grid,s));holder.append(det)
  }
 }
 function draw(){
  const {host,safe,items,issues}=catalog,filter=$('filter').value,key=$('query').value.trim().toLowerCase()
  $('app').textContent=names[api.host]+(safe?' · 安全模式':'')
  $('count').textContent='已安装 '+items.length+'　·　当前运行 '+items.filter(p=>p.running).length
  main.replaceChildren()
  for(let p of items){
   const m=p.manifest,here=m.hosts.includes(host),ref={id:m.id,digest:p.digest}
   if(filter==='mine'&&!here||filter==='on'&&!p.running||filter==='off'&&p.running||!(m.name+' '+m.id).toLowerCase().includes(key))continue
   const wrap=item(main,'article','',''),head=item(wrap,'div','line','')
   item(head,'h2','fill',m.name+'　'+m.version)
   item(head,'span','state'+(p.running?' ok':''),!here?'其他程序':p.running?'已运行':p.error?'异常停止':p.enabled&&safe?'安全模式暂停':'未启用')
   if(here)button(head,p.enabled?'禁用':'启用',()=>send(p.enabled?'disable':'enable',ref),p.enabled?'':'primary').disabled=safe&&!p.enabled
   button(head,'卸载',()=>send('remove',ref))
   item(wrap,'p','tag',m.id+'　·　'+m.hosts.map(h=>names[h]).join(' / '))
   if(m.description)item(wrap,'p','',m.description)
   if(here)item(wrap,'p','','权限　'+(m.permissions.filter(x=>x==='storage'||x.startsWith(host+'.')).map(x=>rights[x]).join('、')||'无额外权限'))
   if(p.error)item(wrap,'p','error',p.error)
   const commands=m.commands.filter(c=>c.host===host)
   if(p.running&&commands.length){
    const strip=item(wrap,'div','commands','')
    for(let cmd of commands)button(strip,cmd.title,()=>{
     try{
      if(pending&&performance.now()-pending.at<4000)return
      const context=m.permissions.includes(host+'.read')?api.context():{}
      if(JSON.stringify(context).length>480000)throw Error('工程信息太大，请减少部件后重试。')
      pending={at:performance.now(),token:++seq,revision:api.revision(),name:m.name}
      send('run',{...ref,token:seq,command:cmd.id,context});note('正在运行 '+cmd.title+'…')
     }catch(e){note(e.message)}
    })
   }
   if(here&&m.api>=2&&m.settings?.length)settingsBox(wrap,p,ref)
  }
  if(!main.children.length){
   let node=item(main,'div','empty','')
   node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 3v7M14 6.5h7"/></svg>'
   item(node,'h2','',items.length?'没有匹配的扩展':'还没有安装扩展')
   item(node,'p','',items.length?'可以更换筛选条件或清空搜索。':'支持 .shiroext、.zip 或开发目录中的 shiro.json')
   if(!items.length)item(node,'p','','两个程序共享安装记录，启用权限分别管理。')
  }
 }
 $('x').onclick=()=>box.close()
 box.onclose=()=>{pending=null}
 $('query').oninput=$('filter').onchange=draw
 $('add').onclick=()=>send('install')
 $('refresh').onclick=()=>send('reload')
 $('path').onclick=()=>send('folder')
 function open(){
  if(!box.open){box.showModal();draw();send('list')}
 }
 function reset(){frameToken++;patch={};last=0;frameWait=false;applied=-1}
 function frame(pose){
  if(!frameActive||!pose||!Number.isFinite(pose.MouthOpenY)){if(frameWait||last)reset();return pose}
  const t=performance.now()
  if(!frameWait||t-frameStart>600){
   frameWait=true;frameStart=t;send('frame',{token:++frameToken,pose})
  }
  return last&&t-last<125?{...pose,...patch}:pose
 }
 // v1.0.0: hand declarative UI patches (running extensions with studio.ui) to the host page.
 // Patches are recomputed from the full catalog on every list message, so disabling or removing
 // an extension immediately restores the original top bar.
 function applyUi(){
  if(!api||!api.applyUi||api.host!=='studio')return
  const patches=catalog.items.filter(p=>p.running&&p.manifest.ui&&p.manifest.permissions.includes('studio.ui'))
   .map(p=>({id:p.manifest.id,name:p.manifest.name,ui:p.manifest.ui,settings:p.settings||{}}))
  try{api.applyUi(patches)}catch{}
 }
 // Entry point for host-page buttons contributed by an extension.
 function runCommand(id,command){
  // list items carry the id inside manifest; using x.id here made every plugin button send an undefined id.
  const p=catalog.items.find(x=>x.manifest.id===id)
  if(!p||!p.running||!api)return
  const cmd=p.manifest.commands.find(c=>c.host===api.host&&c.id===command)
  if(!cmd)return
  if(pending&&performance.now()-pending.at<4000)return
  try{
   const context=p.manifest.permissions.includes(api.host+'.read')?api.context():{}
   if(JSON.stringify(context).length>480000)throw Error('工程信息太大，请减少部件后重试。')
   pending={at:performance.now(),token:++seq,revision:api.revision(),name:p.manifest.name}
   send('run',{id:p.manifest.id,digest:p.digest,token:seq,command:cmd.id,context})
   api.toast('正在运行 '+cmd.title+'…')
  }catch(e){api.toast(e.message)}
 }
 function notifyState(st){
  if(!api||api.host!=='studio'||!st)return
  const next={mode:st.mode||'idle',model:st.id||'',expression:st.fx||0}
  const key=next.mode+'|'+next.model+'|'+next.expression
  if(key===lastState)return
  lastState=key;send('state',{state:next})
 }
 bridge.addEventListener('message',({data})=>{
  if(typeof data!=='string'||!data.startsWith('ext:'))return
  let m=JSON.parse(data.slice(4))
  if(m.type==='frame'){
   if(m.token!==frameToken||m.generation!==catalog.generation)return
   frameWait=false
   if(performance.now()-frameStart<125){
    last=performance.now();patch=m.output
    if(m.expression!=null&&m.expression!==applied){
     applied=m.expression
     try{api.apply({expression:m.expression},'扩展')}catch(e){}
    }
   }
  }else if(m.type==='list'){
   catalog=m;reset();frameActive=m.host==='studio'&&m.items.some(p=>p.running&&p.manifest.frame)
   if(m.host==='studio'){
    const live=new Set(m.items.filter(p=>p.running&&p.manifest.permissions.includes('studio.render')).map(p=>p.id))
    let pruned=false
    for(const id of [...renders.keys()])if(!live.has(id)){renders.delete(id);pruned=true}
    if(pruned)try{api.apply({render:mergedRenders()},'扩展')}catch{}
   }
   applyUi()
   if(box.open){draw();note([m.safe?'安全模式已暂停全部扩展，正常启动即可恢复。':'',...m.issues,m.note].filter(Boolean).join('\n'))}
   else if(m.note)api.toast(m.note)
   if(m.items.some(p=>p.error))pending=null
  }else if(m.type==='render'){
   // v0.13.0: onSettings / onInit returns a render object; track it like a command result.
   if(typeof m.id==='string'&&m.render&&typeof m.render==='object'){renders.set(m.id,m.render);try{api.apply({render:mergedRenders()},'扩展')}catch(e){}}
  }else if(m.type==='notice'){note(m.note);pending=null}
  else if(m.type==='result'&&pending?.token===m.token){
   const req=pending;pending=null
   try{
    if(req.revision!==api.revision())throw Error('当前工程或模型已变化，已忽略这次结果。')
    let payload=m
    if(m.render){
     const prev=renders.get(req.id)
     renders.set(req.id,m.render);payload={...m,render:mergedRenders()}
     try{var status=api.apply(payload,req.name)}
     catch(e){if(prev)renders.set(req.id,prev);else renders.delete(req.id);throw e}
    }else status=api.apply(m,req.name)
    note([status,m.note].filter(Boolean).join('\n')||'命令已完成。')
   }catch(e){note(e.message)}
  }
 })
 function connect(options){
  api=options;box.className=api.host
  document.getElementById('openExtensions').onclick=open
  send('list')
 }
 return {connect,open,frame,reset,state:notifyState,runCommand,isOpen:()=>box.open}
})()
