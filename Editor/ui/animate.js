function twitch(t){
 if(t<0||t>1.1)return 0
 function hill(start,peak,end){
  if(t<start||t>end)return 0
  let f=t<peak?(t-start)/(peak-start):(end-t)/(end-peak)
  return f*f*(3-2*f)
 }
 return -.24*hill(0,.074,.158)+.93*hill(.065,.204,.36)-.44*hill(.236,.393,.535)+.59*hill(.408,.565,.72)-.20*hill(.58,.736,.91)+.075*hill(.78,.92,1.1)
}
function showcase(t){
 const sin=Math.sin,cos=Math.cos,pi=Math.PI,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>(x=clamp(x),x*x*(3-2*x)),pulse=(a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c))),f=2*pi*t/12
 const gazeX=.66*pulse(.6,1.1,2.3,2.9)-.75*pulse(2.55,3.2,4.1,4.8)+.24*pulse(6.9,7.4,8.5,9.3)
 const x=22*pulse(.75,1.75,2.1,3.4)-23*pulse(2.65,3.7,4.2,5.55)+14*pulse(6.7,7.8,8.35,9.5)-18*pulse(8.74,9.33,9.48,9.98)+17*pulse(9.54,10.07,10.27,10.91)-6*pulse(10.39,10.92,11,11.69)
 const y=5*sin(3*f)+15*pulse(5.12,5.87,6.29,7)-10*pulse(4.45,4.87,4.96,5.45)+5*pulse(6.7,7.3,7.9,8.4)
 const z=-3*sin(2*f)-7.5*pulse(3.12,3.84,4.1,5.48)+9*pulse(6.5,7.6,8.4,9.22)-10*pulse(8.75,9.32,9.53,10.11)+10*pulse(9.6,10.13,10.3,10.82)-4*pulse(10.4,10.93,11,11.55)
 const open=1-pulse(.29,.41,.45,.62)-pulse(2.58,2.69,2.74,2.88)-pulse(4.68,4.81,4.9,5.1)-pulse(8.94,9.06,9.1,9.32)-pulse(10.62,10.77,10.85,11.07)
 const wink=pulse(7.21,7.42,7.89,8.14)
 const happy=pulse(4.46,5.15,8.13,8.92)
 let mouth=0
 for(let [t0,len,mag] of [[1.45,.65,.48],[2.11,.39,.26],[5.25,.46,.7],[5.7,.39,.46],[6.13,.58,.84],[6.71,.33,.4],[7.17,1.18,.78],[9.35,.6,.68],[9.95,.48,.48],[10.42,.48,.22]])mouth+=mag*pulse(t0,t0+len*.42,t0+len*.58,t0+len)
 let brow=.8*pulse(1,1.62,2.1,2.45)-.36*pulse(3.1,3.53,4.08,4.5)+.69*happy+.5*pulse(9.25,9.65,9.9,10.26)
 let v={AngleX:x,AngleY:y,AngleZ:z,BodyAngleX:x*.25,BodyAngleY:y*.21,BodyAngleZ:z*.32,Breath:.5-.5*cos(3*f),EyeBallX:gazeX,EyeBallY:.19*sin(3*f),EyeLOpen:open*(1-.09*happy),EyeROpen:open*(1-wink),EyeLSmile:happy*.55,EyeRSmile:happy*.55,MouthOpenY:mouth,MouthForm:happy-.4*pulse(2.8,3.4,4.2,5.05),BrowLY:brow,BrowRY:brow-.28*wink,BrowLAngle:happy*.24,BrowRAngle:happy*.24}

 let mad=pulse(2.65,3.04,4.18,4.64)
 v.BrowLY-=.36*mad;v.BrowRY-=.36*mad;v.BrowLAngle-=.98*mad;v.BrowRAngle-=.98*mad
 v.EyeLForm=-.12*mad;v.EyeRForm=-.12*mad
 v.HairFront2Y=twitch(t-.34)+.65*twitch(t-5.64)+.81*twitch(t-10.48)-.46*mad+.16*happy
 return v
}
if(typeof module!=='undefined')module.exports={showcase,twitch}

