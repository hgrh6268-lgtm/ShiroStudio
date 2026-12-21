'use strict'
window.ShiroExtensions=(()=>{
 const bridge=window.chrome?.webview
 if(!bridge)return null
 const root=document.createElement('div')
 document.body.append(root)
 const dom=root.attachShadow({mode:'open'})
 dom.innerHTML=`<style>
 *{box-sizing:border-box}dialog{width:min(710px,92vw);height:min(526px,86vh);max-width:none;max-height:none;min-width:0;margin:auto;border:1px solid #e3e7f1;padding:0;border-radius:19px;color:#1f2c45;background:white;font:14px "Segoe UI","Microsoft YaHei UI",sans-serif;box-shadow:0 20px 90px #101a3644;overflow:hidden;--accent:#505fd2;--tint:#eff1ff}
 dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#111e3780;backdrop-filter:blur(3px)}
 dialog.studio{--accent:#344766;--tint:#eaf0f8}h1,h2,p{margin:0}h1{font-size:21px}h2{font-size:16px}small,p{font-size:13px;color:#60718b;line-height:1.7}
 button,input,select{font:inherit;border:1px solid #dfe4ee;background:white;color:#344563;border-radius:9px;height:35px;padding:0 12px;outline-offset:2px}
 button{cursor:pointer;white-space:nowrap}button:hover{border-color:var(--accent);color:var(--accent);background:var(--tint)}
 button.primary{color:white;border-color:var(--accent);background:var(--accent);font-weight:600}
 button.primary:hover{filter:brightness(1.1)}button:disabled{opacity:.55;cursor:default}
 .line,header,footer{display:flex;align-items:center;gap:10px}header{padding:20px 24px 15px}header span{font-size:13px;color:var(--accent);background:var(--tint);border-radius:7px;padding:4px 9px}
 .fill{flex:1;min-width:0}#x{font-size:23px;border:0;padding:0;width:32px}#bar{padding:0 24px 17px;border-bottom:1px solid #e8ebf1}
 #query{background:#f7f8fb}#body{overflow:auto;flex:1;padding:0 24px;min-height:0}#body:has(.empty){display:grid;place-items:center}
 .empty{text-align:center;padding:20px 0}.empty h2{margin:14px 0 5px}.empty svg{display:block;box-sizing:content-box;width:34px;height:34px;padding:15px;border-radius:18px;background:var(--tint);color:var(--accent);margin:auto}
 footer{padding:14px 24px;border-top:1px solid #e8ebf1;background:#fafbfe}footer button{font-size:13px;height:31px;padding:0 9px}
 #notice{margin:0;padding:9px 24px;color:var(--accent);background:var(--tint);font-size:13px;overflow:auto;max-height:86px;white-space:pre-line;overflow-wrap:anywhere}
 article{padding:17px 0;border-bottom:1px solid #ebedf4;overflow-wrap:anywhere}article:last-child{border:0}article p{margin-top:4px}article h2{font-size:15px}article button{height:31px;font-size:13px}
 .state{font-size:12px;background:#eef1f6;color:#65738b;padding:3px 8px;border-radius:12px;flex:none}
 .ok{background:#ddf6ed;color:#0b795e}.error{color:#ac453e}.tag{font-size:12px;color:#6c7892}.commands{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.commands button{background:var(--tint);color:var(--accent);border-color:transparent}
 </style><dialog aria-labelledby="title"><header><h1 id="title">扩展管理</h1><span id="app"></span><div class="fill"></div><button id="x" aria-label="关闭">×</button></header>
 <div id="bar" class="line"><input id="query" autofocus class="fill" type="search" aria-label="搜索扩展" placeholder="搜索扩展名称或 ID"><select id="filter" aria-label="筛选"><option value="all">全部扩展</option><option value="mine">适用当前程序</option><option value="on">运行中</option><option value="off">未运行</option></select><button class="primary" id="add">＋ 安装本地扩展</button></div>
 <div role="status" id="notice" hidden></div><div id="body"></div>
 <footer><small id="count" class="fill"></small><button id="path">扩展文件夹</button><button id="refresh" title="重启当前程序中的已启用扩展">重新加载</button></footer></dialog>`
 const $=id=>dom.getElementById(id),box=dom.querySelector('dialog'),main=$('body')
 const rights={'editor.read':'读取图层和参数','editor.actions':'请求编辑工程','studio.read':'读取面捕参数','studio.write':'修改直播动作','studio.expression':'切换表情'}
 const names={editor:'制作工坊',studio:'直播助手'}
 let api,catalog={items:[],issues:[]},seq=0,pending,frameToken=0,frameStart=0,patch={},frameActive=false,frameWait=false,last=0
 const send=(op,data={})=>bridge.postMessage('ext:'+JSON.stringify({op,...data}))
 function note(text){$('notice').textContent=text;$('notice').hidden=!text}
 function item(parent,type,cls,text){
  const n=document.createElement(type);n.className=cls;n.textContent=text;parent.append(n);return n
 }
 function button(p,title,fn,cls=''){
  let b=item(p,'button',cls,title);b.onclick=fn;return b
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
   if(here)item(wrap,'p','','权限　'+(m.permissions.filter(x=>x.startsWith(host+'.')).map(x=>rights[x]).join('、')||'无额外权限'))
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
 function reset(){frameToken++;patch={};last=0;frameWait=false}
 function frame(pose){
  if(!frameActive||!pose||!Number.isFinite(pose.MouthOpenY)){if(frameWait||last)reset();return pose}
  const t=performance.now()
  if(!frameWait||t-frameStart>600){
   frameWait=true;frameStart=t;send('frame',{token:++frameToken,pose})
  }
  return last&&t-last<125?{...pose,...patch}:pose
 }
 bridge.addEventListener('message',({data})=>{
  if(typeof data!=='string'||!data.startsWith('ext:'))return
  let m=JSON.parse(data.slice(4))
  if(m.type==='frame'){
   if(m.token!==frameToken||m.generation!==catalog.generation)return
   frameWait=false
   if(performance.now()-frameStart<125){last=performance.now();patch=m.output}
  }else if(m.type==='list'){
   catalog=m;reset();frameActive=m.host==='studio'&&m.items.some(p=>p.running&&p.manifest.frame)
   if(box.open){draw();note([m.safe?'安全模式已暂停全部扩展，正常启动即可恢复。':'',...m.issues,m.note].filter(Boolean).join('\n'))}
   else if(m.note)api.toast(m.note)
   if(m.items.some(p=>p.error))pending=null
  }else if(m.type==='notice'){note(m.note);pending=null}
  else if(m.type==='result'&&pending?.token===m.token){
   const req=pending;pending=null
   try{
    if(req.revision!==api.revision())throw Error('当前工程或模型已变化，已忽略这次结果。')
    const status=api.apply(m,req.name)
    note([status,m.note].filter(Boolean).join('\n')||'命令已完成。')
   }catch(e){note(e.message)}
  }
 })
 function connect(options){
  api=options;box.className=api.host
  document.getElementById('openExtensions').onclick=open
  send('list')
 }
 return {connect,open,frame,reset,isOpen:()=>box.open}
})()
