import {webkit} from './browser/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
const browser=await webkit.launch();
try{
for(const width of [390,320,1366]){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,locale:'pt-BR'});
 page.setDefaultTimeout(12000);
 const threads=['Ana','Bia'].map((name,i)=>({name,id:'00000000-0000-4000-8000-00000000000'+i,code:'VNT-'+i,peerId:'demo'+i,unread:1,notificationIds:[],lastAt:'2026-12-2'+(4-i)+'T10:00:00Z',preview:'teste'}));
 const requests=[];
 page.on('pageerror',err=>console.error(err.message));
 await page.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url());
   if(url.origin!=='http://127.0.0.1:3091')return route.abort();
   if(url.pathname!=='/aluno/chat-live')return route.continue();
   if(r.method()==='POST'){
     const data=r.postDataJSON();
     if(data.type==='send'){requests.push({route,data});return;}
     return route.fulfill({json:{ids:[]}});
   }
   const thread=threads.find(t=>t.id===url.searchParams.get('bookingId'));
   return route.fulfill({json:{threads,thread,viewerId:'test',messages:[],featuresReady:true,showOnline:true,hasOlder:false,peerRead:null,peerLastSeen:null}});
 });
 await page.goto('http://127.0.0.1:3091/');
 const input=page.getByRole('textbox');
 const send=page.getByRole('button',{name:'Enviar mensagem',exact:true});
 const tab=name=>page.getByRole('button',{name:new RegExp('Abrir conversa com '+name+', reserva')});
 await page.getByRole('button',{name:/Abrir conversa com Ana, 1/}).click();
 await input.fill('primeira');
 const request=()=>page.waitForRequest(r=>r.url().endsWith('/chat-live')&&r.method()==='POST'&&r.postDataJSON().type==='send');
 await Promise.all([request(),send.click()]);
 await tab('Bia').click();
 await input.fill('segunda');
 await Promise.all([request(),send.click()]);
 await input.fill('novo rascunho');
 assert.deepEqual(requests.map(q=>q.data.bookingId),threads.map(t=>t.id));
 await requests[0].route.fulfill({json:{error:'Falha em Ana'},status:503});
 await requests[1].route.fulfill({json:{ok:true}});
 await page.waitForFunction(()=>!document.querySelector('button[aria-label="Enviar mensagem"]').disabled);
 assert.equal(await input.inputValue(),'novo rascunho');
 assert.equal(await page.getByText('Falha em Ana').count(),0);
 await tab('Ana').click();
 await page.getByText('Falha em Ana').waitFor();
 assert.equal(await input.inputValue(),'primeira');
 await tab('Bia').click();
 assert.equal(await input.inputValue(),'novo rascunho');
 assert.equal(requests.length,2);
 console.log('PASS WebKit independent reservations',width);
 await page.close();
}
}finally{await browser.close();}
