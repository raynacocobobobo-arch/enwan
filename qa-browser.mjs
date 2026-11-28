import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext();
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/admin-v72.html');
 await page.locator('#show-auth').click();
 await page.locator('#admin-password').fill(process.env.GH_TEST_TOKEN);
 assert.equal(await page.locator('#remember-device').isChecked(),true);
 await page.locator('#login').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已记住此设备'),{},{timeout:90000});
 assert.equal(await page.locator('#auth').isVisible(),false);
 assert.equal(await page.evaluate(()=>Boolean(localStorage.getItem('enwan-admin-github-pat-v1'))),true);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已自动连接 GitHub'),{},{timeout:90000});
 await page.locator('#tab-trash').click();
 assert.equal(await page.locator('#trash-panel').isVisible(),true);
 const n=await page.locator('#trash-total').textContent();assert.match(n,/张/);
 await page.locator('#tab-live').click();
 await page.locator('#logout').click();
 await page.waitForFunction(()=>!localStorage.getItem('enwan-admin-github-pat-v1'));
 assert.equal(await page.locator('#auth').isVisible(),false);
 assert.equal(await page.locator('#show-auth').isVisible(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS: real GitHub load, remember device, reload, recycle bin, logout');
}finally{await browser.close()}
