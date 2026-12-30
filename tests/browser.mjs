import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { checkPixels } from './pixels.mjs';

const browser=await chromium.launch({channel:process.env.BROWSER || 'chrome'});
const file=pathToFileURL('index.html').href;
const folder='output/playwright/';
mkdirSync(folder,{recursive:true});
const errors=[],network=[];
const report={browser:browser.version(),offline:true,network,errors};
async function open(options,query='',auto=true){
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1440,height:900},...options});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  if(auto)await page.goto(file+query);
  return page;
}
async function state(page){
  return page.locator('main').evaluate(x=>({
    angle:+x.dataset.theta,yaw:+x.dataset.yaw,time:+x.dataset.time,
    renderer:x.dataset.renderer,running:x.dataset.playing==='true',
    free:x.classList.contains('free'),done:x.classList.contains('done'),
    dpr:x.querySelector('#wire').width/x.clientWidth
  }));
}
async function view(page,n){
  await page.getByRole('button',{name:n+'°',exact:true}).click();
  const s=await state(page);
  assert.equal(s.angle,n);
  assert.equal(s.yaw,0);
  assert.ok(!s.free && !s.running);
}
async function still(page,name){
  await page.mouse.move(1,1);
  await page.evaluate(async()=>{ await document.fonts.ready; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); });
  await page.waitForTimeout(120);
  return page.screenshot({animations:'disabled',path:name?folder+name+'.png':undefined});
}
async function fixed(backend){
  const p=await open({},'?renderer='+backend);
  const init=await state(p);
  assert.equal(init.renderer,backend);
  assert.equal(init.angle,0);
  assert.equal(init.running,false);
  const checks=[];
  let first;
  for(const theta of [0,45,90]){
    await view(p,theta);
    const png=await still(p,backend+'-'+theta);
    if(!theta)first=png;
    checks.push(await checkPixels(p,png,theta));
  }
  await view(p,0);
  const last=await still(p);
  if(!first.equals(last))writeFileSync(folder+backend+'-return.png',last);
  assert.ok(first.equals(last),'0° round-trip PNG mismatch');
  report[backend]={checks,identicalPNG:true};
  await p.getByRole('switch').click();
  const label=await p.locator('aside').innerText();
  for(const term of ['44 顶点','64 条定义边','42 条纵向边','22 条连接肋','校验通过','cosθ','sinθ'])assert.ok(label.includes(term));
  await p.keyboard.press('Escape');
  assert.ok(!await p.locator('aside').isVisible());
  await p.keyboard.press('2');
  await p.keyboard.press('ArrowUp');
  assert.equal((await state(p)).angle,46);
  await p.keyboard.press('Shift+ArrowLeft');
  assert.equal((await state(p)).angle,41);
  await p.keyboard.press('End');
  assert.equal((await state(p)).angle,90);
  await p.keyboard.press('Home');
  assert.equal((await state(p)).angle,0);
  const track=p.getByRole('slider');
  await track.click();
  assert.ok(Math.abs((await state(p)).angle-45)<.4);
  await track.press('ArrowRight');
  assert.ok(Math.abs((await state(p)).angle-46)<.4);
  await p.mouse.move(700,590);await p.mouse.down();await p.mouse.move(700,180,{steps:5});await p.mouse.up();
  assert.equal((await state(p)).angle,90);
  await p.keyboard.press('1');
  await p.getByText('自由观察',{exact:true}).click();
  await p.mouse.move(740,475);await p.mouse.down();await p.mouse.move(540,365,{steps:7});await p.mouse.up();
  const free=await state(p);
  assert.ok(free.free && free.yaw!==0 && free.angle!==0);
  await still(p,backend+'-free');
  await p.keyboard.press('v');
  assert.equal((await state(p)).angle,0);
  await p.keyboard.press('2');
  await p.keyboard.press('v');
  await p.keyboard.press('ArrowRight');
  assert.equal((await state(p)).yaw,1);
  await p.getByRole('button',{name:'恢复校准视角'}).click();
  const reset=await state(p);
  assert.ok(!reset.free && reset.angle===0 && reset.yaw===0 && !reset.running);
  await p.keyboard.press('2');
  await p.keyboard.press('k');
  await p.waitForTimeout(390);
  await p.keyboard.press('k');
  const paused=await state(p);
  assert.ok(!paused.running && paused.angle>45 && paused.angle<90);
  await p.waitForTimeout(200);
  assert.equal((await state(p)).angle,paused.angle);
  await p.getByRole('button',{name:'播放',exact:true}).click();
  await p.waitForTimeout(300);
  await p.getByRole('button',{name:'暂停',exact:true}).click();
  assert.ok((await state(p)).angle>paused.angle);
  await p.locator('#stage').focus();
  await p.keyboard.press('Space');
  assert.ok((await state(p)).running);
  await p.keyboard.press('Space');
  assert.ok(!(await state(p)).running);
  await p.keyboard.press('r');
  await p.keyboard.press('g');
  assert.ok(await p.locator('aside').isVisible());
  await p.keyboard.press('g');
  await p.mouse.move(0,0);
  await view(p,45);
  if(backend==='webgl'){
    await p.evaluate(()=>document.querySelector('#wire').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await p.waitForFunction(()=>document.querySelector('main').dataset.renderer==='canvas');
    assert.equal((await state(p)).angle,45);
    report.contextLoss='canvas, 45°';
  }
  report[backend].mouseKeyboardPlayback=true;
  await p.close();
}

async function touch(){
  const p=await open({hasTouch:true,isMobile:true,deviceScaleFactor:3,viewport:{width:390,height:844}});
  const cdp=await p.context().newCDPSession(p);
  const atAngle=theta=>p.waitForFunction(t=>+document.querySelector('main').dataset.theta===t,theta);
  async function drag(x,y,x2,y2){
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',[{x,y}]);
    for(let i=1;i<=5;i++)await send('touchMove',[{x:x+(x2-x)*i/5,y:y+(y2-y)*i/5}]);
    await send('touchEnd',[]);
    await p.waitForTimeout(75);
  }
  assert.equal((await state(p)).dpr,1.5);
  await still(p,'mobile-0');
  await drag(185,515,185,190);
  assert.equal((await state(p)).angle,90);
  await p.getByRole('button',{name:'45°',exact:true}).tap();
  await atAngle(45);
  assert.equal((await state(p)).angle,45);
  await still(p,'mobile-45');
  await p.getByRole('button',{name:'自由观察',exact:true}).tap();
  await drag(100,330,255,440);
  const free=await state(p);
  assert.ok(free.free && free.yaw!==0);
  await p.getByRole('button',{name:'返回校准'}).tap();
  await atAngle(45);
  assert.equal((await state(p)).angle,45);
  await p.getByRole('button',{name:'恢复校准视角'}).tap();
  await atAngle(0);
  assert.equal((await state(p)).angle,0);
  const b=await p.getByRole('slider').boundingBox();
  await drag(b.x+9,b.y+21,b.x+b.width-2,b.y+21);
  assert.equal((await state(p)).angle,90);
  await p.getByRole('switch').tap();
  await p.locator('aside').waitFor();
  assert.ok(await p.locator('aside').isVisible());
  await still(p,'mobile-notes');
  await p.getByRole('button',{name:'关闭几何注释'}).tap();
  await p.getByRole('button',{name:'播放',exact:true}).tap();
  await p.getByRole('button',{name:'暂停',exact:true}).tap();
  await p.waitForFunction(()=>document.querySelector('main').dataset.playing==='false');
  assert.ok(!(await state(p)).running);
  report.touch={simulated:true,dpr:1.5,stage:true,slider:true,buttons:true};
  await p.close();
}

async function auto(){
  const p=await open({reducedMotion:'no-preference',viewport:{width:1200,height:750}},'',false);
  // Save the actual animation states on animation frames without setting the clock.
  await p.addInitScript(()=>{
    window.trace=[];
    function collect(){
      const x=document.querySelector('main');
      if(x && x.dataset.playing){
        const t=+x.dataset.time;
        window.trace.push([performance.now(),t,+x.dataset.theta,x.dataset.playing,x.classList.contains('done')]);
      }
      requestAnimationFrame(collect);
    }
    requestAnimationFrame(collect);
  });
  await p.goto(file);
  await p.waitForFunction(()=>document.querySelector('main').dataset.time==='10000',null,{timeout:16000});
  await p.waitForTimeout(160);
  const frames=await p.evaluate(()=>window.trace);
  const active=frames.filter(f=>f[1]>0 && f[1]<7000);
  assert.ok(active.length>=10);
  assert.ok(frames[0][2]===0 && frames[0][3]==='true');
  const end=frames.at(-1), start=active[0][0]-active[0][1];
  assert.ok(end[3]==='false' && end[2]===90 && end[4]);
  for(let i=1;i<frames.length;i++)assert.ok(frames[i][2]>=frames[i-1][2]);
  const at=t=>frames.find(f=>f[0]>=start+t);
  assert.equal(at(1300)[2],0);
  assert.ok(Math.abs(at(4500)[2]-45)<5);
  assert.ok(at(7600)[2]===90 && !at(8150)[4] && at(9300)[4]);
  const elapsed=frames.find(f=>f[1]===10000)[0]-start;
  assert.ok(Math.abs(elapsed-10000)<300);
  report.demo={elapsedMs:elapsed,projectionFrames:active.length,firstMotion:active[0][1],cityAt:frames.find(f=>f[2]===90)[1],replayAt:frames.find(f=>f[4])[1],ended:true};
  await still(p,'demo-end');
  await p.locator('#again').click();
  const restarted=await state(p);
  assert.ok(!restarted.done && restarted.running && restarted.angle===0);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>document.querySelector('main').dataset.playing==='false');
  report.reducedMotion=true;
  await p.close();
}
async function lowPower(){
  const p=await open({},'',false);
  await p.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2}));
  await p.goto(file);
  assert.equal((await state(p)).renderer,'canvas');
  await view(p,90);
  report.lowPower=true;
  await p.close();
}
async function suspension(){
  const p=await open({});
  await view(p,45);
  // The test runner can keep a headless tab visible even when another tab is active.
  // Simulate just the Page Visibility / Page Lifecycle signals, keeping real animation time.
  const hide=()=>p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('freeze'));
  });
  const show=()=>p.evaluate(()=>{
    document.dispatchEvent(new Event('resume'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.keyboard.press('k');
  await p.waitForTimeout(190);
  await hide();
  const frozen=await state(p);
  await p.waitForTimeout(800);
  assert.equal((await state(p)).time,frozen.time);
  await show();
  await p.waitForTimeout(240);
  const recovered=await state(p);
  assert.ok(recovered.running && recovered.time>frozen.time && recovered.time-frozen.time<600,JSON.stringify(recovered));
  await p.keyboard.press('k');
  const stopped=await state(p);
  await hide();
  await p.waitForTimeout(150);
  await show();
  await p.waitForTimeout(100);
  assert.equal((await state(p)).time,stopped.time);
  report.lifecycle={simulated:true,noHiddenTime:true,manualPauseRetained:true};
  await p.close();
}
try{
  for(const backend of ['webgl','canvas'])await fixed(backend);
  await touch();
  await lowPower();
  await suspension();
  await auto();
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  writeFileSync('proof/browser.json',JSON.stringify(report,null,2)+'\n');
  console.log('Passed.',report.demo);
} finally {await browser.close()}
