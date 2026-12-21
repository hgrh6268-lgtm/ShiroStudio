'use strict'
// Two phase, separable cubic reconstruction in premultiplied RGBA.
// A tile reads a 2px border from the source, never from another filtered tile.
function doubleDetail(src,regions){
 const w=src.width,h=src.height,out=makeCanvas(w*2,h*2)
 ensure(Math.max(w,h)<=4096,'2 倍采样要求原贴图不超过 4096 × 4096')
 const ctx=out.getContext('2d'),input=src.getContext('2d'),data=input.getImageData(0,0,w,h).data
 const sample=(d,i,k)=>{
  const a=d[i],b=d[i+k],v=(-21*d[i-k]+223*a+61*b-7*d[i+2*k])/256
  return clamp(v,Math.min(a,b),Math.max(a,b))
 }
 const edges=(x,n)=>clamp(x,0,n-1)
 for(let y=0;y<h;y+=128)for(let x=0;x<w;x+=128){
  if(regions&&!regions.some(([x0,y0,x1,y1])=>x<x1&&x+128>x0&&y<y1&&y+128>y0))continue
  const a=Math.min(128,w-x),b=Math.min(128,h-y),stride=a*8,px=ctx.createImageData(2*a,2*b)
  const tmp=new Float32Array(stride*(b+4)),line=new Float32Array(4*(a+4))
  for(let j=0;j<b+4;j++){
   let r=w*edges(y+j-2,h)
   for(let i=0;i<a+4;i++){
    let p=4*(r+edges(x+i-2,w)),alpha=data[p+3]
    for(let c=0;c<3;c++)line[4*i+c]=data[p+c]*alpha/255
    line[4*i+3]=alpha
   }
   for(let i=0;i<2*a;i++)for(let c=0;c<4;c++)tmp[j*stride+4*i+c]=sample(line,8+4*(i>>1)+c,i&1?4:-4)
  }
  for(let j=0;j<2*b;j++)for(let i=0;i<2*a;i++){
   let p=((j>>1)+2)*stride+i*4,k=j&1?stride:-stride,q=j*stride+4*i
   let alpha=clamp(sample(tmp,p+3,k),0,255)
   px.data[q+3]=alpha
   if(alpha>.5)for(let c=0;c<3;c++){
    px.data[q+c]=sample(tmp,p+c,k)*255/alpha
   }
  }
  ctx.putImageData(px,x*2,y*2)
 }
 return out
}
