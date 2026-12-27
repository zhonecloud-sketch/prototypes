// Artist — zhone
// Supporting players. Dimensions in millimetres from the head pivot.
import {Color} from '../../lib/three/build/three.module.js'
import {clamp} from './play.mjs'

export function portrait(add,indices,skin){
  const warm=0x915036,ear=0x8a4527,brown=0x1f1919,shadow=0x1a171a,tan=0xd48b59
  const colors=new Map()
  function rgb(c){
    if(typeof c!=='number')return c
    if(!colors.has(c))colors.set(c,new Color(c))
    return colors.get(c)
  }
  const tint=(a,b,f)=>rgb(a).clone().lerp(rgb(b),f)
  const tau=2*Math.PI,{sin,cos,abs}=Math
  function pt(x,y,z,col){
    return add(x*.001,1.49+y*.001,z*.001,rgb(col).toArray())
  }
  function rows(n,m,point,wrap=true){
    let last
    for(let i=0;i<=m;i++){
      const line=[]
      for(let j=0;j<(wrap?n:n+1);j++)line.push(point(i,j,j/n))
      if(last)for(let j=0;j<n;j++){
        const k=(j+1)%line.length
        indices.push(last[j],last[k],line[k],last[j],line[k],line[j])
      }
      last=line
    }
  }
  function oval(x,y,z,w,h,d,c,n=10,slant=0){
    rows(n,6,(i,j,u)=>{
      const a=tau*u,b=Math.PI*(i/6-.5),v=cos(b)*sin(a)
      return pt(x+w*v,y+h*sin(b)+slant*v,z+d*cos(b)*cos(a),c)
    })
  }
  // Height, half width, front and back of each horizontal section.
  const shape=[
    [-6,24,104,60],[0,42,117,20],[14,59,121,-22],[31,74,114,-48],
    [43,79,115,-63],[55,84,116,-74],[71,88,112,-84],[89,93,111,-91],
    [108,96,109,-96],[129,95,104,-101],[144,94,110,-103],
    [152,94,111,-104],[170,93,106,-104],[190,90,98,-101],
    [214,82,77,-92],[231,61,54,-71],[241,28,23,-34],[244,0,-4,-4]
  ]
  function contour(i,a){
    const [y,w,front,back]=shape[i], ca=cos(a)
    const x=w*sin(a),z=back+(front-back)*Math.pow(.5+.5*ca,ca>0?.78:1)
    const cheek=ca>0?Math.exp(-((abs(x)-50)**2)/620):0
    return [x,y,z+cheek*(i===8?6:i===9?-2:i===10?3:0)]
  }
  rows(32,shape.length-1,(i,j,u)=>{
    const [x,y,z]=contour(i,tau*u)
    const side=clamp((abs(x)-42)/45)
    let c=tint(skin,warm,clamp((71-y)/100+.16*side))
    if(y===129&&z>55)c=tint(c,ear,.23)
    if(y===108&&z>62)c=tint(c,tan,.18)
    return pt(x,y,z,c)
  })
  const crown=[
    [99,106,109],[101,112,114],[102,111,114],[97,106,108],
    [87,93,96],[65,72,76],[33,38,39],[0,0,0]
  ]
  rows(32,7,(i,j,u)=>{
    const [w,f,b]=crown[i],a=tau*u,s=sin(a),c=cos(a)
    const edge=131+63*c+5*Math.exp(-((abs(s)-.61)**2)/.023)*Math.max(0,c)
    const y=[edge,edge+12,edge*.58+94,edge*.26+158,229+9*c,244+6*c,252+4*c,254][i]
    const col=i===0?tint(warm,brown,.53):i===1?0x54372c:i===2?brown:shadow
    const nape=[.75,.83,.963,1,1,1,1,1][i]
    return pt(w*s,y-i*1.4,c*(c>0?f:b*nape),col)
  })
  for(const s of [-1,1]){
    oval(94*s,111,1,16,29,19,skin,12,5*s)
    oval(105*s,113,3,6,18,12,ear)
    oval(109*s,106,8,3.5,10,6,warm)
    oval(94*s,148,26,5,22,12,tint(warm,brown,.68))
    // Recessed lids and dark irises. Keep the whites small in profile.
    oval(s*41,128,98,22,9.5,7.3,warm,12,2*s)
    oval(s*41,129,101,19,7.4,6.5,0xffe5ca,14,1.5*s)
    oval(s*38,129,106,8.5,7.9,3.6,0x43251b)
    oval(s*38,129,108,5.4,6,2.5,0x190f10)
    oval(s*38-2,132,110,1.7,1.8,1,0xffefcf,6)
    const brow=[[11,140,110,2],[21,143,111,6],[40,147,107,6.4],[54,149,100,5],[69,143,87,1]]
    rows(7,brow.length-1,(i,j,u)=>{
      const [x,y,z,r]=brow[i]
      return pt(s*x,y+r*sin(u*tau),z+r*cos(u*tau),brown)
    })
  }
  // A continuous bridge, projecting tip and two nostrils give the profile
  // a distinct outline in the sideline shot.
  const nose=[[80,9,110,126],[84,17,106,140],[89,17,106,140],
    [96,15,106,138],[113,12,102,130],[132,10,101,118],[148,8,105,111]]
  rows(10,nose.length-1,(i,j,u)=>{
    const [y,w,base,z]=nose[i],a=u*Math.PI
    return pt(w*cos(a),y,(base+(z-base)*sin(a)),i<2?warm:i<4?tan:skin)
  },false)
  for(const s of [-1,1]){
    oval(15*s,87,117,11,8.4,14,warm)
    oval(14*s,82,127,6.6,3,4,0x763f2e,8)
  }
  const mouth=[[68,0x9b5139],[56,0x9b5139],[55,0xffedd7],[54,0xffedd7],
    [54,0x31151a],[49,0x260f13],[48,0x813f37],[45,0xb56651],[27,skin]]
  rows(16,mouth.length-1,(i,j,u)=>{
    const [y,col]=mouth[i],f=2*u-1,a=1-f*f
    const z=102+((i===0||i===8)?6:21)*a+((i===1||i===7)?3:0)
    return pt(30*f,51+(y-51)*a-2*f*f,z,col)
  },false)
}
