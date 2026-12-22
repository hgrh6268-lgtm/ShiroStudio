'use strict'
const canvas=document.querySelector('canvas'),embedded=window!==top
function notify(info){if(embedded)parent.postMessage(info,location.origin)}
const builtin='shiro'
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
function ensure(ok,message){if(!ok)throw Error(message)}
function image(url){return new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('贴图解码失败'));im.src=url})}
async function read(url){let res=await fetch(url);ensure(res.ok,'找不到已导入的模型，请重新导入');return res}
async function getData(id,standard=false){
 ensure(id===builtin||/^[a-f0-9]{32}$/.test(id),'模型标识无效')
 const base='/asset/'+id+'/'
 const [spec,bytes,atlas]=await Promise.all([
  read(base+'model.json').then(r=>r.json()),read(base+'mesh.bin').then(r=>r.arrayBuffer()),image(base+'texture.png'+(standard?'?standard':''))
 ])
 return {spec,bytes,imgs:[atlas],exp:spec.expressions||[],lip:[],warn:[atlas.width+' × '+atlas.height+(standard?' 兼容贴图':' 贴图')]}
}
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,stencil:true,premultipliedAlpha:true})
if(!gl)notify({error:'无法创建 WebGL，请检查图形加速。'})
let program=gl.createProgram()
function shader(kind,s){const sh=gl.createShader(kind);gl.shaderSource(sh,s);gl.compileShader(sh);ensure(gl.getShaderParameter(sh,gl.COMPILE_STATUS),gl.getShaderInfoLog(sh));gl.attachShader(program,sh)}
shader(gl.VERTEX_SHADER,'attribute vec2 a;attribute vec2 uv;uniform vec4 camera;varying vec2 st;void main(){gl_Position=vec4(a*camera.xy+camera.zw,0.,1.);st=uv;}')
shader(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 st;uniform sampler2D texture0;uniform float op;uniform float mask;uniform vec3 tint,light;uniform vec2 texel;uniform float strength;void main(){vec4 c=texture2D(texture0,st);if(c.a<mask)discard;if(strength>0.0&&c.a>0.995){vec4 m=0.25*(texture2D(texture0,st+texel.xy)+texture2D(texture0,st-texel.xy)+texture2D(texture0,st+vec2(texel.x,-texel.y))+texture2D(texture0,st-vec2(texel.x,-texel.y)));if(m.a>0.995)c.rgb=clamp(c.rgb+clamp((c.rgb-m.rgb)*strength,-0.035,0.035),0.,c.a);}c.rgb*=tint;c.rgb+=(c.a-c.rgb)*light;gl_FragColor=c*op;}')
gl.linkProgram(program);ensure(gl.getProgramParameter(program,gl.LINK_STATUS),gl.getProgramInfoLog(program));gl.useProgram(program)
const a=gl.getAttribLocation(program,'a'),uv=gl.getAttribLocation(program,'uv'),uni=k=>gl.getUniformLocation(program,k),cam=uni('camera'),op=uni('op'),mask=uni('mask'),tint=uni('tint'),light=uni('light')
gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(uv);gl.enable(gl.BLEND)
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1)
// ---- v0.13.0: plugin post-processing ----
// The core renderer ships no enhancement algorithm of its own. Running extensions holding the
// studio.render permission hand a generic post chain to the host, published at GET /ext-render:
//   { sr, ss, post: { passes: [ { frag, uniforms } ] } }
// Each pass is a plain WebGL1 fragment shader with `varying vec2 st;` and `uniform sampler2D tex;`.
// The host injects tex, px, inSize, outSize, up, seed/time and every numeric uniform the pass lists;
// pass 0 reads the scene texture, middle passes ping-pong through FBOs, the last draws to the canvas.
// Without an extension the scene renders straight to the canvas, exactly like the original app.
let postCfg={sr:1,ss:1,passes:[],error:''}
const post=(()=>{
 const VS='attribute vec2 a;attribute vec2 uv;varying vec2 st;void main(){gl_Position=vec4(a,0.,1.);st=uv;}'
 const mk=(kind,src)=>{const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);ensure(gl.getShaderParameter(sh,gl.COMPILE_STATUS),gl.getShaderInfoLog(sh));return sh}
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
 const uvBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,uvBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW)
 function bindQ(loc){
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(loc.a);gl.vertexAttribPointer(loc.a,2,gl.FLOAT,false,0,0)
  gl.bindBuffer(gl.ARRAY_BUFFER,uvBuf);gl.enableVertexAttribArray(loc.uv);gl.vertexAttribPointer(loc.uv,2,gl.FLOAT,false,0,0)
 }
 function release(loc){
  if(loc.a!==a&&loc.a!==uv)gl.disableVertexAttribArray(loc.a)
  if(loc.uv!==a&&loc.uv!==uv)gl.disableVertexAttribArray(loc.uv)
  gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(uv)
 }
 let tex=null,fbo=null,srb=null,tw=0,th=0
 function ensureTarget(W,H){
  if(tex&&tw===W&&th===H)return
  if(!tex){tex=gl.createTexture();fbo=gl.createFramebuffer();srb=gl.createRenderbuffer()}
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.bindRenderbuffer(gl.RENDERBUFFER,srb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.STENCIL_INDEX8,W,H)
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,srb)
  ensure(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,'后处理缓冲不可用，请降低渲染画质。')
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);tw=W;th=H
 }
 const mids=[]
 function ensureMid(i,W,H){
  while(mids.length<=i)mids.push({tex:null,fbo:null,w:0,h:0})
  const m=mids[i];if(m.tex&&m.w===W&&m.h===H)return m
  if(!m.tex){m.tex=gl.createTexture();m.fbo=gl.createFramebuffer()}
  gl.bindTexture(gl.TEXTURE_2D,m.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER,m.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,m.tex,0)
  ensure(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,'后处理缓冲不可用，请降低渲染画质。')
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);m.w=W;m.h=H;return m
 }
 function begin(W,H){ensureTarget(W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,W,H)}
 const programs=new Map()
 function compile(frag){
  const hit=programs.get(frag);if(hit)return hit
  const p=gl.createProgram()
  gl.attachShader(p,mk(gl.VERTEX_SHADER,VS));gl.attachShader(p,mk(gl.FRAGMENT_SHADER,frag))
  gl.linkProgram(p);ensure(gl.getProgramParameter(p,gl.LINK_STATUS),gl.getProgramInfoLog(p))
  const loc={prog:p,a:gl.getAttribLocation(p,'a'),uv:gl.getAttribLocation(p,'uv'),tex:null,px:null,inSize:null,outSize:null,up:null,times:[],extras:[]}
  const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)
  for(let i=0;i<n;i++){
   const info=gl.getActiveUniform(p,i);if(!info)continue
   const u=gl.getUniformLocation(p,info.name)
   if(info.name==='tex')loc.tex=u
   else if(info.name==='px')loc.px=u
   else if(info.name==='inSize')loc.inSize=u
   else if(info.name==='outSize')loc.outSize=u
   else if(info.name==='up')loc.up=u
   else if(info.name==='seed'||info.name==='time')loc.times.push(u)
   else loc.extras.push({name:info.name,loc:u})
  }
  programs.set(frag,loc);return loc
 }
 function configure(raw){
  const next={sr:1,ss:1,passes:[],error:''}
  try{
   if(raw&&typeof raw==='object'){
    const sr=+raw.sr,ss=+raw.ss
    if(Number.isFinite(sr))next.sr=clamp(sr,1,3)
    if(Number.isFinite(ss))next.ss=clamp(ss,1,2)
    const list=raw.post&&Array.isArray(raw.post.passes)?raw.post.passes:[]
    if(list.length>4)throw Error('后处理通道超过 4 个')
    for(const pass of list){
     if(!pass||typeof pass.frag!=='string'||pass.frag.length>65536)throw Error('后处理着色器无效')
     const uniforms={}
     for(const k of Object.keys(pass.uniforms||{})){const v=pass.uniforms[k];if(typeof v==='number'&&Number.isFinite(v))uniforms[k]=v}
     next.passes.push({loc:compile(pass.frag),uniforms})
    }
   }
  }catch(err){next.passes=[];next.error=String(err.message||err);console.warn('扩展后处理已停用：'+next.error)}
  postCfg=next
  return next
 }
 function run(W,H,passes,seed){
  gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND)
  let inTex=tex,inW=tw,inH=th
  for(let i=0;i<passes.length;i++){
   const pass=passes[i],loc=pass.loc,last=i===passes.length-1
   let outTex=null
   if(last)gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   else{const m=ensureMid(i,W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,m.fbo);outTex=m.tex}
   gl.viewport(0,0,W,H)
   gl.useProgram(loc.prog);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,inTex)
   if(loc.tex)gl.uniform1i(loc.tex,0)
   if(loc.px)gl.uniform2f(loc.px,1/inW,1/inH)
   if(loc.inSize)gl.uniform2f(loc.inSize,inW,inH)
   if(loc.outSize)gl.uniform2f(loc.outSize,W,H)
   if(loc.up)gl.uniform1f(loc.up,inW!==W||inH!==H?1:0)
   for(const u of loc.times)gl.uniform1f(u,seed)
   for(const e of loc.extras)gl.uniform1f(e.loc,typeof pass.uniforms[e.name]==='number'?pass.uniforms[e.name]:0)
   bindQ(loc);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);release(loc)
   inTex=outTex;inW=W;inH=H
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.BLEND);gl.useProgram(program)
 }
 return {begin,run,configure}
})()
let postSig='',postManual=false
if(embedded)window.setPostConfig=raw=>{postManual=true;post.configure(raw)}
function refreshPost(){
 if(postManual)return
 fetch('/ext-render',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{
  if(!t||t===postSig)return
  postSig=t
  try{post.configure(JSON.parse(t))}catch{post.configure(null)}
 }).catch(()=>{})
}
refreshPost();setInterval(refreshPost,700)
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
 function upload(im){
  ensure(Math.max(im.width,im.height)<=gl.getParameter(gl.MAX_TEXTURE_SIZE),'贴图超过当前显卡支持的尺寸。')
  const t=gl.createTexture();textures.push(t);gl.bindTexture(gl.TEXTURE_2D,t)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
  const pot=!(im.width&(im.width-1))&&!(im.height&(im.height-1))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pot?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(pot)gl.generateMipmap(gl.TEXTURE_2D)
  ensure(gl.getError()===gl.NO_ERROR,'贴图上传失败，请缩小纹理尺寸。')
 }
 for(const im of imgs)upload(im)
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
 const anchors=ShiroWear.bind(model),art=new Map(),quad=buffer(),st=buffer(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]))
 const netST=anchors&&buffer(gl.ARRAY_BUFFER,anchors.netUV)
 function wear(key,opt){
  if(!opt?.on)return
  if(!art.has(key)){
   upload(ShiroWear.paint(key))
   art.set(key,textures[textures.length-1])
  }
  gl.bindTexture(gl.TEXTURE_2D,art.get(key))
  const shape=key==='sockSkin'?'sock':key
  const xy=anchors.quad(shape,opt)
  gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,xy,gl.DYNAMIC_DRAW);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0)
  gl.bindBuffer(gl.ARRAY_BUFFER,shape==='sock'?netST:st);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0)
  gl.uniform3f(tint,1,1,1);gl.uniform3f(light,0,0,0);gl.uniform1f(op,1);gl.uniform1f(mask,.001)
  gl.uniform1f(strength,0)
  // Source-atop compositing keeps the original anti-aliased hair silhouette.
  if(key==='shorts')gl.blendFuncSeparate(gl.DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE)
  else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  gl.drawArrays(gl.TRIANGLE_STRIP,0,xy.length/2)
  if(key==='shorts')gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  gl.uniform1f(strength,state.quality==='eco'?0:clamp(state.detail||0,0,.5))
 }
 let depth=0
 const ph=model.height,pw=model.width
 const maxDim=Math.min(8192,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
 const texel=uni('texel'),strength=uni('strength'),tw=imgs[0].width,th=imgs[0].height
 const follow=createFollow(),body=Object.hasOwn(spec.parameters,'ParamReachX')
 function draw(skipBand=false){
  const cfg=postCfg,passOn=cfg.passes.length>0
  const srOn=passOn&&cfg.sr>1.001
  const ss=passOn?Math.max(cfg.ss||1.5,1.5):1
  const area=Math.max(1,canvas.clientWidth*canvas.clientHeight)
  const budget={eco:921600,qhd:3686400,uhd:8294400}[state.quality]
  const scale=state.quality==='custom'?clamp(state.renderScale||1,.5,4):budget?Math.min(6,Math.sqrt(budget/area)):Math.min(2,Math.max(1,Math.sqrt(1900000/area)))
  const ratio=Math.min(scale*ss,Math.sqrt((passOn?10500000:8400000)/area),maxDim/Math.max(1,canvas.clientWidth,canvas.clientHeight))
  gl.uniform2f(texel,.85/tw,.85/th)
  gl.uniform1f(strength,state.quality==='eco'?0:clamp(state.detail||0,0,.5))
  const W=Math.max(1,Math.round(canvas.clientWidth*ratio)),H=Math.max(1,Math.round(canvas.clientHeight*ratio))
  // A plugin post chain renders the scene at 1/sr and rebuilds it to W x H with its own shader passes;
  // without one the canvas keeps full resolution.
  const sw=passOn&&srOn?Math.max(1,Math.round(W/cfg.sr)):W,sh=passOn&&srOn?Math.max(1,Math.round(H/cfg.sr)):H
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  if(passOn)post.begin(sw,sh);else{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H)}
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
  gl.viewport(0,0,sw,sh)
  const z=state.zoom,wide=pw/ph>.73
  let h=ph*(wide?[.5,.77,1.06][z]:[.3185,.4825,1.195][z]),w=pw*(wide?[.52,.78,1.05][z]:[.524,.662,.91][z])
  const outfit=anchors&&state.id===id?state.wear:null
  const hat=outfit?.hat?.on,sock=outfit?.sock?.on&&anchors.hasMouth,shorts=outfit?.shorts?.on
  const covered=hat||sock||shorts
  // Reserve room for the pompom throughout a side lean. Fixed framing avoids
  // camera movement with each frame of the face tracker.
  const margin=hat?Math.max(0,outfit.hat.size-100)*2.6+Math.abs(outfit.hat.x):0
  if(hat&&z!==2){w=Math.max(w,812+2*margin);h=Math.max(h,760)}
  if(sock&&z!==2){w=Math.max(w,740);h=Math.max(h,740)}
  const next=Math.max(h,w*sh/sw)/(state.scale||1)
  depth=depth?depth+(next-depth)*.24:next
  const top=hat?Math.max(0,87+1.65*(outfit.hat.size-100)-outfit.hat.y):sock?66:0
  const cy=z===2?ph*.5:-ph*.022+depth*.5-top
  const cx=pw*.5+(hat&&z!==2?28:0)
  const c0=2/depth*sh/sw,c1=-2/depth,c2=-2*cx/depth*sh/sw+(state.dx||0)*.02,c3=2*cy/depth-(state.dy||0)*.02
  gl.uniform4f(cam,c0,c1,c2,c3)
  order.sort((i,j)=>D[i].order-D[j].order)
  let frameBehindHair=outfit?.glasses?.on&&!sock,skinPending=sock
  for(const i of order){
   if(frameBehindHair&&D[i].order>250){wear('glasses',outfit.glasses);frameBehindHair=false}
   // Let the original ear animate through the open side.
   if(covered&&anchors.tucked(D[i],covered,sock,shorts))continue
   if(sock&&D[i].order>=100&&skinPending){wear('sockSkin',outfit.sock);skinPending=false}
   if(sock&&D[i].id==='ArtMeshFace')continue
   if(D[i].opacity<.001)continue
   if(D[i].masks.length){
    gl.enable(gl.STENCIL_TEST);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false)
    for(const k of D[i].masks)part(k,true)
    gl.colorMask(true,true,true,true);gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
   }
   part(i);if(D[i].masks.length)gl.disable(gl.STENCIL_TEST)
  }
  if(outfit){
   if(frameBehindHair)wear('glasses',outfit.glasses)
   if(sock){
    wear('sock',outfit.sock)
    wear('glasses',outfit.glasses)
   }
   if(shorts&&!skipBand)wear('shorts',outfit.shorts)
   wear('whiskers',outfit.whiskers)
   if(anchors.hasMouth)wear('pop',outfit.pop)
   wear('hat',outfit.hat)
  }
  if(passOn)post.run(W,H,cfg.passes,performance.now()*.001)
 }
 const idx=Object.fromEntries(P.ids.map((id,i)=>[id,i])),val=Float32Array.from(P.defaultValues),target=Float32Array.from(val)
 const byName=new Map(P.ids.map(n=>[n.replaceAll('_','').toLowerCase(),n]))
 const param=k=>byName.get(('Param'+k).toLowerCase())
 const lips=data.lip.filter(n=>idx[n]!==undefined)
 const defaultMouth=param('MouthOpenY')||lips[0]||param('MouthOpen')||param('JawOpen')||param('LipOpen')
 
 const channels=['AngleX','AngleY','AngleZ','EyeLOpen','EyeROpen','MouthOpenY','MouthForm','EyeBallX','EyeBallY','BrowLY','BrowRY']
 const defaults=Object.fromEntries(channels.map(k=>[k,k==='MouthOpenY'?defaultMouth:param(k)]))
 const meta={id,wearable:!!anchors,wearMouth:!!anchors?.hasMouth,names:exp.map(e=>e.name),params:P.ids,defaults,warn,ranges:P.ids.map((k,i)=>[P.minimumValues[i],P.maximumValues[i]])}
 function animate(ms,dt){
  const t=ms*.001,r=(ms-since)*.001,live=state.mode==='live'&&ms-update<1800&&Number.isFinite(state.q.MouthOpenY)
  const blink=clamp(Math.abs(t%4.26-3.04)*9-.18,0,1)
  let q={EyeLOpen:blink,EyeROpen:blink,AngleX:Math.sin(t*1.17)*2,AngleY:Math.sin(t*.78)*1.5,AngleZ:Math.sin(t*.93)*1.3}
  if(live)q={...q,...state.q}
  q.BodyAngleX=q.AngleX*.22;q.BodyAngleY=q.AngleY*.2;q.BodyAngleZ=q.AngleZ*.28
  q.Breath=.5-.5*Math.cos(1.57*t);if(param('HairFront2Y'))q.HairFront2Y=.72*twitch(t%7.25-.64)
  if(state.mode==='demo'){q=showcase(r%12);if(!param('HairFront2Y'))delete q.HairFront2Y}
  if(body){
   const movement=state.mode==='demo'?followDemo(r%12):live?{shift:state.shift,approach:state.approach}:{}
   q.BodyAngleX=q.AngleX*.28;q.BodyAngleY=q.AngleY*.23;q.BodyAngleZ=q.AngleZ*.31
   Object.assign(q,follow(q,dt,{...state.follow,...movement}))
  }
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
   for(const [k,x] of Object.entries({AngleX:0,AngleY:v,AngleZ:0,BodyAngleX:0,BodyAngleY:v*.23,BodyAngleZ:0,ChinLift:Math.max(0,v/20)**1.35*(state.follow?.lift??1),ReachX:0,ReachZ:0,FringeLift:.72*v/20*(state.follow?.fringe??1)})){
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
   notify({meter:true,reach:body?P.values[idx.ParamReachX]:null,approach:P.values[idx.ParamReachZ]??0,resolution:canvas.width+' × '+canvas.height,mouth:mouth==null?null:(P.values[mouth]-P.minimumValues[mouth])/(P.maximumValues[mouth]-P.minimumValues[mouth]||1),angles:['AngleX','AngleY','AngleZ'].map(k=>P.values[idx[bind(k)]]||0),eye:[P.values[idx[bind('EyeLOpen')]],P.values[idx[bind('EyeROpen')]]]})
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
  let next
  const standard=id===builtin&&gl.getParameter(gl.MAX_TEXTURE_SIZE)<8192
  try{
   const data=await getData(id,standard)
   if(key!==revision)return
   next=create(id,data)
  }catch(err){
   if(standard||id!==builtin||gl.isContextLost())throw err
   const data=await getData(id,true)
   if(key!==revision)return
   next=create(id,data)
  }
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
window.testAlpha=(checkBand=false)=>{
 rig.draw();let w=canvas.width,h=canvas.height,p=new Uint8Array(4*w*h)
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p)
 if(checkBand){
  ensure(state.wear?.shorts?.on,'未收到头巾开关')
  const bare=new Uint8Array(p.length)
  rig.draw(true);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bare)
  let painted=0
  for(let i=0;i<p.length;i+=4){
   if(p[i+3]!==bare[i+3])throw Error('头巾改变了角色轮廓')
   if(Math.abs(p[i]-bare[i])>6)painted++
  }
  ensure(painted>500,'头巾未显示')
  rig.draw()
 }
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
if(embedded&&location.port==='17847')window.redrawDemo=()=>rig?.draw()
