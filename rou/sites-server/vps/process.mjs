import {spawn} from 'node:child_process';

export function run(file,args,{cwd,input='',log=()=>{}}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn(file,args,{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']});
    let output='',stdout='';
    const receive=chunk=>{const value=chunk.toString();output=(output+value).slice(-65536);log(value);};
    child.stdout.on('data',chunk=>{stdout=(stdout+chunk.toString()).slice(-65536);receive(chunk);});child.stderr.on('data',receive);
    child.on('error',reject);
    child.stdin.on('error',()=>{});
    child.on('close',code=>code===0?resolve(stdout):reject(Error(`${file} failed (${code}). ${output.trim()}`)));
    child.stdin.end(input);
  });
}
