import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--disable-gpu-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.route('**/assets/anatomy/body.glb',async route=>{await new Promise(resolve=>setTimeout(resolve,900));await route.continue();});
 await page.goto('http://127.0.0.1:4300');
 const preview=await page.locator('.body-placeholder').boundingBox();
 await page.locator('[data-ready="true"]').waitFor();
 const actual=await page.evaluate(()=>{
   const c=ng.getComponent(document.querySelector('app-anatomy-viewer'));const p=c.meshes.get('body-male').geometry.getAttribute('position');
   let top=Infinity,bottom=-Infinity;for(let i=0;i<p.count;i++){c.projected.set(p.getX(i),p.getY(i),p.getZ(i)).project(c.camera);const y=(1-c.projected.y)*c.height/2;top=Math.min(top,y);bottom=Math.max(bottom,y);}
   const bounds=document.querySelector('app-anatomy-viewer canvas').getBoundingClientRect();return{top:top+bounds.top,bottom:bottom+bounds.top,height:bottom-top};
 });
 assert.ok(Math.abs(preview.height-actual.height)/actual.height<.025,'Loading outline must match the delivered body height');
 assert.ok(Math.abs((preview.y+preview.height/2)-(actual.top+actual.bottom)/2)<12,'Loading and scene centers must match');
 await page.locator('.explore-link').hover({position:{x:2,y:8}});await page.waitForTimeout(260);
 assert.ok(await page.locator('.explore-link').evaluate(el=>getComputedStyle(el,'::after').transform.startsWith('matrix(0,')&&getComputedStyle(el).borderTopWidth==='0px'));
 await page.mouse.move(700,300);await page.waitForTimeout(260);
 assert.ok(await page.locator('.explore-link').evaluate(el=>getComputedStyle(el,'::after').transform.startsWith('matrix(1,')));
 for(const [x,y,sign]of[[1900,1500,1],[-900,-700,-1]]){
   await page.mouse.move(940,700);await page.mouse.down();await page.mouse.move(x,y,{steps:15});
   const result=await page.evaluate(()=>{const c=ng.getComponent(document.querySelector('app-anatomy-viewer'));return[c.rig.rotation.x,c.rig.rotation.y];});
   assert.ok(result.every(value=>Math.abs(value-sign*Math.PI)<.0001));
   await page.mouse.up();
   await page.waitForFunction(()=>{const c=ng.getComponent(document.querySelector('app-anatomy-viewer'));return Math.abs(c.rig.rotation.x)+Math.abs(c.rig.rotation.y)<.001;});
 }
 await page.close();
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await mobile.goto('http://127.0.0.1:4300');await mobile.locator('[data-ready="true"]').waitFor();
 assert.equal(await mobile.locator('.touch-rotate, .rotate-hint').count(), 0);
 const cdp=await mobile.context().newCDPSession(mobile);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:580}]});
 for(let step=1;step<=8;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195+step*14,y:580}]});
 assert.ok(await mobile.evaluate(()=>Math.abs(ng.getComponent(document.querySelector('app-anatomy-viewer')).rig.rotation.y)>.5&&scrollY===0));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await mobile.waitForFunction(()=>Math.abs(ng.getComponent(document.querySelector('app-anatomy-viewer')).rig.rotation.y)<.001&&scrollY===0);
 await mobile.close();
 console.log('PASS Loading framing matches the body; underlines withdraw and return; both rotation axes clamp at ±180°; touch rotation works without scrolling.');
}finally{await browser.close();}
