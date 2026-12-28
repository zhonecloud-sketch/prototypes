import * as viewer from './viewer.js';
import * as library from './storage.js';
import { switchTab, refresh } from './inspector.js';

const $=id=>document.getElementById(id);
const site='https://charbuilder.zhonecloud.chatgpt.site';
const params=new URLSearchParams(location.search);
const loopback=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const study=loopback&&params.get('study')==='portrait';
const local=loopback&&(params.has('local')||study);
const service=local||location.hostname.endsWith('.chatgpt.site')?location.origin:site;
const mb=1024*1024;
const samples=[
  ['pico','Pico','#ffe9d0'],['sprout','Sprout','#dbf1e7'],['orbit','Orbit','#deebff'],
  ['mika','Mika','#e8e3ff'],['button','Button','#ffe1e4']
];
const angles=[...viewer.directions.keys()];
const suffix=['','-right','-back','-left'];
const read=async url=>{
  const r=await fetch(url);if(!r.ok)throw Error('Could not open the selected example.');return r;
};
const rootName=s=>s.replace(/\.[^.]*$/,'').trim().slice(0,80)||'Untitled';
const make=(tag,className,text)=>{
  const el=document.createElement(tag);
  if(className)el.className=className;
  if(text!==undefined)el.textContent=text;
  return el;
};
function button(label,cls,fn){
  const b=make('button',cls,label);b.type='button';b.onclick=fn;return b;
}
const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v));
const busy=()=>running!==null;
let selection=[],sample='',guided=true,marks=[],running=null,epoch=0,displayUrls=[],dialogUrls=[],pendingFiles=false;

