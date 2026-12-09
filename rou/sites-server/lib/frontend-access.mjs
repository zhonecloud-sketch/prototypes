import { digest, token, emailAddress } from './security.mjs';

const fail=(message,status=403)=>{throw Object.assign(new Error(message),{status});};
export function allowedOrigin(request,config) {
  const origin=request.headers.get('origin');
  return origin===new URL(request.url).origin||origin===config.FRONTEND_ORIGIN;
}
export function cors(response,request,config) {
  const origin=request.headers.get('origin');
  if(!origin||!allowedOrigin(request,config))return response;
  const headers=new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin',origin);headers.set('Vary','Origin');
  headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-Atelier-Request, X-Atelier-Access, X-Atelier-Admin, X-Atelier-Client');
  headers.set('Access-Control-Max-Age','600');
  return new Response(response.body,{status:response.status,headers});
}
export async function connectFrontend(db,config,body,limit) {
  const email=emailAddress(body.email);
  await limit(`invite:${email}`,10,900000);
  let invites;try{invites=JSON.parse(config.TEST_INVITES||'{}');}catch{fail('Tester access is not configured.',503);}
  const saved=await db.prepare('SELECT hash FROM tester_invites WHERE email=?').bind(email).first();
  const hash=saved?.hash||invites[email];
  if(typeof body.invite!=='string'||!hash||digest(body.invite.trim())!==hash)fail('The email and tester invitation code do not match.');
  const raw=token(),expires=Date.now()+30*86400000;
  await db.prepare('INSERT INTO frontend_access (hash,email,expires_at) VALUES (?,?,?)').bind(digest(raw),email,expires).run();
  return {accessToken:raw,email,expiresAt:expires};
}
export async function frontendIdentity(db,request) {
  const raw=request.headers.get('x-atelier-access');
  if(!raw)return null;
  if(!/^[a-f0-9]{64}$/.test(raw))fail('Reconnect using your tester invitation code.',401);
  const access=await db.prepare('SELECT email FROM frontend_access WHERE hash=? AND expires_at>?').bind(digest(raw),Date.now()).first();
  if(!access)fail('Tester access expired. Reconnect using your invitation code.',401);
  return {id:`frontend:${access.email}`,email:access.email};
}
