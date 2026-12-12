import { setup, scene, gpu, view } from '../../film/models/set.js';
import { camera, portrait } from '../../film/models/optics.js';
import { drive } from '../../film/models/road.js';
import { bench } from '../../film/models/workshop.js';
import { islands } from '../../film/models/islands.js';
import { letter } from './titles.js';

const params=new URLSearchParams(location.search);
const kind=params.get('look') || 'A';
const shot=Number(params.get('shot') || 1);
const art=document.querySelector('#art');
document.body.className=kind+' frame'+shot;
setup(kind,shot===5);
if(kind==='C' && shot!==7) islands(shot===8?2:shot);
if(shot===5) bench(kind);
if (shot===1) await portrait(kind);
if ([3,4].includes(shot)) {
  const frame=drive(kind);
  const width=1170,height=1440;
  const print=document.createElement('canvas');
  print.width=width;
  print.height=height;
  const ctx=print.getContext('2d');
  const src=gpu.domElement;
  const band=(x,y,w,h,angle)=>{
    ctx.filter='hue-rotate('+angle+'deg) saturate(2.4)';
    ctx.drawImage(src,x,y,w,h,x,y,w,h);
  };
  if(shot===3) {
    frame(0);
    ctx.drawImage(src,0,0);
    band(456,664,308,152,89);
    band(562,693,261,86,-94);
    band(453,773,116,43,-94);
    band(727,665,94,27,-94);
  } else {
    // Hold the road fixed and expose the two slices at different positions.
    const delta=kind==='C'?.563:.434;
    frame(-delta);
    ctx.drawImage(src,0,0);
    frame(delta);
    ctx.drawImage(src,0,0,width,762,0,0,width,762);
  }
  art.append(print);
} else {
  if ([2,6,7,8].includes(shot)) camera(kind,shot===6||shot===7);
  if(kind==='C' && shot===8) {
    view.fov=29.5;
    view.updateProjectionMatrix();
  }
  art.append(gpu.domElement);
  gpu.render(scene,view);
}
letter(kind,shot);
await document.fonts.ready;
document.documentElement.dataset.ready='yes';
