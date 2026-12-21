'use strict'
const canvas=document.querySelector('#scene')
const ensure=(v,msg)=>{if(!v)throw Error(msg)}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,stencil:true,premultipliedAlpha:true})
ensure(gl,'无法创建 WebGL，请检查图形加速。')
let program=gl.createProgram()
function shader(kind,s){const sh=gl.createShader(kind);gl.shaderSource(sh,s);gl.compileShader(sh);ensure(gl.getShaderParameter(sh,gl.COMPILE_STATUS),gl.getShaderInfoLog(sh));gl.attachShader(program,sh)}
shader(gl.VERTEX_SHADER,'attribute vec2 a;attribute vec2 uv;uniform vec4 camera;varying vec2 st;void main(){gl_Position=vec4(a*camera.xy+camera.zw,0.,1.);st=uv;}')
shader(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 st;uniform sampler2D texture0;uniform float op;uniform float mask;uniform vec3 tint,light;void main(){vec4 c=texture2D(texture0,st);if(c.a<mask)discard;c.rgb*=tint;c.rgb+=(c.a-c.rgb)*light;gl_FragColor=c*op;}')
gl.linkProgram(program);ensure(gl.getProgramParameter(program,gl.LINK_STATUS),gl.getProgramInfoLog(program));gl.useProgram(program)
const a=gl.getAttribLocation(program,'a'),uv=gl.getAttribLocation(program,'uv'),uni=k=>gl.getUniformLocation(program,k),cam=uni('camera'),op=uni('op'),mask=uni('mask'),tint=uni('tint'),light=uni('light')
gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(uv);gl.enable(gl.BLEND)
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1)
function renderer(model,atlas){
 const imgs=[atlas],D=model.meshes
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
 
 
 function draw(scale,ox,oy,hidden,solo){
  const area=Math.max(1,canvas.clientWidth*canvas.clientHeight),ratio=Math.min(2,Math.max(1,Math.sqrt(1900000/area)))
  const W=Math.max(1,Math.round(canvas.clientWidth*ratio)),H=Math.max(1,Math.round(canvas.clientHeight*ratio))
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform4f(cam,2*scale/canvas.clientWidth,-2*scale/canvas.clientHeight,2*ox/canvas.clientWidth-1,1-2*oy/canvas.clientHeight)
  order.sort((i,j)=>D[i].order-D[j].order)
  for(const i of order){
   if(hidden.has(D[i].id)||(solo&&solo!==D[i].id)||D[i].opacity<.001)continue
   if(D[i].masks.length){
    gl.enable(gl.STENCIL_TEST);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false)
    for(const k of D[i].masks)part(k,true)
    gl.colorMask(true,true,true,true);gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
   }
   part(i);if(D[i].masks.length)gl.disable(gl.STENCIL_TEST)
  }
 }
 return {draw,dispose}
 }catch(e){dispose();throw e}
}
