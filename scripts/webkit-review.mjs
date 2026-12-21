import assert from 'node:assert/strict';
import {webkit} from './browser/node_modules/playwright/index.mjs';
const browser=await webkit.launch();
try{
  for (const width of [320,390,430,1366]){
    const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,locale:'pt-BR',timezoneId:'America/Fortaleza'});
    await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:3091'?route.continue():route.abort());
    page.on('pageerror',e=>console.error(e.message));
    page.setDefaultTimeout(10000);
    const button=name=>page.getByRole('button',{name,exact:true});
    await page.goto('http://127.0.0.1:3091/',{waitUntil:'networkidle'});
    await button('Adicionar encontro').click();
    await page.getByText('Escolha apenas um encontro por dia.',{exact:false}).waitFor();
    assert.ok(await button('Continuar').isDisabled());
    await page.getByRole('button',{name:/Data do encontro 2/}).click();
    await page.getByRole('dialog').getByRole('button',{name:/ 3 de fevereiro de 2099/}).click();
    await page.locator('input[type=time]').fill('11:30');
    await page.locator('input[type=checkbox]').check();
    for(let i=0;i<2;i++){
      await button('Continuar').click();
      await page.waitForFunction(()=>document.activeElement?.id==='lesson-review-title');
      assert.equal(await page.evaluate(()=>window.attempts||0),0);
      const summary=await page.locator('[aria-labelledby="lesson-review-title"]').innerText();
      console.log(width,summary);
      assert.match(summary,/480,00/);
      assert.match(summary,/11:30/);
      assert.match(summary,/03\/02\/2099/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(!i)await button('Voltar e editar aula').click();
    }
    await button('Confirmar e buscar instrutor').click();
    await page.waitForFunction(()=>window.attempts===1);
    const payload=await page.evaluate(()=>window.payload);
    assert.equal(payload.transport,'yes');
    assert.deepEqual(JSON.parse(payload.meetings).map(x=>x.hours),[3,1]);
    console.log('PASS WebKit',width);
    await page.close();
  }
} finally{await browser.close();}
