'use strict'
// Simulate independent, damped secondary motion in fixed small steps.
// Each preview owns its state. Only normalized pose values enter this function.
function createFollow(){
 const springs=new Map(),links=new Map()
 // Two coupled pendulums, small-angle approximation. Acceleration of the
 // shoulder drives the upper arm. The second link follows via the elbow.
 function pendulum(side,velocity,dt){
  if(!links.has(side))links.set(side,{a:0,b:0,da:0,db:0,v:0})
  const s=links.get(side),accel=Math.max(-220,Math.min(220,(velocity-s.v)/dt))
  s.v=velocity
  const n=Math.ceil(dt*240),h=dt/n,k=side==='L'?126:119
  for(let i=0;i<n;i++){
   const reaction=2*k*(s.a-s.b)
   const a1=-k*s.a-.5*reaction-9.5*s.da-1.24*accel
   const a2=reaction-10*s.db
   s.da+=h*a1;s.db+=h*a2
   s.a+=h*s.da;s.b+=h*s.db
  }
  return s
 }
 const signed=v=>Math.min(1,Math.max(-1,v))
 function spring(key,goal,hz,zeta,dt){
  let s=springs.get(key)
  if(!s){s={x:0,v:0};springs.set(key,s)}
  const count=Math.ceil(dt*180),h=dt/count,w=2*Math.PI*hz
  for(let i=0;i<count;i++){
   s.v+=h*(w*w*(goal-s.x)-2*zeta*w*s.v)
   s.x+=h*s.v
  }
  return s.x
 }
 return (q,dt,input={})=>{
  dt=Math.min(.1,Math.max(1/500,dt||1/60))
  const {shift=0,approach=0,lean=1,forward=1,sway=1,tilt=1,inertia=1,back=1,outward=1,response=1,upper=1,arms=1,wrists=1,cloth=1,lift=1,fringe=1}=input
  const yaw=(q.AngleX||0)/23,roll=(q.AngleZ||0)/14,pitch=(q.AngleY||0)/20
  const ease=(lo,hi,x)=>{const a=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return a*a*(3-2*a)}
  // Keep the weight shift when the head turns back toward the camera.
  const move=signed(shift*lean),turn=signed(.52*yaw*sway+.48*roll*tilt)
  const room=1-Math.abs(move)
  const drive=move+turn*room*(turn*move<0?room:1)
  const torso=spring('torso',drive,2.45,.87,dt),near=spring('near',signed(approach*forward),2.65,.91,dt)
  const result={ReachX:signed(torso),ReachZ:signed(near),ChinLift:signed(Math.max(0,pitch)**1.35*lift)}
  // Use a separate, softly gated shoulder signal. Eye/head tracking stays
  // responsive without sending each small calibration error into the pendulum.
  const base=spring('armBase',signed(shift*lean+.34*yaw*sway+.085*roll*tilt),2.8,.81,dt)
  const effort=ease(.065,.52,Math.abs(base)*response)
  const shoulder=spring('armAnchor',base*effort,2.05,.94,dt)
  const speed=springs.get('armAnchor').v
  const energy=spring('swingEnergy',Math.abs(shoulder),2.35,.90,dt)
  for(const [side,sign] of [['L',1],['R',-1]]){
   const link=pendulum(side,speed,dt)
   const delayed=spring(side+'w',link.b,2.1,.88,dt)
   // Opposite projections of the same impulse. Only a clear change of
   // direction recruits depth. Neutral yaw by itself never hides a hand.
   const lag=sign*(speed-.85*link.a-.55*link.b)
   const inward=ease(1.35,5.3,lag)*inertia
   const spread=ease(.48,4.85,-lag)*inertia
   const rear=spring(side+'Depth',inward,1.85,.94,dt)
   const open=spring(side+'Spread',spread,2.05,.86,dt)
   result['ArmBack'+side]=Math.max(0,Math.min(.65,rear*.34*back))
   const swing=(v,gain,inside,outside)=>{
    const amount=sign*v*gain
    const limit=amount<0?inside:outside
    return sign*limit*Math.tanh(amount*(amount>0?outward:1)/limit)
   }
   const rest=sign*(.155*energy+.035*near)
   result['UpperArm'+side]=swing(.18*shoulder+rest+sign*.72*open+inertia*.52*link.a,upper,.14,.99)
   result['Arm'+side]=swing(.55*rest+sign*.74*open+inertia*.63*link.b,arms,.16,.99)
   result['Wrist'+side]=swing(.85*rest+sign*.28*open+inertia*(.50*delayed+.18*(delayed-link.b)),wrists,.30,.82)
  }
  const head=.56*yaw+.63*torso-.24*roll
  const root=spring('fringeRoot',head,2.45,.62,dt)
  const tip=spring('fringeTip',root,2.05,.54,dt)
  const vertical=spring('fringePitch',pitch+.25*near,2.15,.59,dt)
  result.FringeLift=signed(fringe*(.72*pitch+.86*(vertical-pitch-.25*near)))
  result.FringeSwing=signed(fringe*(1.35*(root-head)+.34*roll))
  result.FringeTip=signed(fringe*(1.52*(tip-root)+.22*roll))
  result.Drape=signed(cloth*(spring('hem',torso,1.6,.58,dt)-torso)*1.55)
  result.HoodCord=signed(cloth*(spring('cord',torso,1.95,.42,dt)-torso)*1.8)
  return result
 }
}
function followDemo(t){
 const pulse=(start,duration)=>{let x=(t-start)/duration;return x>0&&x<1?Math.sin(Math.PI*x)**2:0}
 const quick=.84*pulse(8.25,.78)-.96*pulse(8.83,.92)+.99*pulse(9.47,.92)-.88*pulse(10.1,.86)
 return {shift:.64*pulse(.55,2.65)-.69*pulse(2.61,2.91)+.31*pulse(6,2.6)+quick,approach:.86*pulse(5.1,3.45)}
}
if(typeof module!=='undefined')module.exports={createFollow,followDemo}
