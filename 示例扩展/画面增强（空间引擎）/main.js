'use strict'
// 画面增强 · 空间引擎（Shiro 直播助手扩展）
// 所有画面处理都在这个插件里：着色器源码、画质档位、引擎常量、写实滤镜预设。
// 宿主程序只提供通用的后处理通道（studio.render 提交 GLSL 通道）与 FBO 运行器；
// 禁用或卸载本扩展后，直播助手回到纯原始渲染，不残留任何增强代码。
var QUALITY = { dlaa: 1, quality: 1.5, balanced: 1.7, performance: 2, ultra: 2.5 };
var ENGINE_NAMES = { fsr1: 'AMD FSR 1 · EASU + RCAS', nis: 'NVIDIA NIS · NVSharpen' };
var QUALITY_NAMES = { dlaa: '原生 1x · 仅锐化', quality: '质量 · 渲染 67%', balanced: '平衡 · 渲染 59%', performance: '性能 · 渲染 50%', ultra: '超级性能 · 渲染 40%' };
// 写实滤镜预设（0-1 原始单位，与旧版主界面一致）
var STYLES = {
  real:   { exposure: 1.06, temperature: 0.15, shadows: 0.16, highlights: 0.22, clarity: 0.62, glow: 0.22, vignette: 0.24, grain: 0.03 },
  cinema: { exposure: 0.94, temperature: 0.18, shadows: 0.06, highlights: 0.38, clarity: 0.48, glow: 0.42, vignette: 0.55, grain: 0.10 },
  soft:   { exposure: 1.18, temperature: 0.12, shadows: 0.55, highlights: 0.08, clarity: 0.10, glow: 0.55, vignette: 0.05, grain: 0.02 },
  cool:   { exposure: 0.95, temperature: -0.55, shadows: 0.06, highlights: 0.30, clarity: 0.45, glow: 0.08, vignette: 0.36, grain: 0.05 }
};
var NEUTRAL = { exposure: 1, temperature: 0, shadows: 0, highlights: 0, clarity: 0, glow: 0, vignette: 0, grain: 0 };
function clamp(x, lo, hi) { x = Number(x); if (!isFinite(x)) return lo; return Math.min(hi, Math.max(lo, x)); }

