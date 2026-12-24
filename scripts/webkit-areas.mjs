import {webkit} from '../browser/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
const browser=await webkit.launch();
const origin='http://127.0.0.1:3091';
try{
for(const width of [390,320,1366]){
 for(const [area,path] of Object.entries({aluno:'aulas',admin:'visao',instrutor:'hoje',afiliado:'inicio'})){
 const page=await browser.newPage({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500,locale:'pt-BR'});
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const url=origin+'/'+area+'/';
   const response=await page.goto(url+path,{timeout:60000,waitUntil:'networkidle'});
   assert.equal(response.status(),200);
   assert.equal(new URL(page.url()).pathname,'/'+area+'/entrar');
   await page.locator('input[name=email]').waitFor();
   assert.equal(await page.locator('input[type=password]').count(),1);
   assert.equal(await page.locator('a[href="/'+area+'/recuperar"]').count(),1);
   if(area==='admin')assert.equal(await page.locator('a[href="/admin/criar-conta"]').count(),0);
   for(const route of ['entrar','recuperar']){
     if(route==='recuperar'){
       await page.locator('a[href="/'+area+'/recuperar"]').click();
       await page.waitForURL(url+route,{waitUntil:'networkidle'});
     }
     await page.locator('input[name=email]').waitFor();
     const extra=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
     console.log('CHECK',width,area,route,extra);
     assert.ok(extra<=1);
   }
   console.log('PASS WebKit anonymous redirect, login, recovery',width,area);
   await page.close();
 }
}
}finally{await browser.close();}
