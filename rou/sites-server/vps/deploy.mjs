import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {verifyArtifacts} from './artifacts.mjs';
import {createRelease} from './release.mjs';
import {run} from './process.mjs';

export const shellQuote=value=>"'"+String(value).replaceAll("'","'\\''")+"'";
export function validateConnection(input){
  const host=String(input.host||'').trim(),user=String(input.user||'root').trim();
  if(!/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/.test(host))throw Error('Enter a VPS hostname or IPv4 address.');
  if(!/^[a-zA-Z_][a-zA-Z0-9_-]{0,31}$/.test(user))throw Error('Enter a valid SSH username.');
  const port=Number(input.port||22);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('SSH port must be between 1 and 65535.');
  const key=String(input.key||'').trim();
  if(/[\r\n\0]/.test(key))throw Error('Invalid SSH key path.');
  return {host,user,port,key:key?resolve(key):''};
}
export function validateDeployment(input){
  const connection=validateConnection(input);
  const directory=String(input.directory||'/opt/atelier-roulette').trim();
  if(!/^\/(opt|srv)\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(directory))throw Error('Installation folder must be /opt/<name> or /srv/<name>.');
  const domain=String(input.domain||'').trim().toLowerCase();
  if(!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain))throw Error('Enter the API domain without https:// or a path.');
  let origin;
  try{const url=new URL(input.origin);if(url.protocol!=='https:'||url.origin!==input.origin)throw Error();origin=url.origin;}catch{throw Error('Frontend origin must be https://hostname with no path or trailing slash.');}
  const settings={API_DOMAIN:domain,FRONTEND_ORIGIN:origin};
  for(const key of ['ADMIN_EMAILS','ADMIN_KEY_HASH']){
    const value=String(input[key]||'').trim();
    if(value.length>2048||/[\r\n\0]/.test(value))throw Error(`Invalid ${key}.`);
    if(value)settings[key]=value;
  }
  if(settings.ADMIN_KEY_HASH&&!/^[a-fA-F0-9]{64}$/.test(settings.ADMIN_KEY_HASH))throw Error('Admin key hash must be a 64-character SHA-256 hash.');
  const databaseFile=String(input.databaseFile||'').trim();
  if(databaseFile&&!/\.(dump|sql|sqlite|db)$/i.test(databaseFile))throw Error('Database import must be .dump, .sql, .sqlite or .db.');
  return {...connection,directory,domain,origin,settings,databaseFile:databaseFile?resolve(databaseFile):''};
}
function sshArgs(connection){
  const args=['-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=4'];
  if(connection.key)args.push('-i',connection.key,'-o','IdentitiesOnly=yes');
  return args;
}
export function transport(connection,execute=run,log=()=>{}){
  return {
    ssh:(command,input='')=>execute('ssh',[...sshArgs(connection),'-p',String(connection.port),`${connection.user}@${connection.host}`,command],{input,log}),
    scp:(local,remote)=>execute('scp',[...sshArgs(connection),'-P',String(connection.port),'--',local,`${connection.user}@${connection.host}:${remote}`],{log})
  };
}
export async function checkConnection(input,{execute=run,log=()=>{}}={}){
  const connection=validateConnection(input);
  if(connection.key)await stat(connection.key);
  const remote=transport(connection,execute,log);
  await remote.ssh(connection.user==='root'?"test \"$(id -u)\" = 0 && command -v bash && cat /etc/os-release":"sudo -n true && command -v bash && cat /etc/os-release");
  log('SSH connection and administrator access passed.\n');
}
export async function localStatus(){
  let rust;
  try{await verifyArtifacts();rust={ok:true,message:'Compiled Rust matches the current source.'};}catch(error){rust={ok:false,message:error.message};}
  const tools={};
  for(const tool of ['ssh','scp','tar']){
    try{await run(tool,tool==='tar'?['--version']:['-V']);tools[tool]=true;}catch(error){
      // OpenSSH scp has no version switch: usage output proves it is installed.
      tools[tool]=tool==='scp'&&/usage: scp/i.test(error.message);
    }
  }
  return {rust,tools};
}
export async function deploy(input,{execute=run,packageRelease=createRelease,send=fetch,log=()=>{}}={}){
  const config=validateDeployment(input);
  if(config.databaseFile){const info=await stat(config.databaseFile);if(!info.isFile())throw Error('Database import path is not a file.');}
  await checkConnection(config,{execute,log});
  log('Building a fresh package from the current files.\n');
  const release=await packageRelease({log});
  const remote=transport(config,execute,log);
  const staging=(await remote.ssh("umask 077; mktemp -d /tmp/atelier-upload.XXXXXXXXXX")).trim();
  if(!/^\/tmp\/atelier-upload\.[a-zA-Z0-9]+$/.test(staging))throw Error('Unexpected remote staging folder.');
  log('Transferring the release over encrypted SSH/SCP.\n');
  await remote.scp(release.archive,`${staging}/release.tar.gz`);
  await remote.ssh(`umask 077; cat > ${shellQuote(staging+'/settings.json')}`,JSON.stringify(config.settings));
  let importName='none';
  if(config.databaseFile){
    importName='database'+(config.databaseFile.toLowerCase().endsWith('.dump')?'.dump':config.databaseFile.toLowerCase().endsWith('.sql')?'.sql':'.sqlite');
    await remote.scp(config.databaseFile,`${staging}/${importName}`);
  }
  const script=(await readFile(new URL('./install-vps.sh',import.meta.url),'utf8')).replaceAll('\r\n','\n');
  const command=(config.user==='root'?'bash':'sudo -n bash')+' -s -- '+[config.directory,staging,release.name,release.sha256,importName].map(shellQuote).join(' ');
  log('Checking dependencies, preserving data, and starting the VPS services.\n');
  await remote.ssh(command,script);
  log('Checking the public HTTPS address and frontend access.\n');
  const response=await send(`https://${config.domain}/healthz`,{signal:AbortSignal.timeout(15000),redirect:'error'});
  const health=await response.json();
  if(!response.ok||!health.ok||health.backend!=='rust'||health.database!=='postgresql'||health.release!==release.name)throw Error('Public HTTPS does not report the new healthy release. Check that DNS points to this VPS.');
  const cors=await send(`https://${config.domain}/api/account/login`,{method:'OPTIONS',headers:{Origin:config.origin,'Access-Control-Request-Method':'POST'},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(cors.status!==204||cors.headers.get('access-control-allow-origin')!==config.origin)throw Error('Frontend connection check failed. Check the configured frontend origin.');
  const accountResponse=await send(`https://${config.domain}/api/account/session`,{headers:{Origin:config.origin},signal:AbortSignal.timeout(15000),redirect:'error'});
  const account=await accountResponse.json();
  if(!accountResponse.ok||account.verificationMode!=='screen')throw Error('Cannot verify on-screen registration codes on the deployed server.');
  log('Passed: PostgreSQL, Rust API, HTTPS, frontend access and on-screen registration codes.\n');
  return {...release,url:`https://${config.domain}`,directory:config.directory,verificationMode:account.verificationMode};
}
