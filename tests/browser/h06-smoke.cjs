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
   await page.goto(base+'/'+locale+'/account');
   assert.equal(new URL(page.url()).pathname,'/'+locale+'/login');
   assert.ok(await page.locator('h1').first().isVisible());
  }
  console.log('Public routes and unauthenticated account redirects passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
