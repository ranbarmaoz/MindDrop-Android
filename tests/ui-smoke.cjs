const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const errors=[];page.on('pageerror',err=>errors.push(err.message));
await page.addInitScript(()=>{let tasks=[],seq=0;window.feedbackEvents=[];window.MindDropNative={tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),save:t=>{const v=JSON.parse(t);v.id=v.id||'test-'+(++seq);v.createdAt=Date.now();v.alarmState=v.remind?'scheduled':'none';tasks=[...tasks.filter(x=>x.id!==v.id),v];return JSON.stringify(v)},removeAsync:id=>{tasks=tasks.filter(x=>x.id!==id);setTimeout(()=>window.deleteResult(id,{ok:true}),30)},setTheme:()=>{},requestSetup:()=>{},dictate:()=>{},playFeedback:kind=>window.feedbackEvents.push(kind)}});
await page.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await page.waitForSelector('#welcome:not(.hidden)');await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>f.family==='Rubik'&&f.status==='loaded')),'Rubik font did not load');await page.waitForTimeout(200);
const shot=process.env.UI_SCREENSHOTS;if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-welcome.png')});}
async function send(t){await page.locator('#input').fill(t);await page.locator('#send').click()}
await send('מה המצב?');assert.equal(await page.locator('.bubble.bot.task').count(),0);assert.match(await page.locator('.bubble.bot').last().textContent(),/היי/);
await send('תזכיר לי מחר להכין שיעור');assert.match(await page.locator('.bubble.bot').last().textContent(),/באיזו שעה/);
await page.getByRole('button',{name:'לא משנה, 12:00'}).click();assert.equal(await page.locator('.bubble.bot.task').count(),0);await send('להכין תרגיל על מערכים');await page.getByRole('button',{name:'אישור ושמירה',exact:true}).click();assert.equal(await page.locator('.bubble.bot.task').count(),1);
await send('תזכיר לי עוד שתי דקות לקנות חלב');assert.equal(await page.locator('.bubble.bot.task').count(),1);await send('שתי שקיות חלב');await page.getByRole('button',{name:'אישור ושמירה',exact:true}).click();assert.equal(await page.locator('.bubble.bot.task').count(),2);
async function visibleLayout(){const dimensions=await page.evaluate(()=>{const b=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height}};return {composer:b('#composer'),nav:b('nav'),header:b('header'),scroll:b('#scroll'),width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}});assert.ok(dimensions.composer.top>=dimensions.header.bottom-1,JSON.stringify(dimensions));assert.ok(dimensions.composer.bottom<=dimensions.nav.top+1,JSON.stringify(dimensions));assert.ok(dimensions.header.top>=-1,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom>=dimensions.height-5,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom<=dimensions.height+1,JSON.stringify(dimensions));assert.ok(dimensions.composer.height>35);assert.ok(dimensions.scroll.height>20);assert.ok(dimensions.scrollWidth<=dimensions.width+1);}
await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-chat.png')});}
await page.setViewportSize({width:393,height:420});await page.waitForTimeout(450);await page.locator('#input').focus();await page.waitForTimeout(450);await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-keyboard.png')});}
await page.setViewportSize({width:320,height:568});await page.waitForTimeout(300);await page.locator('.bubble.bot.task').last().getByRole('button',{name:'עריכה'}).click();
assert.equal(await page.locator('#editDetails').inputValue(),'שתי שקיות חלב');const modal=await page.locator('#editor').boundingBox();assert.ok(modal.x>=0&&modal.x+modal.width<=320);assert.ok(modal.y>=0&&modal.y+modal.height<=568);assert.ok(await page.locator('#editor').evaluate(el=>el.scrollWidth<=el.clientWidth+2));assert.ok(await page.locator('#delete').isVisible());const del=await page.locator('#delete').boundingBox();assert.ok(del.y+del.height<=modal.y+modal.height+1,JSON.stringify({modal,del}));if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-editor.png')});}
// Cancel must retain the reminder and confirm must actually remove it without marking it done.
await page.locator('#delete').click();await page.waitForSelector('#deleteConfirm[open]');assert.equal(await page.locator('#deleteTaskName').textContent(),'לקנות חלב');if(shot)await page.screenshot({path:path.join(shot,'minddrop-delete-confirm.png')});
await page.locator('#cancelDelete').click();assert.ok(await page.locator('#editor').isVisible());assert.equal(await page.locator('.bubble.bot.task').count(),2);
await page.locator('#delete').click();await page.locator('#confirmDelete').click();await page.waitForSelector('#editor',{state:'hidden'});assert.equal(await page.locator('#editor').isVisible(),false);assert.equal(await page.locator('.bubble.bot.task').count(),1);assert.match(await page.locator('#toast').textContent(),/נמחקה/);assert.equal(await page.locator('#actionFeedback').getAttribute('data-kind'),'deleted');assert.deepEqual(await page.evaluate(()=>window.feedbackEvents),['deleted']);
await send('תזכיר לי עוד שתי דקות לקנות חלב');assert.equal(await page.locator('.bubble.bot.task').count(),1);await send('שתי שקיות חלב');await page.getByRole('button',{name:'אישור ושמירה',exact:true}).click();assert.equal(await page.locator('.bubble.bot.task').count(),2);
await page.setViewportSize({width:393,height:785});await page.waitForTimeout(250);
await page.locator('nav button[data-screen=overview]').click();assert.equal(await page.locator('.all-card b').textContent(),'2');if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-overview.png')});}
await page.locator('nav button[data-screen=timeline]').click();assert.equal(await page.locator('.task-row').count(),2);if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-timeline.png')});}
await page.locator('#settings').click();await page.locator('button[data-theme=dark]').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.locator('#closeSetup').click();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-dark.png')});}
await page.locator('nav button[data-screen=chat]').click();
await send('צור לי 10 תזכורות נפרדות למחר:\n'+Array.from({length:10},(_,i)=>(i+1)+'. '+(i===4?'13:30':i===3?'13:30':'15:00')+' - משימה '+(i+1)).join('\n'));
assert.equal(await page.locator('.draft-row').count(),10);assert.equal(await page.locator('.bubble.bot.task').count(),2);
await page.getByRole('button',{name:'השתמש בכותרות כפירוט'}).click();
assert.equal(await page.locator('.draft-row').count(),10);assert.equal(await page.locator('.bubble.bot.task').count(),2);
if(shot)await page.screenshot({path:path.join(shot,'minddrop-review.png')});
await page.getByRole('button',{name:'אישור ושמירת 10 משימות'}).click();
assert.equal(await page.locator('.draft-row').count(),0);assert.equal(await page.locator('.bubble.bot.task').count(),12);
assert.match(await page.locator('.bubble.bot').last().textContent(),/נשמרו 10 מתוך 10 משימות. 10 צלצולים תוזמנו/);
await page.locator('.bubble.bot.task').last().locator('summary').click();assert.match(await page.locator('.bubble.bot.task').last().locator('.task-details p').textContent(),/משימה 10/);
await page.evaluate(()=>window.startFollowup('משימת בדיקה'));assert.match(await page.locator('.bubble.bot').last().textContent(),/משימת בדיקה/);
await page.locator('nav button[data-screen=timeline]').click();
const firstTask=page.locator('.task-row').first();await firstTask.locator('.quick-complete').click();
assert.equal(await page.locator('.task-row').count(),11);
assert.equal(await page.locator('#feedbackTitle').textContent(),'המשימה בוצעה!');
assert.equal(await page.locator('#actionFeedback').getAttribute('data-kind'),'done');
assert.deepEqual(await page.evaluate(()=>window.feedbackEvents),['deleted','done']);
if(shot)await page.screenshot({path:path.join(shot,'minddrop-done-feedback.png')});
await page.locator('#toggleCompleted').click();assert.equal(await page.locator('.task-row').count(),1);
assert.deepEqual(errors,[]);
const aiPage=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const aiErrors=[];aiPage.on('pageerror',err=>aiErrors.push(err.message));
await aiPage.addInitScript(()=>{
 let mode='missing',tasks=[];window.aiInputs=[];
 window.MindDropNative={
 tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),
 save:t=>{const v=JSON.parse(t);v.id='ai-'+(tasks.length+1);v.createdAt=Date.now();v.alarmState=v.remind?'scheduled':'none';tasks.push(v);return JSON.stringify(v)},
 setTheme:()=>{},aiState:()=>JSON.stringify({status:mode,percent:mode==='downloading'?30:100}),
 aiDownload:()=>{mode='downloading';return JSON.stringify({status:mode,percent:30})},
 aiCancelDownload:()=>{mode='missing';return JSON.stringify({status:mode})},
 aiAsk:(id,encoded)=>{const prompt=JSON.parse(encoded);window.aiInputs.push(prompt);setTimeout(()=>{
 const p=prompt.latestUserMessage.includes('מה המצב')?{type:'reply',message:'מעולה! איך הולך?'}:{type:'reminders',items:[{title:'לקרוא ספר',details:'פרק על מערכים',when:'מחר ב-12:00',remind:true}]};
 window.localAiResult(id,JSON.stringify({text:JSON.stringify(p)}));
 },650)}
 };
 window.mockReady=()=>{mode='ready'};
});
await aiPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await aiPage.waitForSelector('#aiBanner:not(.hidden)');await aiPage.locator('#aiAction').click();await aiPage.waitForSelector('#aiSetup[open]');
await aiPage.locator('#aiDownloadStart').click();assert.equal(await aiPage.locator('#aiProgress').evaluate(el=>el.value),30);
await aiPage.evaluate(()=>window.mockReady());await aiPage.waitForFunction(()=>document.querySelector('#chatStatus').textContent.includes('AI מקומי'));
await aiPage.locator('#input').fill('מה המצב?');await aiPage.locator('#send').click();
await aiPage.waitForSelector('.typing');await aiPage.waitForFunction(()=>document.querySelector('#messages').textContent.includes('מעולה! איך הולך?'));
assert.equal(await aiPage.locator('.bubble.bot.task').count(),0);
await aiPage.locator('#input').fill('אני צריך לזכור מחר ב-12:00 לקרוא ספר, פרק על מערכים');await aiPage.locator('#send').click();
await aiPage.getByRole('button',{name:'אישור ושמירה',exact:true}).waitFor();
assert.equal(await aiPage.locator('.bubble.bot.task').count(),0);
assert.equal(await aiPage.locator('.draft-row').count(),1);
if(shot)await aiPage.screenshot({path:path.join(shot,'minddrop-local-ai.png')});
await aiPage.getByRole('button',{name:'אישור ושמירה',exact:true}).click();
assert.equal(await aiPage.locator('.bubble.bot.task').count(),1);
assert.equal(await aiPage.evaluate(()=>window.aiInputs.length),2);assert.deepEqual(aiErrors,[]);
const accountPage=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const accountErrors=[];accountPage.on('pageerror',err=>accountErrors.push(err.message));
await accountPage.addInitScript(()=>{
 const uid='49930cda-4e23-4a01-9644-c6c7a1810001';let state={scope:'guest',signedIn:false,guestCount:1,version:'2.1-beta.1'};
 const guest=[{id:'guest-task',title:'משימה מקומית',category:'personal',priority:'important',dueAt:null,remind:false,status:'open',alarmState:'none'}];let owned=[];
 window.MindDropNative={accountState:()=>JSON.stringify(state),tasks:()=>JSON.stringify(state.scope==='guest'?guest:owned),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),setTheme:()=>{},accountLogin:()=>{state={...state,scope:uid,signedIn:true,email:'test@example.com',notice:'התחברת בהצלחה'};setTimeout(()=>window.cloudChanged(),20)},importGuest:()=>{owned=[...guest];guest.splice(0);state={...state,guestCount:0};setTimeout(()=>window.cloudChanged(),20)},syncTasks:()=>{},checkUpdates:()=>{state={...state,update:{version_code:5,version_name:'2.2-test',notes:'בדיקה'},notice:'נמצא עדכון'};setTimeout(()=>window.cloudChanged(),20)},downloadUpdate:()=>{state={...state,notice:'קובץ העדכון אומת'};setTimeout(()=>window.cloudChanged(),20)},accountLogout:()=>{state={scope:'guest',signedIn:false,guestCount:0,version:'2.1-beta.1'};setTimeout(()=>window.cloudChanged(),20)}};
});
await accountPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await accountPage.waitForSelector('#accountDialog[open]');if(shot)await accountPage.screenshot({path:path.join(shot,'minddrop-account.png')});
await accountPage.locator('#accountEmail').fill('test@example.com');await accountPage.locator('#accountPassword').fill('not-a-real-password');await accountPage.locator('#loginButton').click();
await accountPage.waitForSelector('#importDialog[open]');await accountPage.locator('#confirmImport').click();await accountPage.waitForFunction(()=>JSON.parse(window.MindDropNative.accountState()).guestCount===0);
await accountPage.locator('nav button[data-screen=timeline]').click();assert.equal(await accountPage.locator('.task-row').count(),1);
await accountPage.locator('#settings').click();await accountPage.locator('#checkUpdates').click();await accountPage.waitForSelector('#downloadUpdate:not(.hidden)');assert.match(await accountPage.locator('#updateInfo').textContent(),/2.2-test/);if(shot)await accountPage.screenshot({path:path.join(shot,'minddrop-update.png')});
await accountPage.locator('#downloadUpdate').click();await accountPage.waitForFunction(()=>document.querySelector('#cloudNotice').textContent.includes('אומת'));
await accountPage.locator('#openAccount').click();await accountPage.locator('#logoutButton').click();await accountPage.locator('#confirmLogout').click();await accountPage.waitForFunction(()=>JSON.parse(window.MindDropNative.accountState()).scope==='guest');
await accountPage.locator('nav button[data-screen=timeline]').click();assert.equal(await accountPage.locator('.task-row').count(),0);assert.deepEqual(accountErrors,[]);
await browser.close();console.log('UI smoke passed: chat intent, follow-up, task creation, safe layout, reduced keyboard height, 320px editor, category overview, timeline, dark mode.');
})().catch(e=>{console.error(e);process.exit(1)});
