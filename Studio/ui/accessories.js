'use strict'
// Local vector art. Bake each accessory once on demand, then move its quad
// with the deformed landmarks. Coordinates are in the original artwork.
const ShiroWear=(()=>{
 const boxes={hat:[-175,-219,455,337],glasses:[-144,-51,288,104],whiskers:[-150,-28,300,66],pop:[-20,-24,184,194],shorts:[-214,-152,428,298],sock:[-222,-348,444,484]}
 function paint(key){
  const canvas=document.createElement('canvas')
  canvas.width=key==='pop'?512:1024;canvas.height=['hat','shorts','sock'].includes(key)?1024:512
  const c=canvas.getContext('2d'),[x,y,w,h]=boxes[key==='sockSkin'?'sock':key]
  c.scale(canvas.width/w,canvas.height/h);c.translate(-x,-y)
  c.lineJoin=c.lineCap='round'
  function gradient(x,y,u,v,...colors){
   const g=c.createLinearGradient(x,y,u,v)
   colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
   return g
  }
  function path(d,fill,stroke,lw=1){
   const p=new Path2D(d)
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke(p)}
  }
  function dot(x,y,r,fill,stroke,lw){
   path('M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0',fill,stroke,lw)
  }
  function diamond(x,y,r,color){
   c.save();c.translate(x,y);c.scale(r,r)
   path('M0 -1 Q.08 -.07 .72 0 Q.08 .07 0 1 Q-.08 .07 -.72 0 Q-.08 -.07 0 -1Z',color)
   c.restore()
  }
  if(key==='pop'){
   // The candy rim touches the mouth at (0,0). The bare end points down.
   path('M18 16 L138 144',null,'#835761',7.2)
   path('M18 16 L138 144',null,'#fff9e9',4.8)
   path('M36 34 L138 142',null,'#fff',1.4)
   c.save();c.translate(18,16);c.scale(.61,.61);c.rotate(-.24)
   dot(0,0,46,'#ec586a','#793144',2.6)
   const rainbow=['#fa4560','#ff912a','#ffdb53','#74d878','#41bcf4','#9d74ee','#ff79b8']
   // Seven curved sugar ribbons, each with a cool edge and a hot highlight.
   const spiral=(i,dr)=>{
    let result=''
    for(let j=0;j<=90;j++){
     const r=45*j/90,t=(i+dr)*2*Math.PI/7+r*.085
     result+=(j?' L':'M')+r*Math.cos(t)+' '+r*Math.sin(t)
    }
    return result
   }
   for(let i=0;i<7;i++){
    const strip=new Path2D()
    for(let j=0;j<=180;j++){
     const r=45*(1-Math.abs(j-90)/90),t=(i+(j>90?1.01:0))*2*Math.PI/7+r*.085
     strip.lineTo(r*Math.cos(t),r*Math.sin(t))
    }
    strip.closePath();c.fillStyle=rainbow[i];c.fill(strip)
   }
   for(let i=0;i<7;i++){
    path(spiral(i,0),null,'#68134348',2.2);path(spiral(i,.095),null,'#fffbd7be',1.6)
   }
   const glaze=c.createRadialGradient(-9,-10,12,0,0,45)
   glaze.addColorStop(0,'#fff6da30');glaze.addColorStop(.78,'#ffffff00');glaze.addColorStop(1,'#a923504d')
   dot(0,0,45,glaze,'#fffbd380',1.4)
   path('M-37 -13Q-29 -39 4 -38 M12 -37L17 -35',null,'#ffffffcc',4)
   path('M35 14Q29 28 12 36',null,'#fff6edab',2)
   diamond(-26,-23,9,'#fff');diamond(28,15,5,'#fff');dot(-11,-29,2.7,'#fff')
   c.restore()
  }else if(key==='shorts'){
   // Only the front panel is visible. The open sides expose the original
   // hair and ear. The narrow band turns down at the temples.
   const edge='#587589',ivory='#fffdf5'
   const cloth='M-157 46 Q-64 1 -33 -96 Q-3 -104 27 -98 Q67 3 157 46 Q0 -1 -157 46Z'
   path(cloth,ivory,edge,2.5)
   c.save();c.clip(new Path2D(cloth))
   for(let i=0;i<6;i++){
    const y=-91+i*23
    path('M-178 '+y+'Q0 '+(y-46)+' 178 '+y+'v12q-178 -46 -356 0Z','#9cdde7')
   }
   path('M-166 36Q-69 5 -36 -62L-67 4L-22 -4L-120 34ZM174 39Q93 14 51 -40L77 5L39 -2L126 35Z','#55778b38')
   path('M-164 53Q-10 -25 164 53',null,'#46628239',16)
   c.restore()
   for(const sign of [-1,1]){
    c.save();c.scale(sign,1)
    path('M17 -103Q25 -110 34 -105Q68 -9 163 40L156 54Q49 7 17 -103Z',gradient(89,-17,68,7,'#c3dae2',ivory,'#e8f3f6'),edge,2.2)
    path('M26 -102Q61 -3 159 46',null,'#70b8cd',3)
    c.setLineDash([3,5]);path('M15 -90Q42 -10 120 30',null,'#56869b',1.35);c.setLineDash([])
    c.restore()
   }
   path('M-37 -83Q-6 -92 36 -84',null,'#587589',1.6)
   const belt='M-179 58 C-119 16 -73 5 -8 4 Q83 0 171 51 Q178 55 179 64 Q181 77 173 86 Q94 41 -6 42 Q-103 42 -172 88 Q-182 89 -183 77 Q-185 66 -179 58Z'
   c.save();c.translate(0,4);path(belt,'#50243536');c.restore()
   path(belt,gradient(-168,23,165,23,'#819dae','#dee6e6','#fffdf2','#edf1ec','#91abba'),edge,2.5)
   path('M-181 69Q-11 -41 178 63 M-178 82Q-14 -12 176 79',null,'#66b6c8',3)
   for(let i=-168;i<=168;i+=8){
    const y=.00158*i*i+16
    path('M'+i+' '+y+' l'+(-i*.024)+' 14',null,'#53748635',1.6)
   }
   c.save();c.translate(-82,33);c.rotate(-.23)
   path('M-23 -8H23V9H-23Z','#385578',edge,1.3)
   c.font='bold 11px sans-serif';c.textAlign='center';c.fillStyle=ivory;c.fillText('SHIRO',0,4);c.restore()
   c.save();c.translate(0,-29);c.scale(.83,.83);c.rotate(-.13)
   path('M-14 7Q-29 -8 -36 -6Q-38 18 -18 21Q14 32 25 7Q38 -10 23 -24Q4 -36 -8 -19Q-13 -11 -8 -4L-20 -8Z','#ffda56','#af7044',2.6)
   path('M-23 5Q-13 7 -3 4Q-4 21 -23 13','#fcb848','#c5853f',1.7)
   dot(17,-14,3.1,'#503647');dot(16,-15,1,'white')
   path('M26 -11L40 -8Q36 1 24 -5Z','#ff8c46','#b66540',1.8)
   path('M4 -21Q6 -28 13 -26',null,ivory,2.3);c.restore()
  }else if(key==='sockSkin'){
   // Opaque backing behind the openings only. Preserve the moving eyes
   // and mouth without showing the face outline beyond the knitted hood.
   path('M-144 -68H144V22L48 94H-48L-144 22Z',gradient(0,-50,0,87,'#ffdbcb','#fff3e9','#ffe5d8','#fff2eb'))
  }else if(key==='sock'){
   const edge='#312733',stitch='#bca9a4'
   // Folded stocking toe with a knot, loose folds and stretched ribbing.
   path('M-29 -250Q-48 -269 -80 -281Q-96 -288 -83 -313Q-64 -333 -32 -317Q-15 -310 -6 -286Q2 -310 24 -316Q45 -316 48 -302Q31 -297 29 -277Q28 -263 8 -251Z',gradient(-56,-326,-25,-259,'#897985','#554755','#302433'),edge,3)
   path('M-76 -303Q-39 -308 -18 -273M-47 -277L-25 -264M9 -279L27 -296',null,'#aa979f77',5)
   path('M-37 -252Q-46 -272 -34 -276Q-2 -286 19 -270L14 -249Z','#46394a',edge,3)
   path('M-31 -268Q-18 -277 10 -266',null,'#b3a1a6',3)
   const hood='M-33 -258Q-87 -257 -123 -225Q-162 -195 -178 -145Q-208 -61 -167 1Q-135 49 -91 79Q-42 116 -5 119Q26 120 85 82Q158 39 178 -28Q205 -139 132 -219Q88 -258 15 -257Z'
   const l='M-132 -11C-129 -58 -22 -64 -14 -12C-9 24 -129 32 -132 -11Z'
   const r='M132 -11C129 -58 22 -64 14 -12C9 24 129 32 132 -11Z'
   const mouth='M-34 65Q-32 45 3 47Q33 46 34 66Q31 85 0 84Q-35 83 -34 65Z'
   const net=new Path2D(hood+l+r+mouth)
   c.fillStyle=gradient(-183,-5,182,4,'#302735','#4b3f4e','#75616a','#504150','#302735')
   c.fill(net,'evenodd')
   c.save();c.clip(net,'evenodd')
   path('M-200 -289L214 -279L204 -52Q76 -118 -202 -44Z',gradient(-1,-256,2,-71,'#251e2aee','#574350c9','#47344533'))
   for(let i=-460;i<=460;i+=5){
    path('M'+i+' -310L'+(i+170)+' 160 M'+i+' -310L'+(i-170)+' 160',null,'#160d2380',.8)
   }
   path('M-151 -150Q-104 -213 -44 -219L-98 -180L-36 -204Q-136 -126 -175 -62Z M49 -215Q97 -201 140 -148L113 -165L160 -80Q88 -185 49 -215','#c8bfcd33')
   path('M-78 -237 Q-4 -248 64 -234 M-108 -208 Q-52 -237 1 -242 M-20 -235L-67 -186 M9 -238Q87 -216 142 -153',null,'#3721348f',5)
   path('M-184 -61Q-139 -126 -72 -121 M-174 13L-128 3 M-138 48L-97 19 M126 45L102 17 M160 5L132 1 M-76 88L-35 72 M76 88L35 72',null,'#1c162957',4)
   c.restore()
   path(hood,null,edge,2.8)
   for(const hole of [l,r,mouth]){
    path(hole,null,'#271e2b',7);path(hole,null,'#645465',3.7)
    c.setLineDash([2,5]);path(hole,null,stitch,1.6);c.setLineDash([])
   }
   path('M-114 -86Q-89 -87 -32 -57 M114 -86Q89 -87 32 -57',null,'#292433',9)
   path('M-115 -88L-101 -85 M114 -88L102 -85',null,'#877484',2.5)
   c.save();c.translate(97,-157);c.rotate(.35)
   path('M-26 -19H25V19H-26Z','#625063',edge,2.4)
   c.setLineDash([4,4]);path('M-22 -15H21V15H-22Z',null,stitch,1.4);c.setLineDash([])
   path('M-8 -8L8 8 M8 -8L-8 8',null,'#fae5c6',4);c.restore()
  }else if(key==='hat'){
   const outline='#70313e',cream='#fffaf3',wool='#9e7d86'
   // Folded peak, shaded underside and velvet body.
   path('M73 -151 Q188 -179 234 10 L201 23 Q172 -67 107 -53Z',gradient(110,-110,196,-2,'#621f35','#aa293e','#ef5457'),outline,2.6)
   path('M-130 -1 C-109 -123 2 -200 107 -163 Q188 -143 226 -6 Q188 -71 132 -88 Q160 -57 168 41 Q11 -40 -130 -1Z',gradient(-83,-138,63,12,'#ff8380','#ea4350','#cb263d','#9e2138'),outline,2.8)
   path('M-112 -34 Q-71 -126 19 -151 Q-36 -116 -54 -69 Q-86 -62 -112 -34 M73 -160 Q154 -147 194 -76 Q132 -141 73 -160','#ffb7a852')
   path('M52 -136 Q107 -127 132 -88 Q105 -84 91 -49 Q97 -96 52 -136 M-115 -19 Q-67 -58 -9 -63 Q-63 -46 -74 -24','#821b3859')
   path('M133 -87 Q119 -92 109 -92 M148 -73 Q177 -56 201 -23',null,'#8e213b',2.3)
   path('M-69 -91 Q-32 -131 8 -143 M19 -147 L33 -150',null,'#ffd9bbad',2.8)
   // Plush band. Its lower arc casts a short shadow onto the fringe.
   const band='M-140 -22 Q-141 -31 -129 -32 Q-118 -40 -111 -37 Q-98 -45 -89 -42 Q-64 -50 -54 -47 Q-29 -53 -14 -49 Q13 -52 29 -46 Q48 -47 69 -39 Q83 -40 98 -32 Q116 -29 127 -19 Q147 -17 154 -6 Q171 -3 174 11 Q186 14 184 29 Q192 41 183 54 Q183 66 169 68 Q159 79 147 70 Q133 71 124 60 Q107 58 101 50 Q87 48 76 41 Q62 43 44 34 Q34 37 20 31 Q2 34 -9 28 Q-32 33 -43 28 Q-59 36 -72 31 Q-86 39 -98 36 Q-111 45 -124 41 Q-139 49 -146 38 Q-161 35 -157 21 Q-166 9 -156 -3 Q-158 -17 -140 -22Z'
   c.save();c.translate(0,6);path(band,'#51233338');c.restore()
   path(band,gradient(14,-46,-1,39,'#fffdf9','#fff6ee','#efe3e5','#c7b5c1'),wool,2.3)
   path('M-143 10 Q-140 -10 -117 -12 Q-113 -22 -89 -18 Q-71 -34 -41 -28 Q-31 -39 -12 -32 Q-30 -30 -37 -19 Q-55 -24 -75 -10 Q-102 -12 -112 -1 Q-131 -2 -143 10 M41 -24 Q78 -29 103 -6 Q65 -19 41 -24',cream)
   path('M-127 33 Q-117 33 -108 27 M-67 25 Q-59 25 -48 19 M35 27 Q45 30 53 26 M127 46 Q144 62 156 52',null,'#ae85954f',2.7)
   // Holly pin, brass bell and stitched stars.
   c.save();c.translate(112,10);c.rotate(.27)
   for(const sign of [-1,1]){
    c.save();c.scale(sign,1)
    path('M0 2 Q-2 -10 8 -15 L10 -25 Q18 -20 31 -24 Q27 -14 34 -7 Q23 -8 19 3 Q10 -1 0 2Z',gradient(8,-23,14,6,'#75b5a1','#255453'),'#365453',1.7)
    path('M4 0 L24 -16',null,'#e5e8af',1.2);c.restore()
   }
   dot(0,8,13,gradient(-3,-6,4,20,'#ffe8aa','#ffbd54','#a55b3e'),'#864931',2)
   path('M-10 12 Q0 8 11 11 M1 11 L2 20',null,'#8d4830',2)
   dot(-4,1,3.4,cream);dot(-11,-7,6,'#e5404e',outline,1.4);dot(1,-9,6,'#ff6760',outline,1.4);c.restore()
   c.save();c.translate(218,25)
   const fluff='M-38 -9 Q-43 -23 -30 -29 Q-25 -41 -12 -37 Q-3 -47 10 -38 Q24 -42 29 -30 Q44 -28 40 -10 Q52 2 41 14 Q41 29 27 32 Q18 46 6 40 Q-9 49 -18 38 Q-33 39 -35 26 Q-49 22 -43 6 Q-50 -7 -38 -9Z'
   path(fluff,gradient(-10,-20,9,38,cream,'#f8edeb','#cbb9c5'),wool,2.3)
   path('M-32 0 Q-34 -19 -22 -19 Q-18 -32 -2 -26 Q-13 -18 -11 -12 Q-26 -12 -32 0 M-15 33 Q0 28 6 17 Q19 27 33 10 Q29 33 -15 33','#fffef79e')
   c.restore()
   for(const p of [[-42,-84,10],[36,-115,7],[69,-66,12],[151,-87,6]])diamond(...p,'#ffe9b8')
   for(const p of [[-12,-107],[14,-72],[95,-113],[-74,-61]])dot(...p,2,'#fff3d6')
  }else if(key==='glasses'){
   const rim=gradient(0,-39,0,39,'#2f2231','#653744','#b57a61','#633742')
   const lens='M12 -10 C14 -33 41 -38 67 -38 C100 -38 120 -31 119 -6 C118 25 100 39 68 39 C36 39 11 24 12 -10Z'
   path('M-14 -5 Q0 -15 14 -5',null,'#56333d',4)
   path('M-12 -6 Q0 -14 12 -6',null,'#f5c686',1.7)
   for(const sign of [-1,1]){
    c.save();c.scale(sign,1)
    path('M115 -12 L138 -17 L138 -10 L116 -5Z','#54303b')
    c.save();c.translate(0,3);path(lens,null,'#6b273435',4);c.restore()
    path(lens,gradient(31,-40,50,38,'#68568728','#fff7f506','#ffb6b926'),rim,3.8)
    path('M20 11 Q33 38 66 37 Q102 38 111 19',null,'#ffcf8e',1.6)
    path('M26 -24 Q37 -32 61 -32 L36 -5 L23 -5Z M68 -32 L74 -32 L51 -6 L44 -6Z','#fff8ed4d')
    path('M27 -26 Q42 -35 61 -35',null,'#fff6dfb0',1.5)
    dot(117,-12,3.5,'#ffd896','#78453a',1.4)
    c.restore()
   }
  }else{
   for(const sign of [-1,1]){
    c.save();c.scale(sign,1)
    c.translate(0,9)
    for(const d of ['M69 -3 Q101 -11 134 -10','M73 5 Q108 1 140 8','M72 13 Q105 17 124 29']){
     path(d,null,'#fff4e2d9',6.4);path(d,null,'#663844',3.8)
    }
    c.restore()
   }
   path('M-9 -6 Q-12 -12 0 -11 Q13 -12 9 -6 L3 0 Q0 3 -3 0Z','#814050','#fff3df',1.5)
   path('M0 1 Q0 9 -10 8 M0 1 Q0 9 10 8',null,'#814050',2.2)
   dot(-4,-8,1.6,'#ffe5cf')
  }
  return canvas
 }

 function bind(model){
  const byId=new Map(model.meshes.map(m=>[m.id,m]))
  const [left,right,nose,crown,tuft]=['EyeCloseR','EyeCloseL','Nose','FrontHair12','FrontHair'].map(k=>byId.get('ArtMesh'+k))
  if(model.width!==1088||model.height!==2176||![left,right,nose,crown,tuft].every(Boolean))return null
  function center(m){
   let x=0,y=0
   for(let i=0;i<m.xy.length;i+=2){x+=m.xy[i];y+=m.xy[i+1]}
   return [2*x/m.xy.length,2*y/m.xy.length]
  }
  const closed=byId.get('ArtMeshMouthClose'),opened=byId.get('ArtMeshMouthOpen')
  const opening=model.parameters.ids.indexOf('ParamMouthOpenY')
  const positions=new Float32Array(8)
  const rows=[-348,-167,-56,24,45,86,136]
  const net=new Float32Array(rows.length*4)
  const netUV=Float32Array.from(rows.flatMap(y=>[0,(y+348)/484,1,(y+348)/484]))
  function lips(){
   if(!closed||!opened)return null
   const [x,y]=center(closed),[ox,oy]=center(opened)
   const a=Math.max(0,Math.min(1,opened.opacity))
   return [x+(ox-x)*a,y+(oy-y)*a]
  }
  function quad(key,opt){
   // Closed-lid reference points do not move with blinks or iris gaze.
   const [lx,ly]=center(left),[rx,ry]=center(right),dist=Math.hypot(rx-lx,ry-ly)||1
   let cos=(rx-lx)/dist,sin=(ry-ly)/dist
   const eyes=[(rx+lx)/2,(ry+ly)/2],head=key==='hat'||key==='shorts'
   let [x,y]=head?center(crown):key==='glasses'?eyes:key==='pop'?lips():center(nose)
   const [u,v,w,h]=boxes[key],size=opt.size/100,ratio=head||key==='pop'?1:Math.max(.86,Math.min(1.06,dist/142))
   if(key==='sock'){
    // Stretch the top, eye line and jaw separately. The eye and mouth cutouts
    // stay on the deformed face even at extreme positive and negative pitch.
    const [cx,cy]=center(crown),[mx,my]=lips()
    rows.forEach((r,i)=>{
     const t=Math.max(0,Math.min(1,(-r-56)/111)),j=Math.max(0,Math.min(1,(r-24)/21))
     // The crown follows the skull, while the lower opening follows speech.
     // Leave room for both the hair silhouette and the back seam.
     const rise=28+Math.max(0,1-size)*265
     const bx=eyes[0]+t*(cx+15*cos-(173-rise)*sin-eyes[0])+j*(mx+65*sin-eyes[0])
     const by=eyes[1]+t*(cy+15*sin+(173-rise)*cos-eyes[1])+j*(my-65*cos-eyes[1])
     const width=(ratio+(1-ratio)*t)*size
     for(const side of [0,1]){
      const a=opt.x+(u+side*w)*width,b=opt.y+r*size,k=i*4+side*2
      net[k]=bx+a*cos-b*sin;net[k+1]=by+a*sin+b*cos
     }
    })
    return net
   }
   if(key==='pop'){
    const angle=.085*(model.parameters.values[opening]||0)-.035
    const ca=Math.cos(angle),sa=Math.sin(angle)
    ;[cos,sin]=[ca*cos-sa*sin,ca*sin+sa*cos]
   }
   // Measure the deformed hair crown in the head's own axes so the fabric
   // follows foreshortening without using the flicking ear as a size reference.
   let sx=size*ratio,sy=size
   if(key==='shorts'){
    let left=0,right=0,top=0
    for(let i=0;i<crown.xy.length;i+=2){
     const px=crown.xy[i]-x,py=crown.xy[i+1]-y
     const u=px*cos+py*sin
     left=Math.min(left,u);right=Math.max(right,u)
     top=Math.min(top,py*cos-px*sin)
    }
    sx*=Math.max(.88,Math.min(1.1,(right-left)/346))
    sy*=Math.max(.8,Math.min(1.18,-top/93))
   }
   const dx=(head?15:key==='pop'?7:0)+opt.x,dy=({hat:-45,glasses:-10,pop:-1,whiskers:3}[key]||0)+opt.y
   for(let i=0;i<4;i++){
    const a=dx+(u+(i%2)*w)*sx,b=dy+(v+(i>1?h:0))*sy
    positions[i*2]=x+a*cos-b*sin;positions[i*2+1]=y+a*sin+b*cos
   }
   return positions
  }
  const ear=byId.get('ArtMeshFrontHair27')
  const hair=new Set(model.meshes.filter(m=>/^ArtMesh(?:Front|Back)Hair\d*$/.test(m.id)))
  return {quad,netUV,hasMouth:!!(closed&&opened),
   tucked:(mesh,hat,sock=false,shorts=false)=>sock?hair.has(mesh):!!hat&&(mesh===tuft||(!shorts&&mesh===ear))}
 }
 return {bind,paint}
})()
if(typeof module!=='undefined')module.exports=ShiroWear
