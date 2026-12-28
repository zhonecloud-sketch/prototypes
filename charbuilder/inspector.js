import * as viewer from './viewer.js';
const $ = id=>document.getElementById(id);
const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
let open=false;

function reviewFace(step){
  const features=viewer.faceParts();
  const current=features.indexOf(viewer.state().selected);
  const index=step?(current+step+features.length)%features.length:0;
  viewer.selectPart(features[index]);
  if(viewer.state().mode!=='overlay')viewer.changeMode('overlay');
  switchTab(true);
  document.querySelector('.part-row.active')?.scrollIntoView({block:'nearest'});
  $('stage').scrollIntoView({block:'start'});
}
$('review-face').onclick=()=>reviewFace(0);
$('face-prev').onclick=()=>reviewFace(-1);
$('face-next').onclick=()=>reviewFace(1);
$('face-done').onclick=()=>{viewer.selectPart(-1);refresh()};

export function switchTab(show){
  open=show;
  $('inspector').hidden=!show;
  $('settings').hidden=show;
  press($('parts-tab'),show);
  press($('new-tab'),!show);
  if(show)refresh();
  else if(viewer.info())viewer.selectPart(-1);
}
export function refresh(){
  if(!open)return;
  const data=viewer.info();
  const {parts,solo,selected,modified}=viewer.state();
  const report=$('report');
  report.replaceChildren();
  const scroll=$('part-list').scrollTop;
  $('part-list').replaceChildren();
  $('modifiers').hidden=selected<0;
  if(!data){
    report.textContent='Open a model to inspect its parts.';return;
  }
  const sample=data.method==='source';
  const title=document.createElement('strong');
  const passed=data.parts.filter(p=>viewer.passes(p.fit)).length;
  title.textContent=sample?parts.length+' sample parts':passed+' of '+parts.length+' parts at 95% or above';
  report.append(title);
  const kind={automatic:'Detected outlines',marked:'Custom outlines',guided:'Example outlines',portrait:'Front facial and accessory outlines'}[data.method];
  report.append(sample?'Select a part to adjust its material or size. Build from the example to test the tracing.':
    (modified?'Scores describe the original build. ':'')+kind+' · '+pctValue(data.fit)+' lowest overlap. '+(data.method==='portrait'&&data.views.length>1?'Other views guide depth. ':'')+
    (data.method!=='guided'&&data.method!=='marked'?'Review the detected parts for missing details. ':''));
  if(!sample){
    const compare=document.createElement('button');
    compare.className='text-button';compare.textContent=selected<0?'View full overlay':'View part overlay';
    compare.onclick=()=>{viewer.changeMode('overlay');$('stage').scrollIntoView({block:'start'})};
    report.append(document.createElement('br'),compare);
    if(!modified&&viewer.faceParts().length){
      const face=document.createElement('button');
      face.className='text-button';face.textContent='Review face';
      face.onclick=()=>reviewFace(0);
      report.append(face);
    }
  }
  if(modified||selected>=0){
    const reset=document.createElement('button');
    reset.className='text-button';reset.textContent=modified?'Reset all':'All parts';
    reset.onclick=()=>{viewer.resetAll();refresh()};
    report.append(reset);
  }
  parts.forEach((p,i)=>{
    const row=document.createElement('div');
    row.className='part-row'+(selected===i?' active':'');
    const item=data.parts[i];
    const label=document.createElement('button');
    press(label,selected===i);
    label.className=!p.options.visible?'hidden-part':'';
    const name=document.createElement('span');
    name.textContent=p.name;
    label.append(name);
    if(!sample){
      const score=document.createElement('b');
      score.textContent=pctValue(item.fit);
      score.className='mark '+(viewer.passes(item.fit)?'pass':'warn');
      label.append(score);
      label.title=item.category+' · '+pctValue(item.initialFit)+' before, '+pctValue(item.fit)+' corrected';
    }
    label.onclick=()=>{
      viewer.selectPart(selected===i?-1:i);refresh();
      if(viewer.state().selected>=0) {
        if(!sample&&viewer.state().mode==='overlay')$('stage').scrollIntoView({block:'nearest'});
        if(window.innerWidth<=760&&viewer.state().mode!=='overlay')$('modifiers').scrollIntoView({block:'nearest'});
      }
    };
    const hide=document.createElement('button');
    hide.className='icon';hide.innerHTML=icon(p.options.visible?'eye':'hidden');
    hide.title=hide.ariaLabel=(p.options.visible?'Hide ':'Show ')+p.name;
    hide.onclick=()=>{if(solo!==-1)viewer.isolate();viewer.modify(i,{visible:!p.options.visible});refresh()};
    row.append(label,hide);$('part-list').append(row);
  });
  $('part-list').scrollTop=scroll;
  if(selected<0)return;
  const item=parts[selected],o=item.options;
  $('part-title').textContent=item.name;
  $('tint').value=o.tint;
  $('roughness').value=o.roughness??Math.round(item.surfaces[0].roughness*100);
  $('metallic').value=o.metallic??Math.round(item.surfaces[0].metallic*100);
  $('size').value=o.size;
  ['roughness','metallic','size'].forEach(id=>viewer.range($(id)));
  press($('isolate'),solo===selected);
  $('isolate').textContent=solo===selected?'Show all':'Isolate';
}
const pctValue=viewer.pct;
for(const id of ['roughness','metallic','size','tint']){
  $(id).oninput=()=>{
    if(id!=='tint')viewer.range($(id));
    viewer.modify(viewer.state().selected,{[id]:id==='tint'?$(id).value:Number($(id).value)});
  };
  $(id).onchange=refresh;
}
$('reset-part').onclick=()=>{viewer.modify(viewer.state().selected,null);refresh()};
$('isolate').onclick=()=>{viewer.isolate();refresh()};
$('parts').onclick=()=>{switchTab(true);if(window.innerWidth<=760)$('panel').scrollIntoView({block:'start'})};
$('parts-tab').onclick=()=>switchTab(true);
$('new-tab').onclick=()=>switchTab(false);