// ---- 通道 1：EASU 边缘自适应上采样（AMD FidelityFX FSR 1.0 的 EASU 算法，MIT 开源） ----
// 宿主会注入：tex、px、inSize、outSize、up；本插件提供：contrast、saturation、fxaa。
var EASU_FS = `precision highp float;varying vec2 st;uniform sampler2D tex;uniform vec2 inSize;uniform vec2 px;uniform float up,contrast,saturation,fxaa;
vec4 tap(vec2 o){return texture2D(tex,st+o*px);}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
float fl2(vec4 c){return c.g+0.5*(c.r+c.b);}
void accDir(inout vec2 dir,inout float len,float w,float lA,float lB,float lC,float lD,float lE){
 float dc=lD-lC,cb=lC-lB,dx=lD-lB;
 float ix=clamp(abs(dx)/max(max(abs(dc),abs(cb)),1e-5),0.,1.);
 dir.x+=dx*w;len+=ix*ix*w;
 float ec=lE-lC,ca=lC-lA,dy=lE-lA;
 float iy=clamp(abs(dy)/max(max(abs(ec),abs(ca)),1e-5),0.,1.);
 dir.y+=dy*w;len+=iy*iy*w;
}
void easuTap(inout vec4 aC,inout float aW,vec2 off,vec2 gd,vec2 gl,float lob,float clp,vec4 c){
 vec2 v=vec2(off.x*gd.x+off.y*gd.y,-off.x*gd.y+off.y*gd.x)*gl;
 float d2=min(dot(v,v),clp);
 float wB=0.4*d2-1.,wA=lob*d2-1.;
 wB*=wB;wA*=wA;wB=1.5625*wB-0.5625;
 float w=wB*wA;aC+=c*w;aW+=w;
}
vec4 easu(vec2 uv){
 vec2 pp=uv*inSize-0.5,fp=floor(pp),f=pp-fp;
 vec4 B=texture2D(tex,(fp+vec2(0.,-1.)+0.5)*px),C=texture2D(tex,(fp+vec2(1.,-1.)+0.5)*px),E=texture2D(tex,(fp+vec2(-1.,0.)+0.5)*px),F=texture2D(tex,(fp+vec2(0.,0.)+0.5)*px),G=texture2D(tex,(fp+vec2(1.,0.)+0.5)*px),H=texture2D(tex,(fp+vec2(2.,0.)+0.5)*px),I=texture2D(tex,(fp+vec2(-1.,1.)+0.5)*px),J=texture2D(tex,(fp+vec2(0.,1.)+0.5)*px),K=texture2D(tex,(fp+vec2(1.,1.)+0.5)*px),L=texture2D(tex,(fp+vec2(2.,1.)+0.5)*px),N=texture2D(tex,(fp+vec2(0.,2.)+0.5)*px),O=texture2D(tex,(fp+vec2(1.,2.)+0.5)*px);
 float bL=fl2(B),cL=fl2(C),eL=fl2(E),fL=fl2(F),gL=fl2(G),hL=fl2(H),iL=fl2(I),jL=fl2(J),kL=fl2(K),lL=fl2(L),nL=fl2(N),oL=fl2(O);
 vec2 dir=vec2(0.);float len=0.;
 accDir(dir,len,(1.-f.x)*(1.-f.y),bL,eL,fL,gL,jL);
 accDir(dir,len,f.x*(1.-f.y),cL,fL,gL,hL,kL);
 accDir(dir,len,(1.-f.x)*f.y,fL,iL,jL,kL,nL);
 accDir(dir,len,f.x*f.y,gL,jL,kL,lL,oL);
 float dr=dot(dir,dir);bool zro=dr<3.0517578125e-5;
 dir=zro?vec2(1.,0.):dir*inversesqrt(dr);
 len=len*0.5;len*=len;
 float stretch=dot(dir,dir)/max(abs(dir.x),abs(dir.y));
 vec2 gl=vec2(1.+(stretch-1.)*len,1.-0.5*len);
 float lob=0.5-0.29*len,clp=1./lob;
 vec4 mn4=min(min(F,G),min(J,K)),mx4=max(max(F,G),max(J,K));
 vec4 aC=vec4(0.);float aW=0.;
 easuTap(aC,aW,vec2(0.,-1.)-f,dir,gl,lob,clp,B);
 easuTap(aC,aW,vec2(1.,-1.)-f,dir,gl,lob,clp,C);
 easuTap(aC,aW,vec2(-1.,1.)-f,dir,gl,lob,clp,I);
 easuTap(aC,aW,vec2(0.,1.)-f,dir,gl,lob,clp,J);
 easuTap(aC,aW,vec2(0.,0.)-f,dir,gl,lob,clp,F);
 easuTap(aC,aW,vec2(-1.,0.)-f,dir,gl,lob,clp,E);
 easuTap(aC,aW,vec2(1.,1.)-f,dir,gl,lob,clp,K);
 easuTap(aC,aW,vec2(2.,1.)-f,dir,gl,lob,clp,L);
 easuTap(aC,aW,vec2(2.,0.)-f,dir,gl,lob,clp,H);
 easuTap(aC,aW,vec2(1.,0.)-f,dir,gl,lob,clp,G);
 easuTap(aC,aW,vec2(1.,2.)-f,dir,gl,lob,clp,O);
 easuTap(aC,aW,vec2(0.,2.)-f,dir,gl,lob,clp,N);
 vec4 c=clamp(aC/max(aW,1e-4),mn4,mx4);
 c.rgb=min(c.rgb,c.a);
 return c;
}
void main(){
 vec4 c=up>0.5?easu(st):tap(vec2(0.));
 float a=c.a;
 if(a<=0.001){gl_FragColor=vec4(0.);return;}
 vec3 u=c.rgb/a;
 u=(u-0.5)*contrast+0.5;
 u=mix(vec3(lum(u)),u,saturation);
 u=clamp(u,0.,1.);
 if(fxaa>0.5){
  vec4 e1=tap(vec2(1.,0.)),e2=tap(vec2(-1.,0.)),e3=tap(vec2(0.,1.)),e4=tap(vec2(0.,-1.));
  float lo=min(min(e1.a,e2.a),min(e3.a,e4.a));
  if(lo>a*0.9){
   vec3 q1=e1.rgb/max(e1.a,1e-4),q2=e2.rgb/max(e2.a,1e-4),q3=e3.rgb/max(e3.a,1e-4),q4=e4.rgb/max(e4.a,1e-4);
   float lc=lum(u);
   float hi=max(max(lum(q1),lum(q2)),max(lum(q3),lum(q4))),lw=min(min(lum(q1),lum(q2)),min(lum(q3),lum(q4)));
   float edge=max(hi-lc,lc-lw);
   if(edge>0.09){float k=clamp((edge-0.09)*2.4,0.,0.5);u=mix(u,(q1+q2+q3+q4)*0.25,k);}
  }
 }
 gl_FragColor=vec4(clamp(u,0.,1.)*a,a);
}`
// ---- 通道 2a：RCAS 对比度自适应锐化 + 写实滤镜色彩分级（AMD FidelityFX FSR 1.0，MIT 开源，alpha 安全） ----
// 宿主会注入：tex、px、seed；本插件提供：sharp、exposure、temperature、shadows、highlights、clarity、glow、vignette、grain。
var RCAS_FS = `precision highp float;varying vec2 st;uniform sampler2D tex;uniform vec2 px;uniform float sharp;
uniform float exposure,temperature,shadows,highlights,clarity,glow,vignette,grain,seed;
vec4 tap(vec2 o){return texture2D(tex,st+o*px);}
float fl2(vec3 c){return c.g+0.5*(c.r+c.b);}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 toLin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 toSrgb(vec3 c){return pow(max(c,0.),vec3(1./2.2));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 nb(vec2 o,vec3 fb,float a){vec4 t=tap(o);return t.a>a*0.5?t.rgb/t.a:fb;}
void main(){
 vec4 e4=texture2D(tex,st);float a=e4.a;
 if(a<=0.002){gl_FragColor=vec4(0.);return;}
 vec3 e=e4.rgb/a;
 vec3 res=e;
 if(sharp>0.0005){
  vec4 B=tap(vec2(0.,-1.)),D=tap(vec2(-1.,0.)),F=tap(vec2(1.,0.)),H=tap(vec2(0.,1.));
  vec3 b=B.rgb/max(B.a,1e-4),d=D.rgb/max(D.a,1e-4),f=F.rgb/max(F.a,1e-4),h=H.rgb/max(H.a,1e-4);
  if(B.a<a*0.5)b=e;if(D.a<a*0.5)d=e;if(F.a<a*0.5)f=e;if(H.a<a*0.5)h=e;
  float bR=b.r,dR=d.r,eR=e.r,fR=f.r,hR=h.r,bG=b.g,dG=d.g,eG=e.g,fG=f.g,hG=h.g,bB=b.b,dB=d.b,eB=e.b,fB=f.b,hB=h.b;
  float mnR=min(min(min(bR,dR),fR),hR),mxR=max(max(max(bR,dR),fR),hR);
  float mnG=min(min(min(bG,dG),fG),hG),mxG=max(max(max(bG,dG),fG),hG);
  float mnB=min(min(min(bB,dB),fB),hB),mxB=max(max(max(bB,dB),fB),hB);
  float hitMinR=min(mnR,eR)/max(4.*mxR,1e-6),hitMaxR=(1.-max(mxR,eR))/(4.*mnR-4.);
  float hitMinG=min(mnG,eG)/max(4.*mxG,1e-6),hitMaxG=(1.-max(mxG,eG))/(4.*mnG-4.);
  float hitMinB=min(mnB,eB)/max(4.*mxB,1e-6),hitMaxB=(1.-max(mxB,eB))/(4.*mnB-4.);
  float lobeR=max(-hitMinR,hitMaxR),lobeG=max(-hitMinG,hitMaxG),lobeB=max(-hitMinB,hitMaxB);
  float lobe=max(-0.1875,min(max(lobeR,max(lobeG,lobeB)),0.))*sharp;
  float rcpL=1./(4.*lobe+1.);
  res=clamp((lobe*(b+d+f+h)+e)*rcpL,0.,1.);
 }
 // ---- Neural Style grade: alpha-safe, straight colour, order = clarity -> light -> tone -> glow -> vignette -> grain ----
 if(clarity>0.0005){
  vec2 r=px*2.5;
  vec3 n=(nb(vec2(r.x,0.),res,a)+nb(vec2(-r.x,0.),res,a)+nb(vec2(0.,r.y),res,a)+nb(vec2(0.,-r.y),res,a))*0.25;
  res=clamp(res+(res-n)*(clarity*1.3),0.,1.);
 }
 if(abs(exposure-1.)>0.0005||abs(temperature)>0.0005){
  vec3 c=toLin(res);
  vec3 wb=vec3(1.+0.20*temperature,1.+0.015*temperature,1.-0.20*temperature);
  res=clamp(toSrgb(c*(exposure*wb)),0.,1.);
 }
 if(abs(shadows)>0.0005||abs(highlights)>0.0005){
  float l=clamp(lum(res),0.,1.);
  float sw=(1.-l)*(1.-l),hw=l*l;
  res=clamp(res+shadows*0.42*sw*vec3(1.,.97,.93)-highlights*0.42*hw*vec3(.93,.97,1.),0.,1.);
 }
 if(glow>0.0005){
  vec3 bl=(nb(vec2(4.*px.x,0.),res,a)+nb(vec2(-4.*px.x,0.),res,a)+nb(vec2(0.,4.*px.y),res,a)+nb(vec2(0.,-4.*px.y),res,a)
   +nb(vec2(3.*px.x,3.*px.y),res,a)+nb(vec2(-3.*px.x,3.*px.y),res,a)+nb(vec2(3.*px.x,-3.*px.y),res,a)+nb(vec2(-3.*px.x,-3.*px.y),res,a))*0.125;
  vec3 hi=max(bl-0.5,vec3(0.))*1.6;
  res=clamp(res+hi*glow,0.,1.);
 }
 if(vignette>0.0005){
  vec2 q=st-0.5;
  res*=clamp(1.-dot(q,q)*vignette*1.5,0.,1.);
 }
 if(grain>0.0005){
  float n=hash(gl_FragCoord.xy+seed*vec2(17.3,9.1))-0.5;
  res=clamp(res+n*grain*(1.-0.65*lum(res)),0.,1.);
 }
 gl_FragColor=vec4(res*a,a);
}`
// ---- 通道 2b：NVIDIA Image Scaling SDK v1.0.3 NVSharpen（MIT，Copyright 2022 NVIDIA） ----
// 四方向非锐化掩膜，用边缘图按方向加权；常量由锐化强度按 NIS_Config.h 的 SDR 路径计算。后接同一套写实滤镜。
var NVSHARPEN_FS = `precision highp float;varying vec2 st;uniform sampler2D tex;uniform vec2 px;
uniform float sharp,kDetectRatio,kDetectThres,kMinContrastRatio,kRatioNorm,kContrastBoost,kEps,kSharpStartY,kSharpScaleY,kSharpStrengthMin,kSharpStrengthScale,kSharpLimitMin,kSharpLimitScale;
uniform float exposure,temperature,shadows,highlights,clarity,glow,vignette,grain,seed;
float sat1(float x){return clamp(x,0.,1.);}
float getY(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec4 tap(vec2 o){return texture2D(tex,st+o*px);}
float lumaTap(vec2 o){vec4 c=tap(o);return getY(c.rgb/max(c.a,1e-4));}
float evalUSM(float a0,float a1,float a2,float a3,float a4,float ss,float sl){
 float y=-.6001*a1+1.2002*a2-.6001*a3;y*=ss;y=min(sl,max(-sl,y));
 float ac=max(max(a0,a1),a2)-min(min(a0,a1),a2),bc=max(max(a2,a3),a4)-min(min(a2,a3),a4);
 float cr=max(ac,bc)/(min(ac,bc)+kEps);
 return y*((1.-sat1((cr-kMinContrastRatio)*kRatioNorm))*kContrastBoost);
}
vec4 edgeMap(float p11,float p12,float p13,float p21,float p22,float p23,float p31,float p32,float p33){
 float g0=abs(p11+p12+p13-p31-p32-p33);
 float g45=abs(p21+p11+p12-p32-p33-p23);
 float g90=abs(p11+p21+p31-p13-p23-p33);
 float g135=abs(p21+p31+p32-p12-p13-p22);
 float gA=max(g0,g90),gB=max(g45,g135),sa=min(g0,g90),sb=min(g45,g135);
 if(gA+gB<=0.)return vec4(0.);
 float eA=min(gA/(gA+gB),1.),eB=1.-eA;
 bool cA=(gA>sa*kDetectRatio)&&(gA>kDetectThres)&&(gA>sb);
 bool cB=(gB>sb*kDetectRatio)&&(gB>kDetectThres)&&(gB>sa);
 float fA=(cA&&cB)?eA:1.,fB=(cA&&cB)?eB:1.;
 return vec4((cA&&(gA==g0))?fA:0.,(cA&&!(gA==g0))?fA:0.,(cB&&(gB==g45))?fB:0.,(cB&&!(gB==g45))?fB:0.);
}
vec3 toLin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 toSrgb(vec3 c){return pow(max(c,0.),vec3(1./2.2));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 nb(vec2 o,vec3 fb,float a){vec4 t=tap(o);return t.a>a*.5?t.rgb/t.a:fb;}
void main(){
 vec4 e4=texture2D(tex,st);float a=e4.a;
 if(a<=.002){gl_FragColor=vec4(0.);return;}
 vec3 e=e4.rgb/a,res=e;
 if(sharp>.0005){
  float p02=lumaTap(vec2(0.,-2.)),p11=lumaTap(vec2(-1.,-1.)),p12=lumaTap(vec2(0.,-1.)),p13=lumaTap(vec2(1.,-1.)),p20=lumaTap(vec2(-2.,0.)),p21=lumaTap(vec2(-1.,0.)),p22=lumaTap(vec2(0.,0.)),p23=lumaTap(vec2(1.,0.)),p24=lumaTap(vec2(2.,0.)),p31=lumaTap(vec2(-1.,1.)),p32=lumaTap(vec2(0.,1.)),p33=lumaTap(vec2(1.,1.)),p42=lumaTap(vec2(0.,2.));
  float sy=1.-sat1((p22-kSharpStartY)*kSharpScaleY);
  float ss=sy*kSharpStrengthScale+kSharpStrengthMin,sl=(sy*kSharpLimitScale+kSharpLimitMin)*p22;
  vec4 dir=vec4(evalUSM(lumaTap(vec2(0.,-2.)),p12,p22,p32,lumaTap(vec2(0.,2.)),ss,sl),
   evalUSM(lumaTap(vec2(-2.,0.)),p21,p22,p23,lumaTap(vec2(2.,0.)),ss,sl),
   evalUSM(p11,mix(p21,p12,.5),p22,mix(p32,p23,.5),p33,ss,sl),
   evalUSM(lumaTap(vec2(-1.,1.)),mix(p32,p21,.5),p22,mix(p23,p12,.5),p13,ss,sl));
  vec4 w=edgeMap(p11,p12,p13,p21,p22,p23,p31,p32,p33);
  res=clamp(res+dot(dir,w),0.,1.);
 }
 if(clarity>.0005){vec2 r=px*2.5;vec3 n=(nb(vec2(r.x,0.),res,a)+nb(vec2(-r.x,0.),res,a)+nb(vec2(0.,r.y),res,a)+nb(vec2(0.,-r.y),res,a))*.25;res=clamp(res+(res-n)*(clarity*1.3),0.,1.);}
 if(abs(exposure-1.)>.0005||abs(temperature)>.0005){vec3 c=toLin(res);vec3 wb=vec3(1.+.20*temperature,1.+.015*temperature,1.-.20*temperature);res=clamp(toSrgb(c*(exposure*wb)),0.,1.);}
 if(abs(shadows)>.0005||abs(highlights)>.0005){float l=clamp(lum(res),0.,1.);float sw=(1.-l)*(1.-l),hw=l*l;res=clamp(res+shadows*.42*sw*vec3(1.,.97,.93)-highlights*.42*hw*vec3(.93,.97,1.),0.,1.);}
 if(glow>.0005){vec3 bl=(nb(vec2(4.*px.x,0.),res,a)+nb(vec2(-4.*px.x,0.),res,a)+nb(vec2(0.,4.*px.y),res,a)+nb(vec2(0.,-4.*px.y),res,a)+nb(vec2(3.*px.x,3.*px.y),res,a)+nb(vec2(-3.*px.x,3.*px.y),res,a)+nb(vec2(3.*px.x,-3.*px.y),res,a)+nb(vec2(-3.*px.x,-3.*px.y),res,a))*.125;vec3 hi=max(bl-.5,vec3(0.))*1.6;res=clamp(res+hi*glow,0.,1.);}
 if(vignette>.0005){vec2 q=st-.5;res*=clamp(1.-dot(q,q)*vignette*1.5,0.,1.);}
 if(grain>.0005){float n=hash(gl_FragCoord.xy+seed*vec2(17.3,9.1))-.5;res=clamp(res+n*grain*(1.-.65*lum(res)),0.,1.);}
 gl_FragColor=vec4(res*a,a);
}`

