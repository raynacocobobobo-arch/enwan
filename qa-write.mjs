import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const token=process.env.GH_TEST_TOKEN;
const base='https://api.github.com/repos/raynacocobobobo-arch/enwan';
const branch='qa-write-v73-'+process.env.GITHUB_RUN_ID;
async function api(path,method='GET',body){const res=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!res.ok)throw Error(method+' '+path+' '+res.status);return res.status===204?null:res.json()}
const main=await api('/git/ref/heads/main');
await api('/git/refs','POST',{ref:'refs/heads/'+branch,sha:main.object.sha});
try{
 const source=fs.readFileSync('github-direct-v73.js','utf8').replace('BRANCH="main"','BRANCH="'+branch+'"');
 const sandbox={window:{},fetch:(u,o)=>{if(o.method!=='GET'&&String(u).includes('/git/refs/heads/')&&!String(u).endsWith('/'+branch))throw Error('Production ref write blocked');return fetch(u,o)},crypto:webcrypto,TextEncoder,TextDecoder,atob,btoa,structuredClone,console};
 vm.createContext(sandbox);vm.runInContext(source,sandbox);
 for(const example of ['ghp_example','github_pat_example','ghs_example'])assert.equal(typeof sandbox.window.ENWAN_DIRECT(example),'function');
 const run=sandbox.window.ENWAN_DIRECT(token);
 let v=await run('load');const card=v.data.cards[0].id;const other=v.data.cards[1].id;
 // Unique synthetic PNG: valid PNG bytes plus a run-specific trailing marker; no real photo used.
 const bytes=Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=','base64'),Buffer.from(process.env.GITHUB_RUN_ID)]);
 v=await run('add_photos',{card,files:[{name:'QA synthetic test',content:bytes.toString('base64'),width:1,height:1}]});
 const a=v.results[0];assert.equal(a.status,'added');
 const item={source:a.source_key,path:a.path,card};
 v=await run('batch_photos',{operation:'delete',items:[item],target:null});
 assert.equal(v.published.some(r=>r.source_key===item.source),false);
 v=await run('batch_photos',{operation:'restore',items:[item],target:other});
 assert.equal(v.published.find(r=>r.source_key===item.source).assigned_card_id,other);
 item.card=other;
 v=await run('batch_photos',{operation:'delete',items:[item],target:null});
 v=await run('purge_photos',{items:[item]});
 assert.ok(v.removed_paths.includes(item.path));assert.ok(Object.values(v.groups).flat().find(r=>r.source_key===item.source).purged_at);
 const after=await api('/git/trees/'+v.baseTree+'?recursive=1');assert.equal(after.tree.some(x=>x.path===item.path),false);
 const reload=sandbox.window.ENWAN_DIRECT(token);v=await reload('load');assert.ok(Object.values(v.groups).flat().find(r=>r.source_key===item.source).purged_at);
 assert.equal((await api('/git/ref/heads/main')).object.sha,main.object.sha);
 console.log('PASS: isolated real API upload, delete, restore, purge, reload; production main unchanged');
}finally{await api('/git/refs/heads/'+branch,'DELETE')}
