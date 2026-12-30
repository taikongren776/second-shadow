import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
const browser=await chromium.launch({channel:process.env.BROWSER || 'chrome'});
try{
 const pg=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',offline:true,hasTouch:true});
 pg.on('pageerror',e=>console.error(e));
 pg.on('console',e=>console.log(e.text().slice(0,400)));
 for(const name of ['webgl','canvas']){
  await pg.goto(pathToFileURL('index.html').href+'?renderer='+name);
  await pg.waitForTimeout(250);
  console.log(await pg.locator('main').evaluate(x=>x.dataset.renderer));
  for(const [w,h,angle,note] of name==='webgl'?[[1440,900,0],[1440,900,45],[1440,900,90],[1280,720,0,1],[390,844,0],[375,667,45],[820,690,90],[844,390,0],[1024,768,0]]:[[1440,900,90],[390,844,45]]){
   await pg.setViewportSize({width:w,height:h});
   await pg.getByRole('button',{name:angle+'°',exact:true}).click({timeout:4000});
   if(note)await pg.getByRole('switch').click();
   await pg.waitForTimeout(120);
   await pg.screenshot({path:'output/playwright/previews/'+name+w+'-'+angle+'.png'});
   if(note)await pg.getByRole('switch').click();
  }
 }
}finally{await browser.close()}
