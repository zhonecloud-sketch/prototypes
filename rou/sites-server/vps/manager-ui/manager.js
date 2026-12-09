const token=location.hash.slice(1);
const headers={'X-Atelier-Token':token,'Content-Type':'application/json'};
const form=document.querySelector('#settings'),buttons=[...document.querySelectorAll('button')];
const names={package:'Creating package',connection:'Checking connection',deploy:'Deploying',rust:'Rebuilding Rust'};
let previousLog='',busy=false;
const message=document.querySelector('#message');
function error(text){message.textContent=text;message.hidden=false;}
async function refresh(){
  try{
    const response=await fetch('/api/status',{headers});const state=await response.json();
    if(!response.ok)throw Error(state.error);
    const {readiness,job}=state;busy=job.status==='running';
    buttons.forEach(button=>button.disabled=busy);
    if(readiness){
      const missing=Object.entries(readiness.tools).filter(([,ok])=>!ok).map(([tool])=>tool);
      document.querySelector('#readiness').textContent=readiness.rust.message+'\n'+(missing.length?'Missing local tools: '+missing.join(', ')+'. Install Windows OpenSSH Client / tar before deploying.':'SSH, SCP and compression tools are available.');
      document.querySelector('#readiness').classList.toggle('error',!readiness.rust.ok||!!missing.length);
      document.querySelector('#readyBadge').textContent=readiness.rust.ok?'Rust verified':'Rebuild needed';
      document.querySelector('#readyBadge').classList.toggle('error',!readiness.rust.ok);
    }
    const badge=document.querySelector('#jobBadge');
    badge.textContent=busy?names[job.action]:job.status==='failed'?'Needs attention':job.status==='success'?'Completed':'Ready';
    badge.classList.toggle('error',job.status==='failed');
    document.querySelector('#idle').hidden=job.status!=='idle';
    const output=document.querySelector('#log');output.hidden=job.status==='idle';
    if(previousLog!==job.log){output.textContent=job.log;output.scrollTop=output.scrollHeight;previousLog=job.log;}
    const result=document.querySelector('#result');result.hidden=!job.result;
    if(job.result){result.textContent=job.result.url?'Verified server: '+job.result.url+'\nPackage: '+job.result.archive:'Package: '+job.result.archive+'\nSHA-256: '+job.result.sha256;}
  }catch(failure){error(failure.message);}
}
async function start(action){
  if(busy)return;
  message.hidden=true;buttons.forEach(button=>button.disabled=true);
  try{
    const response=await fetch('/api/action',{method:'POST',headers,body:JSON.stringify({action,input:Object.fromEntries(new FormData(form))})});
    const result=await response.json();if(!response.ok)throw Error(result.error);
    await refresh();
  }catch(failure){error(failure.message);buttons.forEach(button=>button.disabled=false);}
}
for(const button of buttons)button.addEventListener('click',()=>start(button.id));
form.addEventListener('submit',event=>event.preventDefault());
document.querySelector('.brand').addEventListener('click',event=>event.preventDefault());
window.addEventListener('beforeunload',event=>{if(busy){event.preventDefault();event.returnValue='';}});
refresh();setInterval(refresh,1200);
