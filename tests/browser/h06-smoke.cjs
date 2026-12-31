const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const base='http://127.0.0.1:3100';
  for(const locale of ['en','bn','hi']){
   const home=await page.goto(base+'/'+locale);
   assert.equal(home.status(),200);
   assert.ok(await page.locator('h1').first().isVisible());
   for(const [entry,target] of [['student','login'],['admin-v1','admin-v1/login']]){
    await page.goto(base+'/'+locale+'/'+entry);
    await page.waitForURL(u=>u.pathname==='/'+locale+'/'+target);
    assert.equal(new URL(page.url()).pathname,'/'+locale+'/'+target);
    assert.ok(await page.locator('main h1').isVisible());
    if(entry==='student')assert.equal(await page.locator('input[type=password]').count(),0);
    assert.equal(await page.locator('main nav a[lang=bn]').getAttribute('href'),'/bn/'+target);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   await page.goto(base+'/'+locale+'/account');
   await page.waitForURL(u=>u.pathname==='/'+locale+'/login');
   assert.equal(new URL(page.url()).pathname,'/'+locale+'/login');
   assert.ok(await page.locator('h1').first().isVisible());
  }
  console.log('Public routes and unauthenticated account redirects passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
