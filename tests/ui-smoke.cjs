const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const errors=[];page.on('pageerror',err=>errors.push(err.message));
await page.addInitScript(()=>{let tasks=[];window.MindDropNative={tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),save:t=>{const v=JSON.parse(t);v.id=v.id||'test-'+(tasks.length+1);v.createdAt=Date.now();v.alarmState=v.remind?'scheduled':'none';tasks=[...tasks.filter(x=>x.id!==v.id),v];return JSON.stringify(v)},remove:id=>{tasks=tasks.filter(x=>x.id!==id);return '{"ok":true}'},setTheme:()=>{},requestSetup:()=>{},dictate:()=>{}}});
await page.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await page.waitForSelector('#welcome:not(.hidden)');await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>f.family==='Rubik'&&f.status==='loaded')),'Rubik font did not load');await page.waitForTimeout(200);
const shot=process.env.UI_SCREENSHOTS;if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-welcome.png')});}
async function send(t){await page.locator('#input').fill(t);await page.locator('#send').click()}
await send('מה המצב?');assert.equal(await page.locator('.bubble.bot.task').count(),0);assert.match(await page.locator('.bubble.bot').last().textContent(),/היי/);
await send('תזכיר לי מחר להכין שיעור');assert.match(await page.locator('.bubble.bot').last().textContent(),/באיזו שעה/);
await page.getByRole('button',{name:'לא משנה, 12:00'}).click();assert.equal(await page.locator('.bubble.bot.task').count(),1);
await send('תזכיר לי עוד שתי דקות לקנות חלב');assert.equal(await page.locator('.bubble.bot.task').count(),2);
async function visibleLayout(){const dimensions=await page.evaluate(()=>{const b=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height}};return {composer:b('#composer'),nav:b('nav'),header:b('header'),scroll:b('#scroll'),width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}});assert.ok(dimensions.composer.top>=dimensions.header.bottom-1,JSON.stringify(dimensions));assert.ok(dimensions.composer.bottom<=dimensions.nav.top+1,JSON.stringify(dimensions));assert.ok(dimensions.header.top>=-1,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom>=dimensions.height-5,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom<=dimensions.height+1,JSON.stringify(dimensions));assert.ok(dimensions.composer.height>35);assert.ok(dimensions.scroll.height>20);assert.ok(dimensions.scrollWidth<=dimensions.width+1);}
await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-chat.png')});}
await page.setViewportSize({width:393,height:420});await page.waitForTimeout(450);await page.locator('#input').focus();await page.waitForTimeout(450);await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-keyboard.png')});}
await page.setViewportSize({width:320,height:568});await page.waitForTimeout(300);await page.locator('.bubble.bot.task').last().getByRole('button',{name:'עריכה'}).click();
const modal=await page.locator('#editor').boundingBox();assert.ok(modal.x>=0&&modal.x+modal.width<=320);assert.ok(modal.y>=0&&modal.y+modal.height<=568);assert.ok(await page.locator('#editor').evaluate(el=>el.scrollWidth<=el.clientWidth+2));assert.ok(await page.locator('#delete').isVisible());const del=await page.locator('#delete').boundingBox();assert.ok(del.y+del.height<=modal.y+modal.height+1,JSON.stringify({modal,del}));if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-editor.png')});}
await page.locator('#closeEditor').click();await page.setViewportSize({width:393,height:785});await page.waitForTimeout(250);
await page.locator('nav button[data-screen=overview]').click();assert.equal(await page.locator('.all-card b').textContent(),'2');if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-overview.png')});}
await page.locator('nav button[data-screen=timeline]').click();assert.equal(await page.locator('.task-row').count(),2);if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-timeline.png')});}
await page.locator('#settings').click();await page.locator('button[data-theme=dark]').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.locator('#closeSetup').click();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-dark.png')});}
assert.deepEqual(errors,[]);await browser.close();console.log('UI smoke passed: chat intent, follow-up, task creation, safe layout, reduced keyboard height, 320px editor, category overview, timeline, dark mode.');
})().catch(e=>{console.error(e);process.exit(1)});
