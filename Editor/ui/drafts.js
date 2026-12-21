'use strict'
let autoEnabled=false,autoTimer=null,writing=null,exitPending=false,historyItems=[]
function stamp(s,state=''){
 $('stamp').textContent=s;$('stamp').dataset.state=state
}
function logChange(){
 if(!autoEnabled)return
 clearTimeout(autoTimer)
 if(id===saved&&!writing){stamp('已保存');return}
 stamp('待保存','pending')
 autoTimer=setTimeout(()=>flush().catch(e=>toast(e.message)),1500)
}
async function flush(force=false){
 if(!autoEnabled||!S)return
 clearTimeout(autoTimer)
 while(writing)await writing.promise
 if(!force&&id===saved)return
 if(drag)finishDrag()
 const revision=id
 stamp('保存中…','pending')
 let data
 try{data=packed(true)}catch(e){stamp('保存失败','bad');throw e}
 let resolve,reject
 let promise=new Promise((a,b)=>{resolve=a;reject=b})
 writing={revision,resolve,reject,promise}
 try{send('autosave',{data,title,revision})}catch(e){writing=null;stamp('保存失败','bad');throw e}
 return promise
}
async function afterSave(f){
 if(!autoEnabled)return f()
 if(drag)finishDrag()
 if(document.activeElement?.tagName==='INPUT')document.activeElement.blur()
 try{
  if(writing||id!==saved){busy('正在保存工程…');await flush();busy()}
  f()
 }catch(e){busy();alert('自动保存未完成，已留在当前工程。请用「另存为」保存副本。\n'+e.message)}
}
function draftMessage(m){
 if(m.type==='ready'){autoEnabled=!m.tests;return false}
 if(m.type==='autosaved'||m.type==='draftError'){
  const w=writing
  if(!w||w.revision!==m.revision)return true
  writing=null
  if(m.type==='draftError'){stamp('保存失败','bad');w.reject(Error(m.message))}
  else{saved=w.revision;mark();stamp('已保存 '+m.at);w.resolve();if(saved!==id)logChange()}
  return true
 }
 if(m.type==='closing'){
  if(exitPending)return true
  exitPending=true
  if(drag)finishDrag()
  document.activeElement?.blur()
  ;(async()=>{
   try{
    while(!$('loading').hidden)await new Promise(r=>setTimeout(r,70))
    busy('关闭前正在保存…')
    await flush()
    send('exit')
   }catch(e){
    busy();exitPending=false
    if(confirm('自动保存失败。'+e.message+'\n仍要放弃本次未保存的修改并关闭吗？'))send('exit')
   }
  })()
  return true
 }
 if(m.type==='recents'){
  historyItems=m.items
  if(window.testing)return false
  for(let p of [$('draftList'),$('homeList')]){
   p.replaceChildren()
   if(!m.items.length){if(p.id==='draftList')info(p,'开始编辑后，这里会列出自动保存的工程。');continue}
   for(let item of m.items.slice(0,p.id==='homeList'?3:30)){
    let b=btn(p,'',()=>{if($('drafts').open)$('drafts').close();afterSave(()=>{busy('恢复工程…');send('resume',{key:item.key})})},'recEntry')
    el(b,'span','fill crop',item.name);el(b,'small','',item.date)
   }
  }
  if(m.items.length)$('welcome').querySelector('h1').textContent='开始制作角色'
  return true
 }
 return false
}
function showDrafts(){
 afterSave(()=>{send('getRecent');$('drafts').showModal()})
}
$('stamp').onclick=showDrafts
$('history').onclick=showDrafts
$('draftPath').onclick=()=>send('draftFolder')
$('closeDrafts').onclick=()=>$('drafts').close()
