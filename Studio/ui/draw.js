'use strict'
const canvas=document.querySelector('canvas'),embedded=window!==top
function notify(info){if(embedded)parent.postMessage(info,location.origin)}
const builtin='shiro'
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
function ensure(ok,message){if(!ok)throw Error(message)}
function image(url){return new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('贴图解码失败'));im.src=url})}
async function read(url){let res=await fetch(url);ensure(res.ok,'找不到已导入的模型，请重新导入');return res}
async function getData(id){
 ensure(id===builtin||/^[a-f0-9]{32}$/.test(id),'模型标识无效')
 const base='/asset/'+id+'/'
 const [spec,bytes,atlas]=await Promise.all([
  read(base+'model.json').then(r=>r.json()),read(base+'mesh.bin').then(r=>r.arrayBuffer()),image(base+'texture.png')
 ])
 return {spec,bytes,imgs:[atlas],exp:spec.expressions||[],lip:[],warn:[]}
}
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,stencil:true,premultipliedAlpha:true})
if(!gl)notify({error:'无法创建 WebGL，请检查图形加速。'})
let program=gl.createProgram()
function shader(kind,s){const sh=gl.createShader(kind);gl.shaderSource(sh,s);gl.compileShader(sh);ensure(gl.getShaderParameter(sh,gl.COMPILE_STATUS),gl.getShaderInfoLog(sh));gl.attachShader(program,sh)}
shader(gl.VERTEX_SHADER,'attribute vec2 a;attribute vec2 uv;uniform vec4 camera;varying vec2 st;void main(){gl_Position=vec4(a*camera.xy+camera.zw,0.,1.);st=uv;}')
shader(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 st;uniform sampler2D texture0;uniform float op;uniform float mask;uniform vec3 tint,light;void main(){vec4 c=texture2D(texture0,st);if(c.a<mask)discard;c.rgb*=tint;c.rgb+=(c.a-c.rgb)*light;gl_FragColor=c*op;}')
gl.linkProgram(program);ensure(gl.getProgramParameter(program,gl.LINK_STATUS),gl.getProgramInfoLog(program));gl.useProgram(program)
const a=gl.getAttribLocation(program,'a'),uv=gl.getAttribLocation(program,'uv'),uni=k=>gl.getUniformLocation(program,k),cam=uni('camera'),op=uni('op'),mask=uni('mask'),tint=uni('tint'),light=uni('light')
gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(uv);gl.enable(gl.BLEND)
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1)
let rig=null,requested='',state={mode:'idle',fx:0,zoom:1,q:{},id:builtin},last=0,since=0,update=0
let pitchPreview=null
if(embedded)window.runPitch=range=>{pitchPreview=range?{range,start:performance.now()}:null}
function create(id,data){
 const {spec,bytes,imgs,exp,warn}=data
 const model=createShiro(spec,bytes)
 const P=model.parameters,D=model.meshes,step=model.step
 const textures=[],buffers=[]
 const dispose=()=>{for(let t of textures)gl.deleteTexture(t);for(let b of buffers)gl.deleteBuffer(b)}
 try{
 for(const im of imgs){
  ensure(Math.max(im.width,im.height)<=gl.getParameter(gl.MAX_TEXTURE_SIZE),'贴图超过当前显卡支持的尺寸。')
  const t=gl.createTexture();textures.push(t);gl.bindTexture(gl.TEXTURE_2D,t)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
  const pot=!(im.width&(im.width-1))&&!(im.height&(im.height-1))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pot?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(pot)gl.generateMipmap(gl.TEXTURE_2D)
  ensure(gl.getError()===gl.NO_ERROR,'贴图上传失败，请缩小纹理尺寸。')
 }
 function buffer(k,v){let b=gl.createBuffer();buffers.push(b);if(v){gl.bindBuffer(k,b);gl.bufferData(k,v,gl.STATIC_DRAW)}return b}
 const mesh=D.map((_,i)=>({p:buffer(),uv:buffer(gl.ARRAY_BUFFER,D[i].uv),idx:buffer(gl.ELEMENT_ARRAY_BUFFER,D[i].indices)})),order=mesh.map((_,i)=>i)
 function part(i,isMask=false){
  const m=mesh[i];gl.bindTexture(gl.TEXTURE_2D,textures[0])
  gl.bindBuffer(gl.ARRAY_BUFFER,m.p);gl.bufferData(gl.ARRAY_BUFFER,D[i].xy,gl.DYNAMIC_DRAW);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0)
  gl.bindBuffer(gl.ARRAY_BUFFER,m.uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.idx)
  gl.uniform3fv(tint,D[i].color);gl.uniform3f(light,0,0,0)
  gl.uniform1f(op,D[i].opacity);gl.uniform1f(mask,isMask?.4:.001)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  gl.drawElements(gl.TRIANGLES,D[i].indices.length,gl.UNSIGNED_SHORT,0)
 }
 let depth=0
 const ph=model.height,pw=model.width
 function draw(){
  const area=Math.max(1,canvas.clientWidth*canvas.clientHeight),ratio=Math.min(2,Math.max(1,Math.sqrt(1900000/area)))
  const W=Math.max(1,Math.round(canvas.clientWidth*ratio)),H=Math.max(1,Math.round(canvas.clientHeight*ratio))
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
  const z=state.zoom,wide=pw/ph>.73
  let h=ph*(wide?[.5,.77,1.06][z]:[.3185,.4825,1.195][z]),w=pw*(wide?[.52,.78,1.05][z]:[.524,.662,.91][z])
  const next=Math.max(h,w*H/W)/(state.scale||1)
  depth=depth?depth+(next-depth)*.24:next
  let cy=-ph*.022+depth*.5;if(z===2)cy=ph*.5
  gl.uniform4f(cam,2/depth*H/W,-2/depth,-pw/depth*H/W+(state.dx||0)*.02,2*cy/depth-(state.dy||0)*.02)
  order.sort((i,j)=>D[i].order-D[j].order)
  for(const i of order){
   if(D[i].opacity<.001)continue
   if(D[i].masks.length){
    gl.enable(gl.STENCIL_TEST);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false)
    for(const k of D[i].masks)part(k,true)
    gl.colorMask(true,true,true,true);gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
   }
   part(i);if(D[i].masks.length)gl.disable(gl.STENCIL_TEST)
  }
 }
 const idx=Object.fromEntries(P.ids.map((id,i)=>[id,i])),val=Float32Array.from(P.defaultValues),target=Float32Array.from(val)
 const byName=new Map(P.ids.map(n=>[n.replaceAll('_','').toLowerCase(),n]))
 const param=k=>byName.get(('Param'+k).toLowerCase())
 const lips=data.lip.filter(n=>idx[n]!==undefined)
 const defaultMouth=param('MouthOpenY')||lips[0]||param('MouthOpen')||param('JawOpen')||param('LipOpen')
 
 const channels=['AngleX','AngleY','AngleZ','EyeLOpen','EyeROpen','MouthOpenY','MouthForm','EyeBallX','EyeBallY','BrowLY','BrowRY']
 const defaults=Object.fromEntries(channels.map(k=>[k,k==='MouthOpenY'?defaultMouth:param(k)]))
 const meta={id,names:exp.map(e=>e.name),params:P.ids,defaults,warn,ranges:P.ids.map((k,i)=>[P.minimumValues[i],P.maximumValues[i]])}
 function animate(ms,dt){
  const t=ms*.001,r=(ms-since)*.001,live=state.mode==='live'&&ms-update<1800&&Number.isFinite(state.q.MouthOpenY)
  const blink=clamp(Math.abs(t%4.26-3.04)*9-.18,0,1)
  let q={EyeLOpen:blink,EyeROpen:blink,AngleX:Math.sin(t*1.17)*2,AngleY:Math.sin(t*.78)*1.5,AngleZ:Math.sin(t*.93)*1.3}
  if(live)q={...q,...state.q}
  q.BodyAngleX=q.AngleX*.22;q.BodyAngleY=q.AngleY*.2;q.BodyAngleZ=q.AngleZ*.28
  q.Breath=.5-.5*Math.cos(1.57*t);if(param('HairFront2Y'))q.HairFront2Y=.72*twitch(t%7.25-.64)
  if(state.mode==='demo'){q=showcase(r%12);if(!param('HairFront2Y'))delete q.HairFront2Y}
  const voice=Number.isFinite(state.voice)&&ms-update<1500
  if(voice)q.MouthOpenY=state.voiceOnly||!live?state.voice:Math.max(state.voice,q.MouthOpenY)
  target.set(P.defaultValues)
  const bind=k=>state.map?.[k]||defaults[k]||param(k)
  const mouth=idx[bind('MouthOpenY')]
  for(const [k,v] of Object.entries(q)){
    let i=idx[bind(k)];if(!Number.isInteger(i)||!Number.isFinite(v))continue
    if(k==='MouthOpenY'||k==='EyeLOpen'||k==='EyeROpen')target[i]=P.minimumValues[i]+v*(P.maximumValues[i]-P.minimumValues[i])
    else if(k.startsWith('Angle')&&P.maximumValues[i]<=2)target[i]=v/(k==='AngleX'?23:14)*P.maximumValues[i]
    else target[i]=v
  }
  for(const p of exp[state.fx-1]?.paramsList||[]){
   let i=idx[p?.Id];if(!Number.isInteger(i)||!Number.isFinite(p.Value)||((live||voice||state.test)&&mouth===i))continue
   target[i]=p.Blend==='Multiply'?target[i]*p.Value:p.Blend==='Add'?target[i]+p.Value:p.Value
  }
  if(embedded&&pitchPreview){
   const t=(ms-pitchPreview.start)*.001
   let blend=(a,b)=>.5-.5*Math.cos(Math.PI*clamp((t-a)/(b-a),0,1))
   let v=pitchPreview.range[1]*(blend(0,.85)-blend(1.65,2.5))+pitchPreview.range[0]*(blend(2.5,3.35)-blend(4.15,5))
   for(const [k,x] of Object.entries({AngleX:0,AngleY:v,AngleZ:0,BodyAngleX:0,BodyAngleY:v*.2,BodyAngleZ:0})){
    let i=idx[bind(k)]
    if(Number.isInteger(i))target[i]=k==='AngleY'&&P.maximumValues[i]<=2?x/14*P.maximumValues[i]:x
   }
   if(t>5.1)pitchPreview=null
  }
  if(state.test&&mouth!=null)target[mouth]=P.maximumValues[mouth]
  for(let i=0;i<P.count;i++){
   let v=clamp(target[i],P.minimumValues[i],P.maximumValues[i])
   let rate=/Eye[LR]Open/.test(P.ids[i])?48:i===mouth?39:15
   val[i]+=(v-val[i])*(1-Math.exp(-dt*rate/(live?state.smooth||1:1)));P.values[i]=val[i]
  }
  step(dt)
  model.update();draw()
  if(embedded&&ms-lastMeter>65){
   lastMeter=ms
   notify({meter:true,mouth:mouth==null?null:(P.values[mouth]-P.minimumValues[mouth])/(P.maximumValues[mouth]-P.minimumValues[mouth]||1),angles:['AngleX','AngleY','AngleZ'].map(k=>P.values[idx[bind(k)]]||0),eye:[P.values[idx[bind('EyeLOpen')]],P.values[idx[bind('EyeROpen')]]]})
  }
 }
 return {dispose,animate,draw,meta}
 }catch(e){dispose();throw e}
}
let lastMeter=0,revision=0
async function switchRig(id){
 if(requested===id)return
 requested=id;const key=++revision
 if(rig?.meta.id===id){notify({ready:rig.meta});return}
 try{
  let data=await getData(id)
  if(key!==revision)return
  let next=create(id,data)
  rig?.dispose();rig=next;notify({ready:rig.meta})
 }catch(e){if(key===revision)notify({error:e.message,id,previous:rig?.meta.id})}
}
const feed=new EventSource('/motion'+(embedded?'?preview':''))
feed.onmessage=e=>{
 canvas.style.visibility='visible'
 let next=JSON.parse(e.data)
 if(!embedded)next.test=false
 if(next.mode!==state.mode)since=performance.now()
 if(next.bg!==state.bg&&!embedded){
  let b=next.bg||''
  document.documentElement.style.setProperty('background',/^#[a-fA-F0-9]{6}$/.test(b)?b:/^[a-f0-9]{32}$/.test(b)?'url("/asset/'+b+'/image.png") center / cover no-repeat':'transparent','important')
 }
 if(next.revision!==state.revision&&requested===next.id&&rig?.meta.id===next.id)notify({ready:rig.meta})
 state=next;update=performance.now()
 if(running)switchRig(state.id||builtin)
}
feed.onerror=()=>{if(!embedded){canvas.style.visibility='hidden';document.documentElement.style.setProperty('background','transparent','important');state.bg=''}state.mode='idle';state.fx=0}
window.testAlpha=()=>{
 rig.draw();let w=canvas.width,h=canvas.height,p=new Uint8Array(4*w*h)
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p)
 let coverage=[0,0,0];for(let j=3;j<p.length;j+=4)coverage[p[j]===0?0:p[j]===255?2:1]++
 return {coverage,corners:[p[3],p[4*w-1],p[(h-1)*w*4+3],p[p.length-1]],err:gl.getError()}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>location.reload(),1500)})
function frame(ms){
 const dt=clamp((ms-last)*.001,.001,.09);last=ms
 if(rig){rig.animate(ms,dt);canvas.dataset.ready='1';if(embedded)parent.desktopFrame?.(canvas,ms)}
}
function loop(ms){if(!embedded||!document.hidden)frame(ms);requestAnimationFrame(loop)}
if(embedded)setInterval(()=>{if(document.hidden)frame(performance.now())},33)
let running=false
setTimeout(()=>{running=true;switchRig(state.id||builtin);requestAnimationFrame(loop)},270)