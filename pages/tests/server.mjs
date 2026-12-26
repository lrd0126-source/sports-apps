import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {timingSafeEqual} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {onRequest} from '../liftlog/functions/api/[action].js'
import {workoutSnapshot} from '../liftlog/snapshot.ts'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('pages/liftlog/schema.sql','utf8'))
crypto.subtle.timingSafeEqual=timingSafeEqual
const env={SYNC_KEY:crypto.randomUUID(),DB:{prepare(sql){const st=db.prepare(sql);return {first:()=>st.get(),bind:(...args)=>({run:()=>({meta:st.run(...args)})})}}}}
const post=async(body,token=env.SYNC_KEY,action='journal')=>onRequest({env,request:new Request('https://example.org/api/'+action,{headers:{Authorization:'Bearer '+token},method:body?'POST':'GET',body:JSON.stringify(body)}),params:{action}})
assert.equal((await post(undefined,'invalid')).status,401)
assert.deepEqual(await (await post()).json(),{revision:0})
const rec={workouts:[{start:100,id:'one',title:'1',notes:'hidden',exercises:[{ex:'bench',sets:[{done:true,w:10,r:3},{done:false,w:20,r:5}]}]}],custom:[],email:'hidden'}
const payload=gzipSync(JSON.stringify(rec)).toString('base64')
for(const [revision,ok] of [[0,true],[0,false],[1,true],[1,false]])assert.equal((await(await post({payload,revision})).json()).saved,ok)
assert.deepEqual(await(await post()).json(),{revision:2,payload})
assert.equal((await(await post({},env.SYNC_KEY,'github-backup')).json()).state,'disabled')
let filtered=workoutSnapshot(rec)
assert.equal(filtered.workouts[0].exercises[0].sets.length,1)
assert(!JSON.stringify(filtered).includes('hidden'))
console.log('D1 SQL + auth adapter + conflict + filtering passed')
for (const bad of ['not a gzip file',gzipSync('{}').toString('base64'),gzipSync(JSON.stringify({...rec,workouts:[...rec.workouts,...rec.workouts]})).toString('base64')]){
  const result=await(await post({revision:2,payload:bad})).json()
  assert.equal(result.saved,false)
  assert.deepEqual(await(await post()).json(),{revision:2,payload})
}
assert.equal((await(await post({revision:2,payload:'a'.repeat(360001)})).json()).reason,'size')
env.ENABLE_PUBLIC_BACKUP='yes'
env.BACKUP_TOKEN='test-only'
let remote='', writes=0
globalThis.fetch=async (url,options)=>{
  if(options.method==='PUT'){
    remote=JSON.parse(options.body).content
    writes++
    return Response.json({ok:true})
  }
  return remote?Response.json({sha:'fake',content:remote}):Response.json({},{status:404})
}
for(let i=0;i<2;i++)assert.equal((await(await post({},env.SYNC_KEY,'github-backup')).json()).state,'ok')
assert.equal(writes,1)
assert.deepEqual(JSON.parse(Buffer.from(remote,'base64').toString()),filtered)
console.log('Invalid updates rejected; repeated backup writes suppressed')
