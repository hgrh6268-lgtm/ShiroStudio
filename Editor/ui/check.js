'use strict'
// Only runs with --verify in the isolated WebView test profile.
let report=[],stats
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function shot(shot){$('notice').hidden=true;await sleep(350);send('capture',{shot})}
async function original(){
 const parts=[],children=[]
 async function part(name,fn){
  let c=makeCanvas(880,1060),p=c.getContext('2d')
  function oval(x,y,w,h,color,outline='',angle=0){p.beginPath();p.ellipse(x,y,w,h,angle,0,Math.PI*2);p.fillStyle=color;p.fill();if(outline){p.strokeStyle=outline;p.lineWidth=9;p.stroke()}}
  fn(oval,p);children.push({name,canvas:c});parts.push(new File([await new Promise(r=>c.toBlob(r))],name+'.png'))
 }
 let ink='#263f51',cream='#fff7e7',rose='#ff917e',leaf='#64cdac'
 await part('01 身体',(o,p)=>{o(440,795,218,195,cream,ink);o(305,952,87,40,leaf,ink);o(575,952,87,40,leaf,ink)})
 await part('02 围巾',(o,p)=>{o(440,730,230,62,'#fa907b',ink);o(440,748,42,42,'#ffcc68',ink);o(430,735,11,9,'#fff4bf')})
 await part('03 叶芽',(o,p)=>{o(373,178,129,65,leaf,ink,.54);o(526,152,135,71,leaf,ink,-.69);o(548,117,45,12,'#b3f1cb','',-.69)})
 await part('04 脸',(o,p)=>{o(210,318,100,124,cream,ink,-.48);o(670,318,100,124,cream,ink,.48);o(440,469,343,273,cream,ink);o(239,549,51,27,'#ffbfa8');o(641,549,51,27,'#ffbfa8')})
 for(let x of [304,576])await part(x===304?'05 左眼':'06 右眼',o=>{o(x,459,32,48,ink);o(x-6,438,11,14,'white')})
 await part('07 嘴巴',o=>{o(440,531,38,37,ink);o(440,544,26,15,rose)})
 await part('08 嘴线',o=>o(440,520,32,6,ink))
 let source=new Uint8Array(agPsd.writePsd({width:880,height:1060,children},{trimImageData:true}))
 send('source',{psd:encode(source)})
 const decoded=await decodeArt([new File([source],'芽芽.psd')])
 ensure(decoded.parts.length===8,'分层练习 PSD 有误')
 install(blank(880,1060),'芽芽',true)
 const transfer=new DataTransfer()
 for(let f of parts)transfer.items.add(f)
 pane.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}))
 for(let i=0;i<300&&!$('loading').hidden;i++)await sleep(10)
 ensure(list().length===8,'导入 PNG 失败')
 let find=n=>list().find(l=>l.name.startsWith(n))
 quickBind(list().map(l=>({l,role:suggest(l)})));rebuild();paint();ensure(find('05').mix.length&&find('07').tracks.OPACITY,'PNG 快速绑定');history(true);await importArt(parts,false)
 const g=makeGroup(find('04'),'头部')
 assignGroup(find('04'),null);g.control.y=723;pivotKeys(g);assignGroup(find('04'),g.id)
 for(let i of ['03','05','06','07','08'])assignGroup(find(i),g.id)
 bindVisibility(find('07'),'ParamMouthOpenY',false);bindVisibility(find('08'),'ParamMouthOpenY',true)
 for(let i of ['05','06']){
  let l=find(i),k=i==='05'?'ParamEyeLOpen':'ParamEyeROpen'
  addBind(l,k)
  for(let j=1;j<l.count*2;j+=2)B[l.mix[0][2]+j]=(459-g.control.y-B[l.base+j])*.91
 }
 selection=find('03').id;rebuild();paint();addSpring(current(),true)
 S.expressions.push({name:'眨眼',paramsList:[{Id:'ParamEyeLOpen',Blend:'Overwrite',Value:0}]})
 rebuild();scope='base';mode='mesh';refresh()
 pose.ParamMouthOpenY=1;pose.ParamEyeLOpen=0;paint()
 ensure(model.meshes.find(n=>n.id===find('07').id).opacity===1&&model.meshes.find(n=>n.id===find('08').id).opacity===0,'嘴巴显隐错误')
 resetPose();paint()
 let node=selectedNode(),before=node.xy[0];pose.ParamAngleX=30;paint()
 ensure(node.xy[0]-before>40,'头部组错误');resetPose();paint()
 mode='move';startDrag(0,0);shiftDrag(12,2);finishDrag();ensure(Math.abs(selectedNode().xy[0]-before-12)<.1,'位移错误')
 history(true);ensure(Math.abs(selectedNode().xy[0]-before)<.1,'撤销错误')
 history(false);ensure(Math.abs(selectedNode().xy[0]-before-12)<.1,'重做错误');history(true)
 mode='mesh';tab='spring';refresh();report.push('PNG 8 meshes + pivot + eyes + mouth + spring + undo redo')
}
async function stressLab(){
 const l=list().find(l=>l.name==='front hair graphite wisp')
 choose(l.id,true);tab='spring';refresh()
 let g=activeRig(l)
 ensure(g&&g.rig,'物理路径丢失')
 resetPose();evaluate(0)
 const initial=selectedNode().xy.slice()
 densify(l);densify(l)
 ensure(selectedNode().xy.length>initial.length&&initial.every((v,i)=>Math.abs(v-selectedNode().xy[i])<.01),'细分网格未保留原顶点')
 resizeChain(l,g,24)
 ensure(g.outputs.length===24&&g.joints.every(j=>j[0]>0&&j[1]<=1),'24节生成错误')
 let before=g.rig.path[0][0],p=pathGeometry(l,g).points[0],x=p[0]*zoom+ox,y=p[1]*zoom+oy
 rigMode('bones');chainStart(x,y);chainMove(x+8,y+3);finishDrag()
 ensure(Math.abs(before-g.rig.path[0][0])>.001,'根部拖动失败')
 history(true);ensure(Math.abs(before-activeRig(current()).rig.path[0][0])<.0001,'撤销根部拖动失败')
 history(false)
 g=activeRig(current())
 configureSpring(g,{joint:21,response:1.1,acceleration:1.8,length:2.2,gain:-1.8,inertia:.61,range:.85})
 inkLink=20;mode='weights';let v=selectedNode()
 drag={weights:true,snap:snapshot()};strokeAt(v.xy[0]*zoom+ox,v.xy[1]*zoom+oy);finishDrag()
 ensure(g.rig.masks[20][0]===0&&g.weights[0]===1,'单节权重串联')
 const src=await unpack(packed(true))
 install(src,'发束控制示例')
 choose(l.id,true);tab='spring';refresh();g=activeRig(current())
 ensure(g.n===24&&g.rig.masks[20][0]===0&&g.outputs[20][2]===-1.8,'24节保存还原不一致')
 resizeChain(current(),g,8);ensure(traceHair(current(),g),'发束路径生成失败')
 writeWeights(current(),g)
 chain(current(),false,2,.03,'Y');rebuild();resetPose();evaluate(0)
 ensure(owned(current()).length===2,'双链错误')
 scope='base';mode='bones';linkIndex=3;physicsSection='joint';refresh()
 const m=selectedNode(),[x0,y0,x1,y1]=extent(m.xy)
 zoom=Math.min(2.2,vp.clientHeight*.7/(y1-y0))
 ox=vp.clientWidth*.36-zoom*(x0+x1)/2;oy=vp.clientHeight*.45-zoom*(y0+y1)/2
 $('side').scrollTop=0;paint()
 report.push('3→24→8 links, editable root, joint mask, two-axis chains, resample, undo redo, project reload')
}
async function stressWorkshop(){
 const layer=n=>list().find(l=>l.name===n),ear=layer('front hair lynx')
 ensure(ear&&S.springs.length>=20&&S.layers.filter(l=>l.type==='grid').length>=2,'自动绑定数据不完整')
 for(let name of ['legwear-r','topwear','bottomwear','topwear sleeve-l'])ensure(!layer(name).parent,'衣服误绑到头部')
 const eye=layer('irides-r'),neck=layer('neck'),shade=layer('neck shade')
 ensure(shade.clip[0]===neck.id&&eye.clip[0]===layer('eyewhite-r').id,'遮罩失效')
 resetPose();choose(ear.id,true)
 const g=lineage(ear).find(x=>x.type==='grid'),n=model.nodes.get(g.id)
 chooseWarp(g)
 let k=(g.cols+1)*2+2,orig=n.xy[k*2]
 pose.ParamAngleX=30;pose.ParamAngleY=20;paint()
 const px=n.xy[2*k],py=n.xy[2*k+1]
 startDrag(px*zoom+ox,py*zoom+oy);shiftDrag(3,2);finishDrag()
 ensure(Math.abs(n.xy[2*k]-px-3)<.01,'曲面拖动失败')
 resetPose();paint();ensure(Math.abs(n.xy[2*k]-orig)<.005,'曲面改动影响正脸')
 history(true);history(false);history(true);report.push('warp corner edit, neutral and history')
 let l=current(),i=l.count
 ensure(edit(()=>splitTriangle(l,0))&&current().count===i+1,'自由加点失败')
 ensure(edit(()=>addNine(current())),'姿态轨道创建失败')
 scope='shape';mode='mesh';tab='part';paint()
 let p=selectedNode(),before=p.xy[0];pose.ParamAngleX=-30;paint()
 startDrag(p.xy[0]*zoom+ox,p.xy[1]*zoom+oy);shiftDrag(1,1);finishDrag()
 resetPose();paint();ensure(Math.abs(selectedNode().xy[0]-before)<.01,'局部关键帧错误')
 tab='spring';mode='weights';paint()
 drag={weights:true,snap:snapshot()};strokeAt(p.xy[0]*zoom+ox,p.xy[1]*zoom+oy);finishDrag()
 ensure(S.springs.find(g=>g.owner===selection).weights[0]===0,'权重笔刷失效')
 let saved=packed(true),sample=packed(false)
 let d=await unpack(saved);install(d,'小扒菜·分层重建')
 ensure(byId(l.id).count===i+1&&S.springs.find(g=>g.owner===l.id).weights[0]===0,'重开工程丢失权重或加点')
 let re=await unpack(sample),rig=createShiro(re.spec,re.buf.buffer)
 for(let x of [-30,0,30])for(let y of [-20,0,20])for(let z of [-30,0,30]){
  let p=rig.parameters
  for(let [id,v] of Object.entries({ParamAngleX:x,ParamAngleY:y,ParamAngleZ:z}))p.values[p.ids.indexOf(id)]=v
  rig.update();ensure(rig.meshes.every(m=>m.xy.every(Number.isFinite)),'27 姿态失败')
 }
 let sheet=drawSheet(makeCanvas(2,2))
 ensure(sheet.count===9,'九宫格导出失败')
 report.push('PSD 27 poses, clipping, static clothes, free vertex, additive weights saved and reopened, nine-view render')
 choose(l.id,true);chooseWarp(lineage(current()).find(g=>g.type==='grid'))
}
async function docsTest(){
 // Through the desktop web-message bridge, in Checks/Drafts only.
 const l=current(),key=l.id,base=B.slice(l.base,l.base+l.count*2)
 const rowEl=document.querySelector('.layer.active')
 rowEl.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:100,clientY:175}))
 ensure(!menu.hidden&&menu.textContent.includes('水平翻转'),'右键菜单异常')
 ;[...menu.querySelectorAll('button')].find(b=>b.textContent==='水平翻转').click()
 ensure(current().id===key&&B[current().base]!==base[0],'水平翻转失败')
 history(true)
 ensure(B[current().base]===base[0],'撤销翻转失败')
 edit(()=>copyLayer(current()));ensure(list().length===9,'复制图层失败')
 history(true);ensure(list().length===8,'撤销复制失败')
 const x=current()
 edit(()=>{S.categories=['测试分类'];x.category='测试分类';appendAxis(x,'ParamAngleY');splitKey(x,'ParamAngleY',10)})
 ensure(current().shape[0][0][1].includes(10),'插入关键值失败')
 autoEnabled=true
 await flush(true)
 edit(()=>{current().name='已修改部件'})
 report.push('layer context menu, flip, copy, undo, axis insertion')
 draftMessage({type:'closing'})
}
async function verify(m){
 window.testing=true
 if(m.type==='ready'){await shot('start');return}
 if(m.type==='captured'){
  if(m.shot==='start'){send('sample');return}
  if(m.shot==='sample'){send('psd');return}
  if(m.shot==='psd'){
   const file=window.testPSD
   await importArt([file],true);mapRoles();$('detail').click();$('apply').click()
   const find=name=>list().find(l=>l.name===name)
   const lash=find('eyelash-r'),sleeve=find('topwear sleeve-r')
   ensure(sleeve.parent&&sleeve.parent===find('topwear').parent&&lash.shape[0].length===4&&S.springs.length>=40,'精细绑定 '+$('notice').textContent)
   choose(lash.id,true)
   const grid=lineage(lash)[0];chooseWarp(grid)
   appendAxis(grid,'ParamEyeBallX');splitKey(grid,'ParamEyeBallX',.42)
   const before=await unpack(packed(false))
   const modelCopy=createShiro(before.spec,before.buf.buffer)
   install(await unpack(packed(true)),'小扒菜')
   for(let x of [-30,0,30])for(let y of [-20,0,20])for(let z of [-30,0,30]){
    let p={ParamAngleX:x,ParamAngleY:y,ParamAngleZ:z,ParamBodyAngleX:x/3,ParamBodyAngleZ:z/3,ParamEyeROpen:.4,ParamEyeRSmile:.7,ParamEyeBallX:.42,ParamMouthOpenY:.75,ParamO:.5}
    for(let rig of [model,modelCopy]){
     for(let [k,v] of Object.entries(p))rig.parameters.values[rig.parameters.ids.indexOf(k)]=v
     rig.update()
    }
    ensure(model.meshes.every((a,i)=>a.xy.every((v,j)=>Math.abs(v-modelCopy.meshes[i].xy[j])<.0001)&&a.opacity===modelCopy.meshes[i].opacity),'工程与运行包不一致')
   }
   report.push('detail UI, sleeve hierarchy, compound eye keys, project vs export match in 27 mixed poses')
   await original();await shot('new');return
  }
  if(m.shot==='new'){await docsTest();return}
 }
 if(m.type==='recents'){
  busy()
  autoEnabled=false
  ensure(m.items.length,'自动保存缺失')
  window.checkingDraft=true;send('resume',{key:m.items[0].key});return
 }
 if(m.type==='model'&&m.proj&&window.checkingDraft){
  ensure(list().some(l=>l.name==='已修改部件'&&l.category==='测试分类'),'草稿恢复失败')
  report.push('close-time save, resumed latest draft, simulated file drop')
  save(true);return
 }
 if(m.type==='model'){
  ensure(list().length===52,'示例数错误')
  choose('ArtMeshFrontHair27',true);mode='mesh';scope='shape';snapKeys(current());refresh()
  let v=selectedNode(),x=v.xy[0],y=v.xy[1];pose.ParamAngleX=30;paint()
  startDrag(v.xy[0]*zoom+ox,v.xy[1]*zoom+oy);shiftDrag(4,2);finishDrag()
  pose.ParamAngleX=0;paint();ensure(Math.hypot(v.xy[0]-x,v.xy[1]-y)<.01,'中间帧受影响');history(true)
  scope='shape';refresh();report.push('sample local key does not affect neutral');await shot('sample');return
 }
 if(m.type==='psd'){
  if(m.data){
   window.testPSD=new File([decode(m.data)],'小扒菜.psd')
   await importArt([window.testPSD],true)
   ensure(list().length>35,'PSD 图层丢失')
   report.push('PSD '+list().length+' meshes')
   mapRoles();$('depth').checked=true;$('hair').checked=true;$('apply').click()
   ensure(S.layers.some(l=>l.control)&&list().some(l=>l.mix.length)&&list().some(l=>l.tracks.OPACITY),'PSD 快速绑定失败 '+$('notice').textContent+' '+S.layers.filter(l=>l.control).length+' '+list().filter(l=>l.mix.length).length+' '+list().filter(l=>l.tracks.OPACITY).length)
   playing=true;for(let i=0;i<20;i++){clock=.5*i;evaluate(.03);ensure(model.meshes.every(m=>m.xy.every(Number.isFinite)),'快速绑定动画失败')}
   playing=false;clock=0;report.push('PSD auto rig + animation')
   await stressWorkshop()
   fit(true);await stressLab();await shot('psd')
  }else{await original();await shot('new')}
  return
 }
 if(m.type==='saved'&&m.proj){send('reload');return}
 if(m.type==='reloaded'){
  install(await unpack(m.data),'芽芽')
  ensure(S.workshop&&list().length===8&&S.springs.length===1&&list().some(l=>l.name==='已修改部件'&&l.category==='测试分类'),'工程重开失败')
  let n=list().length;edit(()=>erase(current()));ensure(list().length===n-1,'删除失败');history(true)
  ensure(list().length===n,'恢复删除失败')
  choose(list()[0].id);tab='expression';refresh()
  document.querySelector('.tiles button').click()
  ensure(pose.ParamEyeLOpen===0,'表情预览失败')
  tab='part';resetPose();playing=true;for(let i=0;i<60;i++){clock=i*.1;evaluate(.033);ensure(model.meshes.every(m=>m.xy.every(Number.isFinite)),'模拟失败')}
  paint();ensure(gl.getError()===gl.NO_ERROR,'GL error')
  report.push('saved and reloaded project, delete + undo, physics, WebGL');save(false);return
 }
 if(m.type==='saved')send('finish',{report:'PASS '+report.join('\n')})
}