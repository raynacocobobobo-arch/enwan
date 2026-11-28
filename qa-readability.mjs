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
 assert.equal(await p.locator('.supplement-stage .task').count(),6);
 assert.equal(await p.locator('.flow-module').count(),30);
 assert.equal(await p.locator('.original-stage').count(),8);
 await p.getByRole('button',{name:'镜头参考',exact:true}).click();
 await p.waitForSelector('.scene-choice');
 assert.equal(await p.locator('.scene-choice').count(),8);
 assert.deepEqual(data.reference_directory.map(r=>r.id),['groom','bride']);
 assert.equal(data.reference_directory.flatMap(r=>r.stages.flatMap(s=>s.groups)).length,30);
 assert.equal(data.reference_directory.flatMap(r=>r.stages.flatMap(s=>s.groups.flatMap(m=>m.original_ids))).length,61);
 assert.equal(await p.locator('#card-scope button').count(),3);
 await p.locator('#card-scope').getByRole('button',{name:'男方',exact:true}).click();
 await p.locator('#categories button').filter({hasText:/男方家 · 晨间准备/}).click();
 await p.locator('#card-groups button').filter({hasText:/^空镜$/}).click();
 const m=data.reference_directory[0].stages[0].groups[0];
 assert.equal(await p.locator('.scene-reference').count(),m.cards.length);
 assert.equal(await p.locator('.scene-photo').count(),data.cards.filter(c=>m.cards.includes(c.id)).reduce((n,c)=>n+c.images.length,0));
 assert.ok(!(await p.locator('#card-grid').innerText()).match(/\bA\d+\b/));
 await p.locator('.scene-photo').first().click();
 assert.ok(await p.locator('#lightbox').evaluate(x=>x.open));
 await p.locator('#close-light').click();
 await p.locator('#card-scope').getByRole('button',{name:'女方',exact:true}).click();
 await p.locator('#categories button').filter({hasText:/女方家 · 晨间准备/}).click();
 await p.locator('#card-groups button').filter({hasText:/^秀禾服阶段$/}).click();
 assert.equal(await p.locator('.scene-reference').count(),data.reference_directory[1].stages[0].groups[2].cards.length);
 assert.ok(await p.locator('.scene-reference').filter({hasText:'新娘变装转场'}).count());
 await p.getByRole('button',{name:'To Do List',exact:true}).click();
 await p.locator('.original-stage').first().evaluate(x=>x.open=true);
 await p.locator('.flow-module').first().getByRole('button',{name:'查看参考图'}).click();
 assert.ok(await p.locator('.scene-photo').count());
 assert.match(await p.locator('#card-path').innerText(),/男方家 · 晨间准备.*空镜/);
 for(const c of data.cards){await p.evaluate(id=>{location.hash='view=cards&card='+id},c.id);await p.waitForSelector('#card-'+c.id);assert.ok(await p.locator('#card-'+c.id+' h3').textContent());}
 assert.deepEqual(errors,[]);
 const q=await ctx.newPage();q.on('pageerror',e=>errors.push(e.message));
 await q.goto('http://127.0.0.1:8765/admin-v72.html');
 await q.waitForSelector('#task-select option',{state:'attached'});
 assert.equal(await q.locator('#task-select option').count(),311);
 assert.equal(await q.locator('#dir-stage option').count(),8);
 assert.equal(await q.locator('#dir-cards option').count(),data.cards.length);
 assert.equal(await q.locator('#task-select optgroup').count(),69);
 assert.equal(await q.locator('.scene-choice').count(),8);
 for(const r of data.reference_directory)for(const st of r.stages)for(const m of st.groups){
   const params=new URLSearchParams({side:r.id,stage:st.id,module:m.id});
   await p.goto('http://127.0.0.1:8765/#view=cards&'+params);
   await q.goto('http://127.0.0.1:8765/admin.html?'+params);
   await p.waitForSelector('.scene-reference');await q.waitForSelector('.visual-card');
   assert.deepEqual(await q.locator('.visual-card .visual-head h3').allTextContents(),await p.locator('.scene-reference-head h3').allTextContents(),r.title+' / '+st.title+' / '+m.title);
   assert.deepEqual(await q.locator('.visual-card .photo-tile img').evaluateAll(xs=>xs.map(x=>x.src)),await p.locator('.scene-photo img').evaluateAll(xs=>xs.map(x=>x.src)),m.id);
   assert.equal(await q.locator('#visual-path').innerText(),await p.locator('#card-path').innerText());
   assert.ok(!(await q.locator('#visual-cards').innerText()).match(/\bA\d+\b/));
 }
 await q.goto('http://127.0.0.1:8765/admin.html');await q.waitForSelector('#task-select option',{state:'attached'});
 await q.locator('#task-admin > summary').click();
 await q.locator('#task-select').selectOption('L-groom-4-1');
 assert.equal(await q.locator('#ttitle').inputValue(),'戒指特写（旋转 / 光影）');
 assert.deepEqual(errors,[]);
 console.log('PASS: 265 original labels exact; 61 groups, 30 modules, 8 stages, 6 technical checks, 311 active admin options; no repeated preview or browser errors');
}finally{await b.close()}
