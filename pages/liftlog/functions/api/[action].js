import { workoutSnapshot } from '../../snapshot.ts';

const reply = (data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const url = 'https://api.github.com/repos/lrd0126-source/sports-apps/contents/liftlog/backup/pages-workouts.json';
async function authorized(request,env) {
  if (!env.SYNC_KEY || env.SYNC_KEY.length<32) return false;
  const digest = s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  const [a,b] = await Promise.all([digest(request.headers.get('Authorization')||''),digest('Bearer '+env.SYNC_KEY)]);
  return crypto.subtle.timingSafeEqual(a,b);
}
async function unpackJournal(payload) {
  const compressed = Uint8Array.from(atob(payload),x=>x.charCodeAt(0));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader();
  let size=0, chunks=[];
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>8000000){await reader.cancel();throw Error('too large')}
    chunks.push(value);
  }
  const data=JSON.parse(await new Blob(chunks).text());
  if(!Array.isArray(data?.workouts)||!Array.isArray(data.custom))throw Error('invalid');
  const ids=new Set();
  for(const w of data.workouts) {
    if(!w?.id || ids.has(w.id))throw Error('duplicate');
    ids.add(w.id);
  }
  for(const w of [...data.workouts,...(data.active?[data.active]:[])]) {
    if(!Number.isFinite(w?.start)||!Array.isArray(w.exercises))throw Error('invalid');
    for(const ex of w.exercises){
      if(!ex?.ex||!Array.isArray(ex.sets)||ex.sets.some(s=>!Number.isFinite(s?.w)||!Number.isFinite(s.r)))throw Error('invalid');
    }
  }
  return data;
}
async function backup(row, env) {
  if(env.ENABLE_PUBLIC_BACKUP!=='yes'||!env.BACKUP_TOKEN)return reply({state:'disabled'});
  if(!row?.payload)return reply({state:'empty'});
  const snapshot=workoutSnapshot(await unpackJournal(row.payload));
  const count=snapshot.workouts.length;
  if(!count)return reply({state:'empty'});
  const raw=new TextEncoder().encode(JSON.stringify(snapshot,null,2));
  let data='';
  for(let i=0;i<raw.length;i+=8192)data+=String.fromCharCode(...raw.subarray(i,i+8192));
  const content=btoa(data);
  if(raw.byteLength>1000000)return reply({state:'size'});
  const headers={Authorization:'Bearer '+env.BACKUP_TOKEN,'User-Agent':'LiftLog-Pages','Content-Type':'application/json'};
  const r=await fetch(url+'?ref=main',{headers});
  if(!r.ok && r.status!==404)return reply({state:'permission'});
  const last=r.ok?await r.json():{};
  if(last.sha && !last.content)return reply({state:'size'});
  if(last.content?.replace(/\s/g,'')!==content){
    const current=await env.DB.prepare('SELECT revision FROM journal WHERE id=1').first();
    if(current.revision!==row.revision)return reply({state:'retry'});
    const result=await fetch(url,{headers,method:'PUT',body:JSON.stringify({
      message:'[skip ci] LiftLog completed workouts',sha:last.sha,content,branch:'main'
    })});
    if(!result.ok)return reply({state:result.status===409?'retry':'permission'});
  }
  return reply({state:'ok',time:Date.now(),count});
}
export async function onRequest({request,env,params}){
  if(!env.DB || !(await authorized(request,env)))return reply({error:'not connected'},401);
  const action=params.action;
  const db=env.DB;
  if(!['journal','github-backup'].includes(action))return reply({},404);
  if(request.method==='GET' && action==='journal' || request.method==='POST' && action==='github-backup'){
    const row=await db.prepare('SELECT revision,payload FROM journal WHERE id=1').first();
    return action==='journal'?reply(row||{revision:0}):backup(row,env);
  }
  if(request.method!=='POST')return reply({},405);
  if(Number(request.headers.get('content-length'))>400000)return reply({},413);
  let body;
  try{body=await request.json()}catch{return reply({saved:false,reason:'format'},400)}
  const {revision,payload}=body||{};
  if(!Number.isSafeInteger(revision)||revision<0||typeof payload!=='string'||!payload.length||payload.length>360000)
    return reply({saved:false,reason:'size'});
  try{await unpackJournal(payload)}catch{return reply({saved:false,reason:'format'})}
  const result=await (revision===0?
    db.prepare('INSERT OR IGNORE INTO journal(id,revision,payload) VALUES (1,1,?)').bind(payload):
    db.prepare('UPDATE journal SET revision=revision+1,payload=? WHERE id=1 AND revision=?').bind(payload,revision)
  ).run();
  return reply({saved:result.meta.changes===1,revision:revision+1});
}
