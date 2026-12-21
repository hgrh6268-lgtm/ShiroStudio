// Original Shiro monogram. Run npm ci, then node build.cjs from this folder.
const fs=require('node:fs'),path=require('node:path'),{Resvg}=require('@resvg/resvg-js')
process.chdir(__dirname)
const colors={Studio:['#354f76','#11213e'],Editor:['#8271ff','#4238c6']}
const mark="M 83 26 L 72 42 H 50 C 39 42 36 49 47 52 L 69 58 C 94 65 80 102 50 102 H 18 L 29 86 H 55 C 67 86 70 79 59 76 L 37 70 C 12 63 26 26 56 26 Z"
const sizes=[16,20,24,32,40,48,64,96,128,256]
for(const [app,[top,bottom]] of Object.entries(colors)){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs><linearGradient id="shiro" x2=".55" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect x="3" y="3" width="122" height="122" rx="31" fill="url(#shiro)"/><path transform="translate(12 0)" d="${mark}" fill="#fff"/></svg>`
 fs.writeFileSync(app+'.svg',svg)
 let header=Buffer.alloc(6+16*sizes.length),offset=header.length
 header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
 let images=sizes.map((size,i)=>{
  const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng()
  const start=6+i*16
  header[start]=header[start+1]=size%256
  header.writeUInt16LE(1,start+4);header.writeUInt16LE(32,start+6)
  header.writeUInt32LE(png.length,start+8);header.writeUInt32LE(offset,start+12)
  offset+=png.length
  return png
 })
 fs.writeFileSync(path.join('..',app,'Shiro.ico'),Buffer.concat([header,...images]))
 fs.writeFileSync(app+'.png',images.at(-1))
 const page=path.join('..',app,'ui','index.html')
 let html=fs.readFileSync(page,'utf8')
 if(app==='Editor')html=html.replace(/(<div class="logo">)<svg.*?<\/svg>/,'$1'+svg)
 else html=html.replace(/(<div class="brand">)(?:<svg.*?<\/svg>)?Shiro/,'$1'+svg+'Shiro')
 fs.writeFileSync(page,html)
}
