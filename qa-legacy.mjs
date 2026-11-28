import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const report=JSON.parse(fs.readFileSync('legacy-restoration-report.json'));
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const c=await b.newContext();const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:8765/');
 assert.equal(await p.locator('.group-row').count(),61);
 assert.equal(await p.locator('.group-spec').count(),61);
 assert.equal(await p.locator('.group-tip').count(),29);
 await p.getByRole('button',{name:'摄影指导原则',exact:true}).click();
 await p.waitForSelector('#original-principles');
 assert.equal(await p.locator('#original-principles dt').count(),9);
 await p.getByRole('button',{name:'02 · 镜头参考'}).click();
 await p.waitForSelector('#library-count');
 assert.match(await p.locator('#library-count').textContent(),/35.*144/);
 assert.deepEqual(errors,[]);
 console.log('PASS: 61 group specs, 29 tips, 9 principles, 35 cards / 144 published images, no browser errors');
 // Read-only backend validation against the QA branch after data commit.
 const q=await c.newPage();
 await q.route('**/github-direct-v73.js',async route=>{await route.fulfill({contentType:'application/javascript',body:fs.readFileSync('github-direct-v73.js','utf8').replace('BRANCH="main"','BRANCH="qa/legacy-restoration"')})});
 await q.goto('http://127.0.0.1:8765/admin-v72.html');
 await q.locator('#admin-password').fill(process.env.GH_TEST_TOKEN);
 await q.locator('#login').click();
 await q.waitForFunction(()=>document.querySelector('#status').textContent.includes('已记住此设备'),{},{timeout:90000});
 await q.locator('#tab-trash').click();
 assert.equal(await q.locator('#trash-panel').isVisible(),true);
 assert.equal(Number((await q.locator('#trash-total').textContent()).replace(/[^0-9]/g,'')),report.trash);
 await q.reload();
 await q.waitForFunction(()=>document.querySelector('#status').textContent.includes('已自动连接 GitHub'),{},{timeout:90000});
 console.log('PASS: actual GitHub API reads restored ledger and recycle bin; refresh retains authentication');
}finally{await b.close()}
