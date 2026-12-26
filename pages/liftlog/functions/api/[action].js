import { workoutSnapshot } from '../../snapshot.ts';

const reply = (data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const url = 'https://api.github.com/repos/lrd0126-source/sports-apps/contents/liftlog/backup/pages-workouts.json';
async function authorized(request,env) {
  if (!env.SYNC_KEY || env.SYNC_KEY.length<32) return false;
  const digest = s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  const [a,b] = await Promise.all([digest(request.headers.get('Authorization')||''),digest('Bearer '+env.SYNC_KEY)]);
  return crypto.subtle.timingSafeEqual(a,b);
}
async function backup(row, env) {
  if(env.ENABLE_PUBLIC_BACKUP!=='yes'||!env.BACKUP_TOKEN)return reply({state:'disabled'});
  if(!row?.payload)return reply({state:'empty'});
  const compressed = Uint8Array.from(atob(row.payload),x=>x.charCodeAt(0));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader();
  let size=0, chunks=[];
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>8000000)return reply({state:'size'});
    chunks.push(value);
  }
  const snapshot=workoutSnapshot(JSON.parse(await new Blob(chunks).text()));
  const count=snapshot.workouts.length;
  if(!count)return reply({state:'empty'});
  const raw=new TextEncoder().encode(JSON.stringify(snapshot,null,2));
  let data='';
  for(let i=0;i<raw.length;i+=8192)data+=String.fromCharCode(...raw.subarray(i,i+8192));
  const content=btoa(data);
  const headers={Authorization:'Bearer '+env.BACKUP_TOKEN,'User-Agent':'LiftLog-Pages','Content-Type':'application/json'};
  const r=await fetch(url,{headers});
  if(!r.ok && r.status!==404)return reply({state:'permission'});
  const last=r.ok?await r.json():{};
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
  const {revision,payload}=await request.json();
  if(!Number.isSafeInteger(revision)||revision<0||typeof payload!=='string'||!payload.length||payload.length>360000)
    return reply({saved:false,reason:'size'});
  const result=await (revision===0?
    db.prepare('INSERT OR IGNORE INTO journal(id,revision,payload) VALUES (1,1,?)').bind(payload):
    db.prepare('UPDATE journal SET revision=revision+1,payload=? WHERE id=1 AND revision=?').bind(payload,revision)
  ).run();
  return reply({saved:result.meta.changes===1,revision:revision+1});
}