function fail(message){
  $('message').textContent=message||'';
  $('message').hidden=!message;
}
function dialog(title,content){
  $('dialog-title').textContent=title;
  $('dialog-body').replaceChildren();
  if(typeof content==='string')$('dialog-body').innerHTML=content;
  else $('dialog-body').append(content);
  $('dialog').showModal();
}
function setDepth(){
  viewer.range($('depth'));
  $('reset-depth').title='Reset model depth to 100%';
}
function changeSelection(next,id=''){
  const inUse=new Set(next.map(f=>f.url));
  for(const item of selection)if(!inUse.has(item.url)&&item.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
  selection=next;sample=id;fail();
  renderSelection();
}
function exampleRefs(id){
  const name=samples.find(x=>x[0]===id)[1];
  return suffix.map((s,i)=>({angle:angles[i],name:name+' · '+viewer.directions.get(angles[i]),url:'assets/'+id+s+'.png',width:640,height:640}));
}
function renderSelection(){
  const first=selection[0],n=selection.length;
  $('clear').hidden=$('chosen').hidden=$('references').hidden=!n;
  $('drop').classList.toggle('filled',n>0);
  $('drop').ariaLabel=n?'Change front image':'Choose reference images';
  $('empty').hidden=!!n;
  for(const btn of $('examples').children)pressed(btn,btn.dataset.id===sample);
  $('drop').classList.toggle('set',n>=2);
  if(!first)return;
  $('thumb').src=first.url;
  $('thumb').style.setProperty('--sample-bg',samples.find(e=>e[0]===sample)?.[2]||'#eeedf8');
  $('filename').textContent=sample?samples.find(e=>e[0]===sample)[1]:first.name;
  $('dimensions').textContent=first.width+' × '+first.height+' · '+n+(n===1?' view':' views');
  const container=$('references');container.replaceChildren();
  const thumbs=make('div','thumbs');
  for(const [i,img] of selection.entries()){
    const tile=make('div','ref-tile'),pic=make('img');
    pic.src=img.url;pic.alt=viewer.directions.get(img.angle);
    tile.append(pic);
    if(!i)tile.append(make('span','front','Front'));
    else {
      const select=make('select');
      select.ariaLabel='Direction for '+img.name;
      for(const [a,label] of viewer.directions){
        const opt=new Option(label,String(a),false,a===img.angle);
        select.append(opt);
      }
      select.onchange=()=>{
        const next=Number(select.value);
        const swap=selection.find(x=>x.angle===next);
        if(swap) swap.angle=img.angle;
        img.angle=next;
        if(!next){selection[i]=selection[0];selection[0]=img;marks=[]}
        sample='';renderSelection();
      };
      tile.append(select);
    }
    const minus=button('','',()=>{
      const list=selection.filter(x=>x!==img);
      if(!i&&list.length){list[0].angle=0;marks=[]}
      changeSelection(list,i?sample:'');
    });
    minus.innerHTML=icon('x');
    minus.ariaLabel=minus.title='Remove '+viewer.directions.get(img.angle)+' image';
    tile.append(minus);thumbs.append(tile);
  }
  if(n<6 && n!==4){
    const add=button('','add-tile',()=>pick(true));
    add.innerHTML=icon('plus')+'Add view';thumbs.append(add);
  }
  container.append(thumbs);
  const tools=make('div','ref-controls');
  if(sample){
    const all=button(n===4?'Front only':'Use 4 views','text-button',()=>{
      const refs=exampleRefs(sample);changeSelection(n===4?refs.slice(0,1):refs,sample);
    });
    tools.append(all);
  }else{
    tools.append(button('View tips','text-button',()=>help('views')));
  }
  if(n===4)tools.append(button('+ Add view','text-button',()=>pick(true)));
  tools.append(button(marks.length?'Edit '+marks.length+' traces':'Trace parts','small-button',()=>traceEditor()));
  container.append(tools);
  if(sample&&!marks.length){
    const guide=make('label','guided'),check=make('input');
    check.type='checkbox';check.checked=guided;check.onchange=()=>{guided=check.checked};
    guide.append(check,'Use labelled example outlines');container.append(guide);
  }
}
function revokeDisplay(){
  displayUrls.forEach(url=>URL.revokeObjectURL(url));displayUrls=[];
}
async function viewExample(id,select=true){
  if(busy())return;
  const ticket=++epoch;
  const ex=samples.find(e=>e[0]===id);
  const refs=exampleRefs(id);
  if(select){
    guided=true;marks=[];changeSelection(refs.map(x=>({...x})),id);
    if(window.innerWidth<=760)$('stage').scrollIntoView({block:'start'});
  }
  try{
    const data=await (await read('assets/'+id+'.glb')).arrayBuffer();
    if(ticket!==epoch)return;
    const success=await viewer.show(data,refs,ex[1]);
    if(success){revokeDisplay();refresh()}
  }catch(err){openError(err)}
}
function openError(err){
  const message=String(err.message||err);
  $('loading').hidden=true;fail(message);
  if(!viewer.info()){
    $('loading').replaceChildren(make('span','',message.includes('WebGL')?'Enable WebGL 2 to view this model.':'Preview unavailable'));
    $('loading').hidden=false;
  }
}
for(const [id,title,color] of samples){
  const b=button('','example',()=>viewExample(id));
  b.ariaLabel='Use '+title+' example';b.title=title+' · 4 views';b.dataset.id=id;
  b.style.setProperty('--sample-bg',color);pressed(b,false);
  const img=make('img');img.src='assets/'+id+'.png';img.alt=title;
  b.append(img);$('examples').append(b);
}
function pick(append){
  if(busy())return;
  $('file').dataset.append=append?'yes':'no';
  $('file').value='';$('file').click();
}
async function normalise(file){
  if(!file.size||file.size>12*mb)throw Error('Choose images up to 12 MB each.');
  if(!/^image\/(png|jpeg|webp|avif)$/i.test(file.type))throw Error('Choose a still JPG, PNG, WebP or AVIF.');
  const img=new Image();
  const url=URL.createObjectURL(file);
  img.src=url;
  try{
    try{await img.decode()}catch{throw Error('This image could not be opened. Please try another file.')}
    const w=img.naturalWidth,h=img.naturalHeight;
    if(Math.min(w,h)<16||Math.max(w,h)>12000||w*h>20000000)throw Error('Use an image from 16 pixels up to 20 megapixels.');
    // Convert AVIF on the device. The worker handles other formats directly.
    if(file.type==='image/avif'){
      const canvas=make('canvas'),k=Math.min(1,1600/Math.max(w,h));
      canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob||blob.size>12*mb)throw Error('Use a smaller AVIF or save as a JPEG.');
      URL.revokeObjectURL(url);
      return {name:file.name,url:URL.createObjectURL(blob),blob,width:canvas.width,height:canvas.height};
    }
    return {name:file.name,url,blob:file,width:w,height:h};
  }catch(e){URL.revokeObjectURL(url);throw e}
}
function directionHint(name,profile=true){
  const words=name.toLowerCase().split(/[-_. ]+/);
  const label=words.find(word=>['right','back','left','front'].includes(word));
  if(label)return {right:90,back:180,left:-90,front:0}[label];
  if(profile&&(words.includes('side')||words.includes('profile')))return -90;
}
function assignViews(next,fresh){
  // File pickers can sort Back before Front. Reserve named directions
  // before allowing an unlabelled file to take one of those slots.
  const front=fresh.find(img=>directionHint(img.name)===0);
  if(!next.length){
    const first=front||fresh.find(img=>directionHint(img.name)===undefined)||fresh[0];
    first.angle=0;next.push(first);
  }else if(front&&!marks.length){
    const hint=directionHint(next[0].name);
    if(hint&&!next.some(p=>p.angle===hint)){
      next[0].angle=hint;front.angle=0;next.unshift(front);
    }
  }
  const used=new Set(next.map(p=>p.angle));
  for(const profile of [false,true])for(const item of fresh){
    const hint=directionHint(item.name,profile);
    if(item.angle===undefined&&hint!==undefined&&!used.has(hint)){
      item.angle=hint;used.add(hint);
    }
  }
  for(const item of fresh){
    if(item.angle===0)continue;
    item.angle??=angles.find(a=>!used.has(a));
    used.add(item.angle);next.push(item);
  }
}
async function filesAdded(input,append){
  if(pendingFiles||busy()||!input.length)return;
  const next=append?[...selection]:[];
  if(next.length+input.length>6)return fail('Choose up to six views of one subject.');
  const fresh=[];
  pendingFiles=true;
  try{
    for(const f of input)fresh.push(await normalise(f));
    if([...next,...fresh].reduce((total,p)=>total+(p.blob?.size||0),0)>20*mb)throw Error('Choose up to 20 MB across all views.');
    assignViews(next,fresh);
    if(!append){marks=[];guided=false}
    changeSelection(next);
    if(next.length>1)viewer.notify(fresh.some(p=>/(?:^|[-_. ])(side|profile)(?=[-_. ]|$)/i.test(p.name))?
      'Profile facing right? Use Left. Facing left? Use Right.':'Check the direction below each image.');
  }catch(err){fresh.forEach(p=>URL.revokeObjectURL(p.url));fail(err.message)}
  finally{pendingFiles=false}
}
$('drop').onclick=()=>pick(false);
$('file').onchange=e=>filesAdded(Array.from(e.target.files),e.target.dataset.append==='yes');
$('clear').onclick=()=>{marks=[];changeSelection([])};
$('depth').oninput=setDepth;
$('reset-depth').onclick=()=>{$('depth').value=100;setDepth()};
for(const event of ['dragenter','dragover','dragleave','drop']){
  $('drop').addEventListener(event,e=>{
    e.preventDefault();
    $('drop').classList.toggle('dragging',event==='dragover'||event==='dragenter');
    if(event==='drop')filesAdded([...e.dataTransfer.files],selection.length>0);
  });
}
const labels={
  uploading:['Sending references','Preparing the image set'],
  queued:['Queued','Waiting for the GitHub runner'],
  starting:['Starting the builder','Checking both engines and loading the image tools'],
  tracing:['Tracing the images','Finding the subject and individual parts'],
  building:['Building the model','Making solids from the traced outlines'],
  correcting:['Checking the fit','Projecting each part and correcting its outline'],
  colouring:['Applying colour','Packing the meshes and materials into a GLB'],
  complete:['Opening your GLB','Checking the downloaded file']
};
function progress(step){
  const pair=labels[step]||labels.queued;
  $('job').hidden=false;
  $('job-step').textContent=pair[0];
  $('job-detail').textContent=local&&step==='queued'?'Waiting for the local builder':pair[1];
  $('build').lastElementChild.textContent=pair[0]+'…';
}
function lock(job){
  running=job;
  for(const el of $('settings').querySelectorAll('input,button,select'))el.disabled=!!job;
  if(job){
    $('job-image').src=selection[0]?.url||'assets/pico.png';
    if(window.innerWidth<=760)$('stage').scrollIntoView({block:'start'});
  }else{
    $('job').hidden=true;$('build').lastElementChild.textContent='Build 3D model';
  }
}
async function checksum(data){
  const digest=await crypto.subtle.digest('SHA-256',data);
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function api(url,body){
  const r=await fetch(url,{method:'POST',body,cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(70000)});
  if(!r.ok){
    const response=await r.json().catch(()=>({}));
    const error=Error(response.error||'The build service did not respond. Please try again.');
    error.code=r.status;
    throw error;
  }
  if(url.endsWith('/model'))return r.arrayBuffer();
  const data=await r.json();
  if(!data.id||!data.status)throw Error('The builder returned an unexpected status.');
  return data;
}
function fromSaved(job){
  const items=job.images.map(img=>({...img,url:URL.createObjectURL(img.blob)}));
  marks=job.marks||[];guided=job.guided;
  changeSelection(items,job.sample);
  $('settings').elements.engine.value=job.engine;
  $('depth').value=job.depth;setDepth();
}
async function openSaved(job){
  const items=job.images.map(img=>({...img,url:URL.createObjectURL(img.blob)}));
  const shown=await viewer.show(job.glb,items,job.name);
  if(shown){
    revokeDisplay();displayUrls=items.map(img=>img.url);
    refresh();
  } else items.forEach(img=>URL.revokeObjectURL(img.url));
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(job,submit){
  if(busy())return;
  ++epoch;
  fail();lock(job);progress(submit?'uploading':'queued');
  let failures=0;
  const url=service+'/api/jobs',path=url+'/'+job.id;
  try{
    if(submit){
      const data=new FormData();
      for(const key of ['id','key','engine','depth','guided']) data.append(key,String(job[key]));
      data.append('marks',JSON.stringify(job.marks));
      for(const [i,img] of job.images.entries()){
        data.append('image',img.blob,'view-'+i);
        data.append('angle',String(img.angle));
      }
      await library.save(job);
      let initial;
      for(let i=0;i<2;i++){
        try{initial=await api(url,data);break}
        catch(err){if(i||err.code)throw err;await delay(1200)}
      }
      progress(initial.status);
    }
    while(true){
      if(Date.now()-job.created>25*60*1000)throw Object.assign(Error('The build timed out. Please try again.'),{code:408});
      let status;
      try{
        status=await api(path,job.key);
        progress(status.status);
        if(status.status==='complete'){
          const glb=await api(path+'/model',job.key);
          if(glb.byteLength!==status.bytes||await checksum(glb)!==status.checksum)throw Error('The model download was incomplete.');
          const meta=viewer.metadata(glb).asset.extras;
          if(meta.engine!==job.engine||meta.views.length!==job.images.length)throw Error('This result does not match the submitted build.');
          job.glb=glb;
          delete job.key;
          const saved=await library.save(job);
          await openSaved(job);
          const passed=meta.parts.filter(p=>viewer.passes(p.fit)).length;
          viewer.notify(saved?passed+' of '+meta.parts.length+' parts reached 95% overlap.':'Model ready. Download it before leaving this page.');
          return;
        }
        failures=0;
      } catch(e) {
        if(!job.key||e.code&&e.code<500&&e.code!==429||++failures>=6)throw e;
        $('job-step').textContent='Reconnecting…';
        $('job-detail').textContent='The builder can continue while you reconnect.';
        await delay(Math.min(failures*2000,9000));continue;
      }
      if(status.status==='failed')throw Object.assign(Error(status.error||'The build failed. Try another image.'),{code:422});
      await delay(local?530:status.status==='starting'?4300:2600);
    }
  }catch(err){
    if(err.code)await library.remove(job.id).catch(()=>{});
    const error=err.code?err.message:job.key?'Connection interrupted. Reopen this build in History to check its status.':err.message;
    fail(error);viewer.notify(error);
  }finally{if(running===job)lock(null)}
}
$('settings').onsubmit=async e=>{
  e.preventDefault();
  if(busy()||pendingFiles)return;
  if(!selection.length){fail('Choose a reference image or try an example.');pick(false);return}
  if(!crypto.randomUUID||!crypto.subtle)return fail('Open Charbuilder over HTTPS or on localhost.');
  pendingFiles=true;
  try{
    const id=crypto.randomUUID();
    const key=[...crypto.getRandomValues(new Uint8Array(32))].map(v=>v.toString(16).padStart(2,'0')).join('');
    const images=await Promise.all(selection.map(async({url,blob,...rest})=>({...rest,blob:blob||await (await read(url)).blob()})));
    if(images.reduce((n,img)=>n+img.blob.size,0)>20*mb)return fail('Choose up to 20 MB across all views.');
    const name=sample?samples.find(e=>e[0]===sample)[1]:rootName(images[0].name);
    const job={id,key,images,engine:$('settings').elements.engine.value,depth:Number($('depth').value),
      name:images.length>1?name.replace(/[-_. ]+front$/i,'')||name:name,created:Date.now(),local,study,
      sample,guided:guided&&!!sample&&!marks.length,marks:structuredClone(marks)};
    await run(job,true);
  }catch(err){fail(err.message)}
  finally{pendingFiles=false}
};
async function historyList(){
  const container=make('div');
  const entries=(await library.all().catch(()=>[])).filter(job=>job.local===local&&!!job.study===study);
  if(!entries.length){
    container.append(make('p','','Your recent builds will appear here on this device.'));
  }else{
    for(const job of entries){
      const row=make('div','history-item');
      const load=button('','',async()=>{
        if(busy())return viewer.notify('Wait for this build to finish.');
        $('dialog').close();++epoch;
        fromSaved(job);switchTab(false);
        if(job.key){await run(job,false);return}
        try{await openSaved(job)}catch(e){openError(e)}
      });
      const img=make('img');img.src=URL.createObjectURL(job.images[0].blob);img.alt='';dialogUrls.push(img.src);
      const content=make('span');
      const count=job.images.length;
      const stamp=new Date(job.created).toLocaleDateString(undefined,{month:'short',day:'numeric'});
      content.append(make('b','',job.name),make('small','',(job.engine==='sculta'?'Sculta':'build123d')+' · '+count+(count===1?' view':' views')+' · '+(job.key?'Resume':stamp)));
      load.append(img,content);
      const trash=button('','icon',async()=>{
        if(job===running||job.id===running?.id)return;
        if(trash.dataset.confirm!=='yes'){
          trash.dataset.confirm='yes';trash.className='small-button';trash.textContent='Remove?';return;
        }
        await library.remove(job.id);row.remove();
        if(!container.children.length)container.append(make('p','','Your history is empty.'));
      });
      trash.ariaLabel='Remove '+job.name+' from history';trash.innerHTML=icon('trash');
      row.append(load,trash);container.append(row);
    }
  }
  dialog('Model history',container);
}
$('dialog').addEventListener('close',()=>{
  dialogUrls.forEach(url=>URL.revokeObjectURL(url));dialogUrls=[];
});
$('close-dialog').onclick=()=>$('dialog').close();
$('dialog').onclick=e=>{if(e.target===$('dialog'))$('dialog').close()};
$('history').onclick=historyList;
function help(topic){
  const views='<section><h3>One subject, up to six views</h3><p>Use the same pose and camera height. Name images front, right, back or left to sort them automatically. Otherwise, start with the front. Change a direction below its image.</p><p>Directions describe the camera position. A profile facing right uses Left. A profile facing left uses Right. A file named side or profile defaults to Left.</p></section>';
  const fit='<section><h3>What 95% means</h3><p>Each part must reach 95% overlap in every measured direction. We divide the area shared by the outline and the projected mesh by the area they cover together. Extra portrait views can guide depth through matching facial landmarks.</p></section><section><h3>Check the trace</h3><p>Open Overlay after building. White marks the target, green the corrected mesh. Turn on Before for the orange starting outline. Choose Review facial features to zoom in and step through each detected feature. Full view returns to the whole model.</p><p>Parts below 95% need review. Check the directions or trace a clearer outline and rebuild. Scores measure the supplied or detected outline. They cannot certify unseen depth or find missing parts.</p></section>';
  const usage='<section><h3>Try an example</h3><p>Each sample opens its original 3D model. Build it with either engine to see the reconstruction. The labelled option supplies separate 2D outlines. Switch it off to test automatic detection. Use Trace parts to add your own outlines.</p></section><section><h3>Inspect and export</h3><p>Drag to rotate. Pinch or scroll to zoom. Select a part to change its tint, surface or size. Isolate affects the preview. An eye button controls which parts appear in the download.</p></section>';
  const privacy='<section><h3>Where images go</h3><p>'+(local?'This local session builds models on this computer.':'The ChatGPT Site sends your images to a GitHub Actions runner. Upload only images you have permission to share. Inputs are removed after the build. Model access expires after 24 hours. Public workflow logs identify jobs by random ID.')+' History keeps up to eight recent builds in this browser, including the references. Clear an entry to remove the local copy.</p></section>';
  dialog(topic==='fit'?'Outline accuracy':topic==='views'?'Choose your views':'Using Charbuilder',topic==='fit'?fit:topic==='views'?views+usage:views+usage+fit+privacy+'<section><h3>Credits</h3><p>Example models and images by zhone. Rendered with Three.js. Text set in DM Sans.</p></section>');
}
$('help').onclick=()=>help();
$('accuracy').onclick=()=>help('fit');
function traceEditor(){
  const pending=structuredClone(marks);
  const content=make('div');
  content.innerHTML='<p>Draw around one visible part on the front image. Lift your finger to close the shape.</p><canvas id="draw" aria-label="Trace a part on the front image"></canvas><input type="text" maxlength="32" placeholder="Part name" aria-label="Part name" id="trace-name"><label class="guided"><input type="checkbox" id="accessory">Accessory</label>';
  const actions=make('div','edit-bar'),names=make('div'),note=make('p');
  note.setAttribute('role','status');
  let ring=[],active=false;
  const canvas=content.querySelector('canvas');
  const image=new Image(),ctx=canvas.getContext('2d');
  function redraw(){
    if(!image.naturalWidth)return;
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
    for(const [i,poly] of [...pending.map(p=>p.points),ring].entries()){
      if(!poly.length)continue;
      ctx.beginPath();
      poly.forEach(([x,y],j)=>{if(j===0)ctx.moveTo(x*w,y*h);else ctx.lineTo(x*w,y*h)});
      ctx.closePath();ctx.lineWidth=3;ctx.strokeStyle=i===pending.length?'#794bed':'#21ac88';
      ctx.fillStyle=i===pending.length?'#9c73ff44':'#36d19c3a';ctx.fill();ctx.stroke();
    }
    names.replaceChildren();
    pending.forEach((m,i)=>{
      const item=make('div','edit-bar');
      item.append(make('b','',m.name),button('Remove','text-button',()=>{pending.splice(i,1);redraw()}));
      names.append(item);
    });
  }
  image.onload=()=>{
    const scale=Math.min(760/image.naturalWidth,840/image.naturalHeight);
    canvas.width=Math.round(image.naturalWidth*scale);
    canvas.height=Math.round(image.naturalHeight*scale);
    canvas.style.width='min(100%, '+(canvas.width/canvas.height*45)+'dvh)';
    redraw();
  };
  image.src=selection[0].url;
  function addPoint(e){
    const r=canvas.getBoundingClientRect();
    const scale=n=>+Math.max(0,Math.min(1,n)).toFixed(5);
    const p=[scale((e.clientX-r.left)/r.width),scale((e.clientY-r.top)/r.height)];
    if(!ring.length||Math.hypot(p[0]-ring.at(-1)[0],p[1]-ring.at(-1)[1])>.0035)ring.push(p);
    redraw();
  }
  canvas.onpointerdown=e=>{active=true;ring=[];canvas.setPointerCapture(e.pointerId);addPoint(e)};
  canvas.onpointermove=e=>{if(active)addPoint(e)};
  canvas.onpointerup=canvas.onpointercancel=()=>{active=false};
  function add(){
    if(ring.length<3){note.textContent='Draw a closed outline first.';return false}
    if(pending.length>=30){note.textContent='You can trace up to 30 parts.';return false}
    const name=$('trace-name').value.trim()||'Part '+(pending.length+1);
    const points=ring.filter((p,i)=>i%Math.ceil(ring.length/128)===0);
    pending.push({name,points,accessory:$('accessory').checked});
    ring=[];$('trace-name').value='';note.textContent='';redraw();return true;
  }
  actions.append(button('Clear line','text-button',()=>{ring=[];redraw()}),button('Add part','small-button',add));
  content.append(actions,note,names,button('Use traces','primary',()=>{
    if(ring.length&&!add())return;
    if(JSON.stringify(pending).length>79000){note.textContent='Remove a trace or draw shorter lines.';return}
    marks=pending;renderSelection();$('dialog').close();
  }));
  dialog('Trace parts',content);
}
async function start(){
  setDepth();viewer.range($('blend'));
  if(local){
    const label=make('span','tag',study?'Private study':'Local');
    $('history').before(label);
  }
  if(study){
    const items=await Promise.all(['reference.jpg','left.jpg','right.jpg'].map(async(file,i)=>{
      const url='local-review/'+file;
      return {url,angle:[0,-45,45][i],name:'Portrait Lab · AAN112',width:512,height:512,blob:await (await read(url)).blob()};
    }));
    changeSelection(items);
    const model=await (await read('local-review/AAN112-sculta-3.glb')).arrayBuffer();
    await viewer.show(model,items,'AAN112');
    const list=make('div','study-list');
    list.append(make('p','','Ava-256 · Meta Platforms, Inc. and affiliates · CC BY-NC 4.0. Noncommercial study.'));
    for(const engine of ['sculta','build123d']){
      for(const count of [1,3]){
        list.append(button((engine==='sculta'?'Sculta':'build123d')+' · '+count+' view'+(count>1?'s':''),'small-button',async()=>{
          const glb=await (await read('local-review/AAN112-'+engine+'-'+count+'.glb')).arrayBuffer();
          $('settings').elements.engine.value=engine;
          const refs=items.slice(0,count);
          changeSelection(refs.map(p=>({...p})));
          await viewer.show(glb,refs,'AAN112');
          refresh();$('stage').scrollIntoView({block:'nearest'});
        }));
      }
    }
    $('examples').after(list);
    return;
  }
  const previous=(await library.all().catch(()=>[])).find(j=>j.key&&j.local===local&&!j.study&&Date.now()-j.created<20*60*1000);
  await viewExample('pico',false);
  if(previous&&!selection.length){
    fromSaved(previous);await run(previous,false);
  }
}
start().catch(openError);
