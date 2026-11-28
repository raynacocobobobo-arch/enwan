import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data.js','utf8').trim().replace(/^window\.ENWAN_DATA\s*=\s*/,'').replace(/;$/,''));
const origs=['groom','bride'].map(s=>JSON.parse(fs.readFileSync('legacy-source/'+s+'.json','utf8')));
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const ctx=await b.newContext();const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:8765/');
 await p.waitForSelector('.group-row');
 assert.equal(await p.locator('.group-row').count(),61);
 assert.equal(await p.locator('.group-spec').count(),61);
 assert.equal(await p.locator('.note-preview').count(),0);
 let checked=0;
 for(const source of origs)for(const g of source.segs){
  const loc=p.locator('#task-G-L-'+source.side+'-'+g.n+'').locator('..');
  const expected=g.items.map(t=>t.t);
  const actual=await loc.locator('.shot-note-text').allTextContents();
  assert.deepEqual(actual,expected,source.side+' group '+g.n);
  checked+=actual.length;
 }
 assert.equal(checked,265);
 assert.equal(await p.locator('.supplement-stage .task').count(),110);
 await p.getByRole('button',{name:'02 · 镜头参考'}).click();
 await p.waitForSelector('.reference-tile');
 assert.equal(await p.locator('.reference-tile').count(),data.cards.length);
 assert.deepEqual(data.reference_directory.map(r=>r.id),['groom','bride']);
 assert.equal(data.reference_directory.flatMap(r=>r.stages.flatMap(s=>s.groups)).length,61);
 assert.equal(await p.locator('#card-scope button').count(),3);
 await p.locator('#card-scope button').filter({hasText:/^男方 /}).click();
 await p.locator('#categories button').filter({hasText:/^开场空镜$/}).click();
 await p.locator('#card-groups button').filter({hasText:/^小区空镜$/}).click();
 assert.equal(await p.locator('.reference-tile').count(),2);
 await p.locator('#card-scope button').filter({hasText:/^女方 /}).click();
 await p.locator('#categories button').filter({hasText:/^新娘准备$/}).click();
 await p.locator('#card-groups button').filter({hasText:/^新娘变装/}).click();
 assert.equal(await p.locator('.reference-tile').count(),1);
 assert.match(await p.locator('.reference-tile').textContent(),/新娘变装转场/);
 for(const c of data.cards){await p.evaluate(id=>{location.hash='view=cards&card='+id},c.id);await p.waitForSelector('#card-'+c.id);assert.ok(await p.locator('#card-'+c.id+' h3').textContent());}
 assert.deepEqual(errors,[]);
 const q=await ctx.newPage();q.on('pageerror',e=>errors.push(e.message));
 await q.goto('http://127.0.0.1:8765/admin-v72.html');
 await q.waitForSelector('#task-select option',{state:'attached'});
 assert.equal(await q.locator('#task-select option').count(),375);
 assert.equal(await q.locator('#dir-stage option').count(),11);
 assert.equal(await q.locator('#dir-cards option').count(),data.cards.length);
 assert.equal(await q.locator('#task-select optgroup').count(),71);
 await q.locator('#task-admin > summary').click();
 await q.locator('#task-select').selectOption('L-groom-4-1');
 assert.equal(await q.locator('#ttitle').inputValue(),'戒指特写（旋转 / 光影）');
 assert.deepEqual(errors,[]);
 console.log('PASS: 265 original labels exact; 61 groups, 110 supplemental tasks, directory cards, 375 admin options; no repeated preview or browser errors');
}finally{await b.close()}