// NIS SDR 常量：由锐化强度 [0,1] 推出，对应 NIS_Config.h 的 NVScalerUpdateConfig（SDR 路径）。
function nisConst(sharpness) {
  var s = clamp(sharpness, 0, 1) - .5, Max = s >= 0 ? 1.25 : 1.75, Min = s >= 0 ? 1.25 : 1, Limit = s >= 0 ? 1.25 : 1;
  var sMin = Math.max(0, .4 + s * Min * 1.2), sMax = 1.6 + s * Max * 1.8, lMin = Math.max(.1, .14 + s * Limit * .32), lMax = .5 + s * Limit * .6;
  return {
    kDetectRatio: 2 * 1127 / 1024, kDetectThres: 64 / 1024, kMinContrastRatio: 2, kRatioNorm: 1 / (10 - 2), kContrastBoost: 1, kEps: 1 / 255,
    kSharpStartY: .45, kSharpScaleY: 1 / (.9 - .45), kSharpStrengthMin: sMin, kSharpStrengthScale: sMax - sMin, kSharpLimitMin: lMin, kSharpLimitScale: lMax - lMin
  };
}
// 写实滤镜：总强度缩放全部项；风格为 off 或未知时返回中性值（等同只有空间引擎，不做调色）。
function grade(style, intensity) {
  var base = STYLES[style];
  if (!base) return NEUTRAL;
  var k = clamp(intensity == null ? 100 : intensity, 0, 100) / 100;
  return {
    exposure: 1 + (base.exposure - 1) * k, temperature: base.temperature * k, shadows: base.shadows * k, highlights: base.highlights * k,
    clarity: base.clarity * k, glow: base.glow * k, vignette: base.vignette * k, grain: base.grain * k
  };
}
function build(s) {
  s = s || {};
  var engine = s.engine === 'fsr1' || s.engine === 'nis' ? s.engine : 'off';
  if (engine === 'off') return { ss: 1, sr: 1, post: { passes: [] } };
  var sr = QUALITY[s.quality] || QUALITY.quality;
  var sharp = clamp(s.sharp == null ? 50 : s.sharp, 0, 100) / 100;
  var g = grade(s.style, s.intensity);
  var passes = [{ frag: EASU_FS, uniforms: { contrast: 1, saturation: 1, fxaa: 0 } }];
  var second = { sharp: sharp, exposure: g.exposure, temperature: g.temperature, shadows: g.shadows, highlights: g.highlights, clarity: g.clarity, glow: g.glow, vignette: g.vignette, grain: g.grain };
  if (engine === 'nis') {
    var k = nisConst(sharp);
    for (var key in k) second[key] = k[key];
    passes.push({ frag: NVSHARPEN_FS, uniforms: second });
  } else {
    passes.push({ frag: RCAS_FS, uniforms: second });
  }
  return { ss: 1.5, sr: sr, post: { passes: passes } };
}
function describe(s) {
  s = s || {};
  if (s.engine !== 'fsr1' && s.engine !== 'nis') return '原始渲染';
  var r = build(s);
  return (ENGINE_NAMES[s.engine] || s.engine) + ' · ' + (QUALITY_NAMES[s.quality] || '质量') + ' · 放大 ' + r.sr.toFixed(2) + '× · 锐化 ' + Math.round(clamp(s.sharp == null ? 50 : s.sharp, 0, 100)) + '%';
}
// 顶部「画面增强」按钮走命令 toggle：不改主程序，用原有 studio.ui 的“按钮绑定插件命令”能力做快捷开关。
var quickOff = false;
function onInit(info, ctx) { quickOff = false; return { render: build(ctx && ctx.settings) }; }
function onSettings(values) { quickOff = false; return { render: build(values) }; }
function onCommand(id, ctx) {
  var s = (ctx && ctx.settings) || {};
  if (id === 'off') { quickOff = true; return { message: '已关闭画面增强，恢复原始渲染。', render: { ss: 1, sr: 1, post: { passes: [] } } }; }
  if (id === 'toggle') {
    if (!quickOff && (s.engine === 'fsr1' || s.engine === 'nis')) {
      quickOff = true;
      return { message: '画面增强已关闭（再点一次顶部「画面增强」按钮可恢复）。', render: { ss: 1, sr: 1, post: { passes: [] } } };
    }
    quickOff = false;
    var r = build(s);
    if (!r.post.passes.length) return { message: '已恢复，但当前画质引擎设置为「原始渲染」，请到「扩展」卡片里选一个引擎。', render: r };
    return { message: '画面增强已开启：' + describe(s), render: r };
  }
  if (id === 'apply') {
    quickOff = false;
    var r2 = build(s);
    if (!r2.post.passes.length) return { message: '当前引擎设置为「原始渲染」，没有启用空间引擎。', render: r2 };
    return { message: '画面增强已应用：' + describe(s), render: r2 };
  }
  return {};
}