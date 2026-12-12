const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const errors=[];page.on('pageerror',err=>errors.push(err.message));
await page.addInitScript(()=>{let tasks=[],seq=0,card=null,overlay=false,muted=false,selectedTone="classic";window.previewCount=0;window.previewStopped=0;window.sharedCount=0;window.apkSharedCount=0;
window.mockAlarm=(sos=false)=>{card={sos,id:"test-alarm",title:"בדיקה צפה",details:"פירוט ההתראה",dueAt:Date.now(),alarmState:"ringing",audioState:muted?"silent":"playing"};window.alarmPresentationChanged()};
window.feedbackEvents=[];window.MindDropNative={alarmTone:()=>selectedTone,setAlarmTone:id=>{selectedTone=id;return true},previewAlarmTone:()=>{window.previewCount++;window.alarmTonePreviewResult(!muted&&!card)},stopAlarmTonePreview:()=>{window.previewStopped++},shareMindDrop:()=>{window.sharedCount++},shareInstallerApk:()=>{window.apkSharedCount++},globalMute:()=>muted,setGlobalMute:value=>{muted=value;if(value&&card&&!card.visualState)card={...card,audioState:"silent"};window.globalMuteChanged(true)},tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true,alarmVolume:5,xiaomi:true,overlay,muted}),requestOverlayPermission:()=>{overlay=true;window.refreshFromNative()},alarmPresentation:()=>JSON.stringify({card,ringing:card&&!card.visualState?1:0,retained:card?.visualState?1:0,attached:false,queueTitles:card?[card.title,"תזכורת נוספת"]:[]}),openAlarmReschedule:(id,due,scope)=>{window.customDelayTarget={id,due,scope}},alarmCardAction:(id,action,mins)=>{if(!card||card.id!==id)return;if(action==="dismiss_visual"||action==="cancel")card=null;else if(action==="mute_all")card={...card,audioState:"silent"};else if(action==="done"||action==="snooze")card={...card,visualState:action==="done"?"done":"snoozed",nextAt:Date.now()+mins*60000};window.alarmPresentationChanged()},alarmDiagnostics:()=>JSON.stringify([{event:"received",at:Date.now(),due:Date.now()-30000}]),openDeviceSettings:()=>{window.alarmSettingsOpened=true},save:t=>{const v=JSON.parse(t);v.id=v.id||'test-'+(++seq);v.createdAt=Date.now();v.alarmState=v.remind?'scheduled':'none';tasks=[...tasks.filter(x=>x.id!==v.id),v];return JSON.stringify(v)},removeAsync:id=>{tasks=tasks.filter(x=>x.id!==id);setTimeout(()=>window.deleteResult(id,{ok:true}),30)},setTheme:()=>{},requestSetup:()=>{},dictate:()=>{},playFeedback:kind=>window.feedbackEvents.push(kind)}});
await page.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await page.waitForSelector('#welcome:not(.hidden)');
assert.match(await page.locator('.welcome-title').textContent(),/יש לך משהו בראש/);
await page.locator('#welcomeHelp').click();assert.ok(await page.locator('#chatHelpDialog').isVisible());assert.match(await page.locator('.help-important').textContent(),/אינה מערכת חירום/);
await page.locator('#closeChatHelp').click();
await page.locator('#tryExample').click();assert.match(await page.locator('#input').inputValue(),/להתקשר לאבי/);assert.equal(await page.locator('.bubble').count(),0);await page.locator('#input').fill('');
await page.locator('#settings').click();await page.locator('#alarmTone').selectOption('bells');assert.equal(await page.evaluate(()=>window.MindDropNative.alarmTone()),'bells');
await page.locator('#previewTone').click();assert.match(await page.locator('#previewTone').textContent(),/עצור/);await page.locator('#previewTone').click();
assert.equal(await page.evaluate(()=>window.previewCount),1);await page.locator('#shareMindDrop').click();assert.equal(await page.evaluate(()=>window.sharedCount),1);await page.locator("#shareInstallerApk").click();assert.equal(await page.evaluate(()=>window.apkSharedCount),1);
await page.locator('#closeSetup').click();await page.locator('#settings').click();assert.equal(await page.locator('#alarmTone').inputValue(),'bells');await page.locator('#closeSetup').click();
await page.locator('.brand-mark img').evaluate(img=>img.decode());assert.ok(await page.locator('.brand-mark img').isVisible());await page.locator('#settings').click();await page.locator('[data-palette="green"]').click();assert.equal(await page.locator('html').getAttribute('data-palette'),'green');await page.locator('[data-palette="purple"]').click();assert.equal(await page.locator('html').getAttribute('data-palette'),'purple');await page.locator('#alarmDiagnosticPanel summary').click();assert.match(await page.locator('#alarmDiagnosticEvents').textContent(),/Android הפעיל את הצלצול.*איחור: 30 שניות/);assert.ok(await page.locator('#xiaomiHelp').isVisible());await page.locator('#deviceAlarmSettings').click();assert.equal(await page.evaluate(()=>window.alarmSettingsOpened),true);assert.ok(await page.locator('#enableOverlay').isVisible());await page.locator('#enableOverlay').click();assert.match(await page.locator('#setupStatus').textContent(),/חלון צף מעל אפליקציותתקין/);await page.locator('#closeSetup').click();await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>f.family==='Rubik'&&f.status==='loaded')),'Rubik font did not load');await page.waitForTimeout(200);
const shot=process.env.UI_SCREENSHOTS;if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-welcome.png')});}
// Simulate arrival while chat is already open, including the system-overlay-blocked case.
await page.evaluate(()=>window.mockAlarm(true));assert.ok(await page.locator('#alarmNow').isVisible());assert.equal(await page.locator('#alarmNow .sos-badge').count(),1);assert.match(await page.locator('#alarmNow').textContent(),/בדיקה צפה/);assert.match(await page.locator('#alarmNow').textContent(),/תזכורת נוספת/);
await page.locator('#alarmNow').getByRole('button',{name:'השתק רק עכשיו'}).click();assert.match(await page.locator('#alarmNow').textContent(),/הצליל כבוי/);assert.ok(await page.locator('#alarmNow').isVisible());
if(shot)await page.screenshot({path:path.join(shot,'minddrop-alarm-in-app.png')});
await page.locator('#alarmNow').getByRole('button',{name:'הצג פירוט'}).click();assert.match(await page.locator('#alarmNow').textContent(),/פירוט ההתראה/);
await page.locator('#alarmNow').getByRole('button',{name:'דחייה',exact:true}).click();await page.locator('#alarmNow').getByRole('button',{name:'זמן מותאם',exact:true}).click();assert.equal(await page.evaluate(()=>window.customDelayTarget.id),'test-alarm');assert.ok(await page.locator('#alarmNow').getByRole('button',{name:'שעה',exact:true}).isVisible());await page.locator('#alarmNow').getByRole('button',{name:'10 דק׳',exact:true}).click();assert.equal(await page.locator('#alarmNow').getAttribute('data-state'),'snoozed');assert.ok(await page.locator('#alarmNow').isVisible());
await page.locator('#alarmNow').getByRole('button',{name:'הסר מהמסך'}).click();assert.ok(!await page.locator('#alarmNow').isVisible());
await page.evaluate(()=>window.mockAlarm());await page.locator('#alarmNow').getByRole('button',{name:'✓ בוצע',exact:true}).click();assert.equal(await page.locator('#alarmNow').getAttribute('data-state'),'done');
await page.locator('#alarmNow').getByRole('button',{name:'הסר מהמסך'}).click();assert.ok(!await page.locator('#alarmNow').isVisible());
// Quiet switch suppresses only audio: keep active card, deliver future muted reminders and never replay sound.
await page.evaluate(()=>window.mockAlarm());assert.ok(await page.locator('#alarmNow').isVisible());
await page.locator('#alarmNow').getByRole('button',{name:'מצב שקט מתמשך',exact:true}).click();assert.ok(await page.locator('#alarmNow').isVisible());assert.match(await page.locator('#alarmNow').textContent(),/הצליל כבוי/);
assert.equal(await page.locator('#quietToggle').getAttribute('aria-checked'),'true');assert.equal(await page.locator('#quietLabel').textContent(),'שקט');assert.match(await page.locator("#quietSettingsInfo").textContent(),/שעה, שעתיים ושלוש שעות/);
await page.evaluate(()=>window.mockAlarm(true));assert.ok(await page.locator('#alarmNow').isVisible());assert.match(await page.locator('#alarmNow').textContent(),/הצליל כבוי/);
await page.locator('#settings').click();assert.ok(await page.locator('#tryAlarm').isEnabled());assert.ok(await page.locator('#previewTone').isDisabled());await page.locator('#closeSetup').click();
if(shot)await page.screenshot({path:path.join(shot,'minddrop-global-quiet.png')});
await page.locator('#quietToggle').click();await page.locator('[data-alarm-mode="normal"]').click();assert.equal(await page.locator('#quietToggle').getAttribute('aria-checked'),'false');assert.ok(await page.locator('#alarmNow').isVisible());assert.match(await page.locator('#alarmNow').textContent(),/הצליל כבוי/);await page.locator('#alarmNow').getByRole('button',{name:'✓ בוצע',exact:true}).click();await page.locator('#alarmNow').getByRole('button',{name:'הסר מהמסך'}).click();
await page.evaluate(()=>window.mockAlarm());assert.ok(await page.locator('#alarmNow').isVisible());
await page.locator('#alarmNow').getByRole('button',{name:'✓ בוצע',exact:true}).click();await page.locator('#alarmNow').getByRole('button',{name:'הסר מהמסך'}).click();
async function idle(p=page){await p.waitForFunction(()=>!document.querySelector('#send').disabled)}
async function send(t){await page.locator('#input').fill(t);await page.locator('#send').click();await idle()}
async function replyButton(name){await page.getByRole('button',{name,exact:true}).click();await idle()}
await send('יש לי כמה משימות');assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'collect');await send('בטל');
await send('היי אתה זוכר איך קוראים לי?');assert.match(await page.locator('.bubble.bot').last().textContent(),/עוד לא סיפרת/);await send('קוראים לי רן');assert.match(await page.locator('.bubble.bot').last().textContent(),/נעים להכיר, רן/);await send('מה השם שלי?');assert.match(await page.locator('.bubble.bot').last().textContent(),/קוראים לך רן/);
await send('מה המצב?');assert.equal(await page.locator('.bubble.bot.task').count(),0);assert.match(await page.locator('.bubble.bot').last().textContent(),/היי/);
await send('תזכיר לי מחר להכין שיעור');assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'captureChoice');
await replyButton('מיון והתאמה');assert.equal(await page.locator('.bubble.bot.task').count(),0);assert.match(await page.locator('.bubble.bot').last().textContent(),/קטגוריה.*עדיפות/);if(shot)await page.screenshot({path:path.join(shot,'minddrop-classify.png')});await replyButton('עבודה');await replyButton('חשוב אבל לא דחוף');await replyButton('אישור ושמירה');assert.equal(await page.locator('.bubble.bot.task').count(),1);
await send('תזכיר לי עוד שתי דקות לקנות חלב | פירוט: שתי שקיות חלב');assert.equal(await page.locator('.bubble.bot.task').count(),1);await replyButton('מיון והתאמה');await replyButton('תאלתר');await replyButton('אישור ושמירה');assert.equal(await page.locator('.bubble.bot.task').count(),2);
async function visibleLayout(){const dimensions=await page.evaluate(()=>{const b=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height}};return {composer:b('#composer'),nav:b('nav'),header:b('header'),scroll:b('#scroll'),width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}});assert.ok(dimensions.composer.top>=dimensions.header.bottom-1,JSON.stringify(dimensions));assert.ok(dimensions.composer.bottom<=dimensions.nav.top+1,JSON.stringify(dimensions));assert.ok(dimensions.header.top>=-1,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom>=dimensions.height-5,JSON.stringify(dimensions));assert.ok(dimensions.nav.bottom<=dimensions.height+1,JSON.stringify(dimensions));assert.ok(dimensions.composer.height>35);assert.ok(dimensions.scroll.height>20);assert.ok(dimensions.scrollWidth<=dimensions.width+1);}
await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-chat.png')});}
await page.setViewportSize({width:393,height:420});await page.waitForTimeout(450);await page.locator('#input').focus();await page.waitForTimeout(450);await visibleLayout();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-keyboard.png')});}
await page.setViewportSize({width:320,height:568});await page.waitForTimeout(300);await page.locator('.bubble.bot.task').last().getByRole('button',{name:'עריכה'}).click();
assert.equal(await page.locator('#editDetails').inputValue(),'שתי שקיות חלב');const modal=await page.locator('#editor').boundingBox();assert.ok(modal.x>=0&&modal.x+modal.width<=320);assert.ok(modal.y>=0&&modal.y+modal.height<=568);assert.ok(await page.locator('#editor').evaluate(el=>el.scrollWidth<=el.clientWidth+2));assert.ok(await page.locator('#delete').isVisible());const del=await page.locator('#delete').boundingBox();assert.ok(del.y+del.height<=modal.y+modal.height+1,JSON.stringify({modal,del}));if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-editor.png')});}
// Cancel must retain the reminder and confirm must actually remove it without marking it done.
await page.locator('#delete').click();await page.waitForSelector('#deleteConfirm[open]');assert.equal(await page.locator('#deleteTaskName').textContent(),'לקנות חלב');if(shot)await page.screenshot({path:path.join(shot,'minddrop-delete-confirm.png')});
await page.locator('#cancelDelete').click();assert.ok(await page.locator('#editor').isVisible());assert.equal(await page.locator('.bubble.bot.task').count(),2);
await page.locator('#delete').click();await page.locator('#confirmDelete').click();await page.waitForSelector('#editor',{state:'hidden'});assert.equal(await page.locator('#editor').isVisible(),false);assert.equal(await page.locator('.bubble.bot.task').count(),1);assert.match(await page.locator('#toast').textContent(),/נמחקה/);assert.equal(await page.locator('#actionFeedback').getAttribute('data-kind'),'deleted');assert.deepEqual(await page.evaluate(()=>window.feedbackEvents),['deleted']);
await send('תזכיר לי עוד שתי דקות לקנות חלב | פירוט: שתי שקיות חלב');assert.equal(await page.locator('.bubble.bot.task').count(),1);await replyButton('מיון והתאמה');await replyButton('תאלתר');await replyButton('אישור ושמירה');assert.equal(await page.locator('.bubble.bot.task').count(),2);
await page.setViewportSize({width:393,height:785});await page.waitForTimeout(250);
await page.locator('nav button[data-screen=overview]').click();assert.equal(await page.locator('.all-card b').textContent(),'2');if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-overview.png')});}
await page.locator('nav button[data-screen=timeline]').click();assert.equal(await page.locator('.task-row').count(),2);if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-timeline.png')});}
await page.locator('#settings').click();await page.locator('button[data-theme=dark]').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.locator('#closeSetup').click();if(shot){await page.waitForTimeout(200);await page.screenshot({path:path.join(shot,'minddrop-dark.png')});}
await page.locator('nav button[data-screen=chat]').click();
await send('צור לי 10 תזכורות נפרדות למחר:\n'+Array.from({length:10},(_,i)=>(i+1)+'. '+(i===4?'13:30':i===3?'13:30':'15:00')+' - משימה '+(i+1)).join('\n'));
assert.equal(await page.locator('.draft-row').count(),10);assert.equal(await page.locator('.bubble.bot.task').count(),2);
assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'captureChoice');await replyButton('מיון והתאמה');
assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'review');
assert.equal(await page.locator('.draft-row').count(),10);assert.equal(await page.locator('.bubble.bot.task').count(),2);
if(shot)await page.screenshot({path:path.join(shot,'minddrop-review.png')});
await replyButton('אישור ושמירת 10 משימות');
assert.equal(await page.locator('.draft-row').count(),0);assert.equal(await page.locator('.bubble.bot.task').count(),12);
assert.match(await page.locator('.bubble.bot').last().textContent(),/נשמרו 10 מתוך 10 משימות. 10 צלצולים תוזמנו/);
await page.locator('.bubble.bot.task').last().locator('summary').click();assert.match(await page.locator('.bubble.bot.task').last().locator('.task-details p').textContent(),/משימה 10/);
await send('כמה משימות יש לנו בקנה?');assert.match(await page.locator('.bubble.bot').last().textContent(),/12 משימות פתוחות/);if(shot)await page.screenshot({path:path.join(shot,'minddrop-live-count.png')});await page.evaluate(()=>window.startFollowup('משימת בדיקה'));assert.match(await page.locator('.bubble.bot').last().textContent(),/משימת בדיקה/);
await page.locator('nav button[data-screen=timeline]').click();
const firstTask=page.locator('.task-row').first();await firstTask.locator('.quick-complete').click();if(await page.locator('#doneConfirm').isVisible())await page.locator('#confirmDone').click();
assert.equal(await page.locator('.task-row').count(),11);
assert.equal(await page.locator('#feedbackTitle').textContent(),'המשימה בוצעה!');
assert.equal(await page.locator('#actionFeedback').getAttribute('data-kind'),'done');
assert.deepEqual(await page.evaluate(()=>window.feedbackEvents),['deleted','done']);
if(shot)await page.screenshot({path:path.join(shot,'minddrop-done-feedback.png')});
await page.locator('#toggleCompleted').click();assert.equal(await page.locator('.task-row').count(),1);
await page.locator('nav button[data-screen=chat]').click();
await send('כמה משימות פתוחות וכמה משימות סגורות יש לנו כרגע');assert.match(await page.locator('.bubble.bot').last().textContent(),/פתוחות: 11[\s\S]*בוצעו: 1/);
await send('כמה משימות פתוחות שעוד לא בוצעו');assert.match(await page.locator('.bubble.bot').last().textContent(),/11 משימות פתוחות/);
assert.deepEqual(errors,[]);
// Cleanup integration with a native-like bridge: reset with three due/undated tasks and a future task.
const cleanPage=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const cleanErrors=[];cleanPage.on('pageerror',err=>cleanErrors.push(err.message));
await cleanPage.addInitScript(()=>{
 const now=Date.now(),base={details:'פירוט בדיקה',status:'open',category:'personal',priority:'important',remind:true,alarmState:'missed',createdAt:now-86400000};
 let tasks=[{...base,id:'c1',title:'משימה ישנה',dueAt:now-86400000},{...base,id:'c2',title:'משימה באיחור',dueAt:now-3600000},{...base,id:'c3',title:'משימה ללא מועד',dueAt:null,remind:false,alarmState:'none'},{...base,id:'c4',title:'משימה עתידית',dueAt:now+86400000,alarmState:'scheduled'},{...base,id:'c5',title:'משימה שבוצעה',dueAt:now-86400000,status:'done',remind:false,alarmState:'none'}],undo=null;
 const cats={work:{name:'עבודה',emoji:'💼'},home:{name:'בית ומשפחה',emoji:'🏡'},study:{name:'לימודים',emoji:'📚'},personal:{name:'אישי',emoji:'🙋'},other:{name:'אחר',emoji:'🗂️'}};
 window.cleanFeedback=[];
 window.MindDropNative={
 categories:()=>JSON.stringify(cats),
 createCategory:(name,emoji,scope)=>{cats['custom:'+crypto.randomUUID()+':'+name+':'+emoji]={name,emoji};return JSON.stringify(cats)},
 moveTaskCategory:(id,cat,scope)=>{const t=tasks.find(t=>t.id===id);t.category=cat;return JSON.stringify(t)},
 deleteCategory:(id,scope,count)=>{const moved=tasks.filter(t=>t.category===id);if(id==='other'||moved.length!==count)return JSON.stringify({error:'invalid'});for(const t of moved)t.category='other';delete cats[id];return JSON.stringify({moved:count})},
 tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),setTheme:()=>{},playFeedback:k=>window.cleanFeedback.push(k),
 save:raw=>{const v=JSON.parse(raw),old=tasks.find(t=>t.id===v.id);if(v.undoable)undo=old;v.alarmState=v.remind?'scheduled':'none';tasks=[...tasks.filter(t=>t.id!==v.id),v];return JSON.stringify(v)},
 removeAsync:id=>{undo=tasks.find(t=>t.id===id);tasks=tasks.filter(t=>t.id!==id);setTimeout(()=>window.deleteResult(id,{ok:true}),30)},
 undoLastChange:id=>{if(!undo||undo.id!==id)return JSON.stringify({error:'אין פעולה לביטול'});const old=undo;undo=null;tasks=[...tasks.filter(x=>x.id!==id),old];return JSON.stringify(old)}
 };
});
await cleanPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await cleanPage.locator('nav button[data-screen=overview]').click();
assert.match(await cleanPage.locator('.cleanup-entry').textContent(),/3 משימות/);
if(shot)await cleanPage.screenshot({path:path.join(shot,'minddrop-cleanup-entry.png')});
await cleanPage.getByRole('button',{name:'התחל ניקוי ראש'}).click();
assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ישנה');
assert.equal(await cleanPage.locator('nav button[data-screen=overview]').getAttribute('aria-current'),'page');
if(shot)await cleanPage.screenshot({path:path.join(shot,'minddrop-cleanup-card.png')});
await cleanPage.locator('.cleanup-actions .done').click();assert.equal(await cleanPage.locator('#doneTaskName').textContent(),'משימה ישנה');
assert.ok(await cleanPage.locator('#doneConfirm').isVisible());
assert.equal(await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).find(t=>t.id==='c1').status),'open');assert.deepEqual(await cleanPage.evaluate(()=>window.cleanFeedback),[]);
await cleanPage.locator('#cancelDone').click();assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ישנה');
await cleanPage.locator('.cleanup-actions .done').click();if(shot)await cleanPage.screenshot({path:path.join(shot,'minddrop-cleanup-confirm.png')});await cleanPage.locator('#confirmDone').click();assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה באיחור');
assert.match(await cleanPage.locator('.cleanup-meter-label').textContent(),/1 מתוך 3/);
await cleanPage.locator('.cleanup-undo button').click();assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ישנה');
assert.equal(await cleanPage.locator('.cleanup-meter progress').evaluate(el=>el.value),0);
await cleanPage.locator('.cleanup-actions .delete').click();await cleanPage.locator('#cancelDelete').click();
assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ישנה');
await cleanPage.locator('.cleanup-actions .delete').click();await cleanPage.locator('#confirmDelete').click();
await cleanPage.waitForFunction(()=>document.querySelector('.cleanup-card h2')?.textContent==='משימה באיחור');
assert.equal(await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).some(t=>t.id==='c1')),false);
await cleanPage.locator('.cleanup-undo button').click();assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ישנה');
assert.equal(await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).some(t=>t.id==='c1')),true);
await cleanPage.locator('.cleanup-actions .done').click();await cleanPage.locator('#confirmDone').click();
await cleanPage.locator('.cleanup-actions .date').click();await cleanPage.locator('[data-cleanup-minutes="60"]').click();
await cleanPage.locator('#cleanupRemind').check();await cleanPage.locator('#cleanupDateForm button[type=submit]').click();
assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ללא מועד');assert.match(await cleanPage.locator('.cleanup-meter-label').textContent(),/2 מתוך 3/);
await cleanPage.locator('#cleanupBack').click();await cleanPage.getByRole('button',{name:'המשך ניקוי ראש'}).click();assert.equal(await cleanPage.locator('.cleanup-card h2').textContent(),'משימה ללא מועד');
await cleanPage.setViewportSize({width:320,height:568});assert.ok(await cleanPage.locator('.cleanup-card').evaluate(el=>el.scrollWidth<=el.clientWidth+1));await cleanPage.locator('.cleanup-actions .skip').click();
assert.match(await cleanPage.locator('.cleanup-celebrate').textContent(),/טיפלת ב-2 משימות/);
assert.match(await cleanPage.locator('.cleanup-celebrate').textContent(),/1 דולגו/);
const cleaned=await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));assert.equal(cleaned.find(t=>t.id==='c1').status,'done');assert.ok(cleaned.find(t=>t.id==='c2').dueAt>Date.now());assert.equal(cleaned.find(t=>t.id==='c2').alarmState,'scheduled');assert.equal(cleaned.find(t=>t.id==='c3').dueAt,null);
assert.deepEqual(await cleanPage.evaluate(()=>window.cleanFeedback),['done','restored','deleted','restored','done','rescheduled']);
if(shot){await cleanPage.setViewportSize({width:393,height:785});await cleanPage.screenshot({path:path.join(shot,'minddrop-cleanup-finish.png')});}
// Category management: create, assign, filter, cancel delete, confirm and preserve both open and completed tasks.
await cleanPage.setViewportSize({width:320,height:568});await cleanPage.locator('nav button[data-screen=overview]').click();
await cleanPage.locator('.category-manage').click();await cleanPage.locator('#categoryName').fill('גינה');
await cleanPage.getByRole('button',{name:'בחר 🌻',exact:true}).click();await cleanPage.locator('#createCategoryForm button[type=submit]').click();
assert.match(await cleanPage.locator('#categoryList').textContent(),/גינה/);
await cleanPage.locator('#categoryName').fill('גינה');await cleanPage.locator('#createCategoryForm button[type=submit]').click();assert.match(await cleanPage.locator('#categoryError').textContent(),/כבר קיימת/);
assert.ok(await cleanPage.locator('#categoriesDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
if(shot){await cleanPage.setViewportSize({width:393,height:785});await cleanPage.screenshot({path:path.join(shot,'minddrop-categories.png')})}
await cleanPage.locator('#closeCategories').click();const garden=await cleanPage.locator('.category-card').filter({hasText:'גינה'}).getAttribute('data-category');assert.ok(garden.startsWith('custom:'));
const initial=await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));
await cleanPage.locator('nav button[data-screen=timeline]').click();
await cleanPage.locator('.task-row').filter({hasText:'משימה באיחור'}).locator('.quick-move').click();
await cleanPage.locator('#moveCategorySelect').selectOption(garden);await cleanPage.locator('#confirmMoveCategory').click();
await cleanPage.locator('#toggleCompleted').click();await cleanPage.locator('.task-row').filter({hasText:'משימה ישנה'}).locator('.quick-move').click();await cleanPage.locator('#moveCategorySelect').selectOption(garden);await cleanPage.locator('#confirmMoveCategory').click();
const moved=await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));assert.equal(moved.filter(t=>t.category===garden).length,2);
await cleanPage.locator('nav button[data-screen=overview]').click();await cleanPage.locator('.category-card').filter({hasText:'גינה'}).click();assert.equal(await cleanPage.locator('.task-row').count(),1);
await cleanPage.locator('nav button[data-screen=overview]').click();await cleanPage.locator('.category-manage').click();
await cleanPage.getByRole('button',{name:'מחק קטגוריה גינה'}).click();assert.match(await cleanPage.locator('#categoryDeleteDescription').textContent(),/2 המשימות/);
await cleanPage.locator('#cancelCategoryDelete').click();assert.match(await cleanPage.locator('#categoryList').textContent(),/גינה/);
await cleanPage.getByRole('button',{name:'מחק קטגוריה גינה'}).click();await cleanPage.locator('#confirmCategoryDelete').click();
assert.equal(await cleanPage.locator('.category-list-row').filter({hasText:'גינה'}).count(),0);assert.equal(await cleanPage.getByRole('button',{name:'מחק קטגוריה אחר'}).count(),0);
const after=await cleanPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));
for(const id of ['c1','c2']){const before=initial.find(t=>t.id===id),task=after.find(t=>t.id===id);assert.deepEqual({...task,category:before.category},before);assert.equal(task.category,'other')}
assert.equal(after.length,initial.length);await cleanPage.locator('#closeCategories').click();
assert.deepEqual(cleanErrors,[]);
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
 const p=prompt.latestUserMessage.includes('ניהול זמן')?{type:'reply',message:'מעולה! אפשר לתכנן את הזמן לפי עדיפויות.'}:prompt.latestUserMessage.includes('מטרות')?{type:'query',query:{action:'count',category:'work'}}:{type:'reminders',items:[{title:'לקרוא ספר',details:'פרק על מערכים',when:'מחר ב-12:00',remind:true}]};
 window.localAiResult(id,JSON.stringify({text:JSON.stringify(p)}));
 },prompt.latestUserMessage.includes('איטי')?9000:650)}
 };
 window.mockReady=()=>{mode='ready'};
});
await aiPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await aiPage.waitForSelector('#aiBanner:not(.hidden)');await aiPage.locator('#aiAction').click();await aiPage.waitForSelector('#aiSetup[open]');
await aiPage.locator('#aiDownloadStart').click();assert.equal(await aiPage.locator('#aiProgress').evaluate(el=>el.value),30);
await aiPage.evaluate(()=>window.mockReady());await aiPage.waitForFunction(()=>document.querySelector('#chatStatus').textContent.includes('AI מקומי'));
async function aiSend(t){await aiPage.locator('#input').fill(t);await aiPage.locator('#send').click()}
const startFast=Date.now();await aiSend('מה המצב?');await aiPage.waitForSelector('.typing');assert.equal(await aiPage.locator('#send').isDisabled(),true);await idle(aiPage);assert.ok(Date.now()-startFast>=450);assert.ok(Date.now()-startFast<2500);assert.equal(await aiPage.evaluate(()=>window.aiInputs.length),0);
await aiSend('מה דעתך על ניהול זמן?');await aiPage.waitForSelector('.typing');await idle(aiPage);assert.match(await aiPage.locator('.bubble.bot').last().textContent(),/מעולה/);
assert.equal(await aiPage.locator('.bubble.bot.task').count(),0);
// Even in deep mode a deterministically recognized schedule shows the capture choice first.
await aiPage.locator('#settings').click();await aiPage.locator('[data-ai-pref="deep"]').click();await aiPage.locator('#closeSetup').click();
await aiSend('אני צריך לזכור מחר ב-12:00 לקרוא ספר, פרק על מערכים');await idle(aiPage);
assert.equal(await aiPage.locator('.draft-panel').getAttribute('data-phase'),'captureChoice');await aiPage.getByRole('button',{name:'מיון והתאמה',exact:true}).click();await idle(aiPage);assert.equal(await aiPage.locator('.draft-panel').getAttribute('data-phase'),'classify');
await aiPage.getByRole('button',{name:'לימודים',exact:true}).click();await idle(aiPage);
await aiPage.getByRole('button',{name:'לא קריטי',exact:true}).click();await idle(aiPage);
assert.equal(await aiPage.locator('.bubble.bot.task').count(),0);assert.equal(await aiPage.locator('.draft-row').count(),1);
if(shot)await aiPage.screenshot({path:path.join(shot,'minddrop-local-ai.png')});
await aiPage.getByRole('button',{name:'אישור ושמירה',exact:true}).click();await idle(aiPage);
assert.equal(await aiPage.locator('.bubble.bot.task').count(),1);
await aiSend('כמה משימות יש לנו בקנה?');await idle(aiPage);assert.match(await aiPage.locator('.bubble.bot').last().textContent(),/1 משימות פתוחות/);assert.equal(await aiPage.evaluate(()=>window.aiInputs.length),1);
await aiSend('כמה מטרות לעבודה יש לי?');await idle(aiPage);assert.match(await aiPage.locator('.bubble.bot').last().textContent(),/0 משימות פתוחות/);
await aiPage.locator('#settings').click();await aiPage.locator('[data-ai-pref="fast"]').click();await aiPage.locator('#closeSetup').click();
await aiPage.locator('#aiToggle').click();assert.equal(await aiPage.locator('#aiToggle').getAttribute('aria-checked'),'false');
const noAI=await aiPage.evaluate(()=>window.aiInputs.length),offStart=Date.now();await aiSend('איך מתמודדים עם מודל איטי?');await idle(aiPage);assert.equal(await aiPage.evaluate(()=>window.aiInputs.length),noAI);assert.ok(Date.now()-offStart<1500);
assert.match(await aiPage.locator('#chatStatus').textContent(),/ללא AI/);
await aiSend('כמה משימות יש לנו בקנה?');await idle(aiPage);assert.match(await aiPage.locator('.bubble.bot').last().textContent(),/1 משימות פתוחות/);
if(shot)await aiPage.screenshot({path:path.join(shot,'minddrop-ai-off.png')});
await aiPage.locator('#aiToggle').click();assert.equal(await aiPage.locator('#aiToggle').getAttribute('aria-checked'),'true');
const startSlow=Date.now();await aiSend('איך מתמודדים עם מודל איטי?');await idle(aiPage);assert.ok(Date.now()-startSlow<5000);assert.ok(Date.now()-startSlow>=1900);await aiSend('איך מתמודדים עם מודל איטי?');await aiPage.waitForSelector('.typing');await aiPage.locator('#aiToggle').click();await idle(aiPage);assert.equal(await aiPage.locator('#aiToggle').getAttribute('aria-checked'),'false');await aiPage.reload();await aiPage.waitForFunction(()=>document.querySelector('#aiToggle').getAttribute('aria-checked')==='false');assert.deepEqual(aiErrors,[]);
const accountPage=await browser.newPage({viewport:{width:393,height:785},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const accountErrors=[];accountPage.on('pageerror',err=>accountErrors.push(err.message));
await accountPage.addInitScript(()=>{
 const uid='49930cda-4e23-4a01-9644-c6c7a1810001';let state={scope:'guest',signedIn:false,guestCount:1,version:'2.1-beta.1'};
 const guest=[{id:'guest-task',title:'משימה מקומית',category:'personal',priority:'important',dueAt:null,remind:false,status:'open',alarmState:'none'}];let owned=[];
 window.MindDropNative={accountState:()=>JSON.stringify(state),tasks:()=>JSON.stringify(state.scope==='guest'?guest:owned),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),setTheme:()=>{},accountLogin:()=>{state={...state,scope:uid,signedIn:true,email:'test@example.com',notice:'התחברת בהצלחה'};setTimeout(()=>window.cloudChanged(),20)},importGuest:()=>{owned=[...guest];guest.splice(0);state={...state,guestCount:0};setTimeout(()=>window.cloudChanged(),20)},syncTasks:()=>{},checkUpdates:()=>{state={...state,update:{version_code:5,version_name:'2.2-test',notes:'בדיקה'},notice:'נמצא עדכון'};setTimeout(()=>window.cloudChanged(),20)},downloadUpdate:()=>{state={...state,notice:'קובץ העדכון אומת'};setTimeout(()=>window.cloudChanged(),20)},accountLogout:()=>{state={scope:'guest',signedIn:false,guestCount:0,version:'2.1-beta.1'};setTimeout(()=>window.cloudChanged(),20)}};
});
await accountPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
await accountPage.waitForSelector('#welcome:not(.hidden)');assert.ok(!(await accountPage.locator('#accountDialog').isVisible()));await accountPage.locator('#welcomeAccount').click();await accountPage.waitForSelector('#accountDialog[open]');if(shot)await accountPage.screenshot({path:path.join(shot,'minddrop-account.png')});
await accountPage.locator('#accountEmail').fill('test@example.com');await accountPage.locator('#accountPassword').fill('not-a-real-password');await accountPage.locator('#loginButton').click();
await accountPage.waitForSelector('#importDialog[open]');await accountPage.locator('#confirmImport').click();await accountPage.waitForFunction(()=>JSON.parse(window.MindDropNative.accountState()).guestCount===0);
await accountPage.locator('nav button[data-screen=timeline]').click();assert.equal(await accountPage.locator('.task-row').count(),1);
await accountPage.locator('#settings').click();await accountPage.locator('#checkUpdates').click();await accountPage.waitForSelector('#downloadUpdate:not(.hidden)');assert.match(await accountPage.locator('#updateInfo').textContent(),/2.2-test/);await accountPage.locator('#closeSetup').click();assert.ok(await accountPage.locator('#updateBanner').isVisible());await accountPage.locator('#updateBanner').click();assert.ok(await accountPage.locator('#downloadUpdate').isVisible());if(shot)await accountPage.screenshot({path:path.join(shot,'minddrop-update.png')});
await accountPage.locator('#downloadUpdate').click();await accountPage.waitForFunction(()=>document.querySelector('#cloudNotice').textContent.includes('אומת'));
await accountPage.locator('#openAccount').click();await accountPage.locator('#logoutButton').click();await accountPage.locator('#confirmLogout').click();await accountPage.waitForFunction(()=>JSON.parse(window.MindDropNative.accountState()).scope==='guest');
await accountPage.locator('nav button[data-screen=timeline]').click();assert.equal(await accountPage.locator('.task-row').count(),0);assert.deepEqual(accountErrors,[]);
// Grouped capture, help launcher, rotating non-message tips, SOS and no writes before approval.
const bulkPage=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const bulkErrors=[];bulkPage.on("pageerror",e=>bulkErrors.push(e.message));
await bulkPage.goto(pathToFileURL(path.join(__dirname,"../app/src/main/assets/index.html")).href);
await bulkPage.locator("#chatHelp").click();assert.ok(await bulkPage.locator("#chatHelpDialog").isVisible());assert.ok(await bulkPage.locator(".help-example").count()>=18);
await bulkPage.locator("#closeChatHelp").click();const tipBefore=await bulkPage.locator("#tipText").textContent();await bulkPage.locator("#nextTip").click();assert.notEqual(await bulkPage.locator("#tipText").textContent(),tipBefore);assert.equal(await bulkPage.locator(".bubble").count(),0);const tipAfter=await bulkPage.locator("#tipText").textContent();
await bulkPage.locator("#input").fill("מה המצב?");await bulkPage.locator("#send").click();await idle(bulkPage);assert.notEqual(await bulkPage.locator("#tipText").textContent(),tipAfter);
await bulkPage.locator("#input").fill("משימות למחר:\n1. 10:00 - להתקשר לאבי SOS\n2. לקנות חלב\n3. לסדר מטבח");await bulkPage.locator("#send").click();await idle(bulkPage);
assert.equal(await bulkPage.locator(".draft-row").count(),3);assert.equal(await bulkPage.locator(".draft-panel").getAttribute("data-phase"),"captureChoice");assert.equal(await bulkPage.locator(".bubble.task").count(),0);
await bulkPage.getByRole("button",{name:"מיון והתאמה",exact:true}).click();await idle(bulkPage);
assert.equal(await bulkPage.locator(".draft-row .sos-badge").count(),1);
await bulkPage.locator(".draft-row").nth(1).getByRole("button",{name:"עריכה"}).click();assert.ok(await bulkPage.locator("#draftRemind").isChecked());assert.ok(await bulkPage.locator("#draftRemind").isDisabled());await bulkPage.locator("#draftSos").check();await bulkPage.locator("#draftEditForm").getByRole("button",{name:"עדכן טיוטה"}).click();assert.equal(await bulkPage.locator(".draft-row .sos-badge").count(),2);
assert.equal(await bulkPage.locator(".draft-panel").getAttribute("data-phase"),"review");
assert.equal(await bulkPage.locator(".bubble.task").count(),0);if(shot)await bulkPage.screenshot({path:path.join(shot,"minddrop-bulk-sos.png")});
await bulkPage.getByRole("button",{name:"אישור ושמירת 3 משימות",exact:true}).click();await idle(bulkPage);assert.equal(await bulkPage.locator(".bubble.task").count(),3);assert.equal(await bulkPage.locator(".bubble.task .sos-badge").count(),2);
await bulkPage.locator('nav button[data-screen="timeline"]').click();assert.equal(await bulkPage.locator(".task-row .sos-badge").count(),2);assert.deepEqual(bulkErrors,[]);await bulkPage.close();
// Quick save through the real composer and mocked Android bridge: one choice, no additional dialogue.
await page.locator('nav button[data-screen="chat"]').click();
const quickBefore=await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length);
await send('שמירה מהירה למחר:\n10:30 - לקנות ספר\n1530 - לשלוח מייל\nלקנות לחם');
assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'captureChoice');assert.equal(await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length),quickBefore);if(shot)await page.screenshot({path:path.join(shot,'minddrop-capture-choice.png')});await replyButton('⚡ שמירה מהירה');
assert.equal(await page.locator('.draft-panel').count(),0);
assert.match(await page.locator('.bubble.bot').last().textContent(),/שמירה מהירה: נשמרו 3 מתוך 3 משימות. 3 צלצולים תוזמנו/);
const quickRows=await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).slice(-3));
assert.equal(await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length),quickBefore+3);
assert.ok(quickRows.every(t=>t.category==='other'&&t.priority==='important'&&t.details===t.title));
assert.deepEqual(quickRows.map(t=>t.remind),[true,true,true]);
await send('שמירה מהירה:\n10:00 - משימה תקינה\n31.2.2027 - משימה שגויה');
assert.match(await page.locator('.bubble.bot').last().textContent(),/לא נשמרו משימות/);
assert.equal(await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length),quickBefore+3);
await send('תזכיר לי מחר להכין שיעור');
const oldDraft=await page.locator('.draft-panel').innerText();
await send('שמירה מהירה: מחר 12:00 - לקרוא ספר');
assert.equal(await page.locator('.draft-panel').innerText(),oldDraft);
assert.match(await page.locator('.bubble.bot').last().textContent(),/בחר.*שמירה מהירה.*מיון והתאמה/);
assert.equal(await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length),quickBefore+3);
await send('בטל');
for(const [input,count] of [
 ['שמירה מהירה 12 לינואר תזכיר לי לבטל את המנוי לעיתון?',1],
 ['תזכורת מהירה\n0830 קפה\n0930 טיול\n1745 עבודה',3],
 ['0830 קפה\n0930 טיול\n1745 עבודה',3]
]){
 const before=await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length);
 await send(input);
 assert.equal(await page.locator('.draft-panel').getAttribute('data-phase'),'captureChoice');
 assert.equal(await page.locator('.draft-row').count(),count);
 assert.ok(await page.getByRole('button',{name:'מיון והתאמה',exact:true}).isVisible());
 assert.equal(await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).length),before);
 await replyButton('⚡ שמירה מהירה');
 const tasks=await page.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));
 assert.equal(tasks.length,before+count);
 assert.ok(tasks.slice(-count).every(t=>t.remind&&t.alarmState==='scheduled'&&t.category==='other'&&t.priority==='important'));
 if(count===1){assert.equal(tasks.at(-1).title,'לבטל את המנוי לעיתון');assert.equal(new Date(tasks.at(-1).dueAt).getHours(),12)}
 else assert.deepEqual(tasks.slice(-count).map(t=>t.title),['קפה','טיול','עבודה']);
}
assert.deepEqual(errors,[]);
// Bulk category workflow: all 13, subset toggle, review, one bridge call, undo and a stale-selection error.
const categoryBulkPage=await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
const categoryBulkErrors=[];categoryBulkPage.on('pageerror',err=>categoryBulkErrors.push(err.message));
await categoryBulkPage.addInitScript(()=>{
 const now=Date.now();
 let tasks=Array.from({length:13},(_,i)=>({id:'bulk-'+i,title:'משימת בדיקה '+(i+1),details:'פירוט '+i,category:'other',priority:i%2?'important':'urgent',status:'open',dueAt:now+86400000+i*60000,remind:true,alarmState:'scheduled',sos:i===0,createdAt:now,updatedAt:now}));
 tasks.push({...tasks[0],id:'closed',status:'done',remind:false});
 const initial=JSON.parse(JSON.stringify(tasks));let inverse=null;
 window.bulkInitial=initial;window.bulkCalls=0;window.bulkUndos=0;
 window.MindDropNative={
  tasks:()=>JSON.stringify(tasks),permissions:()=>JSON.stringify({exact:true,notifications:true,fullScreen:true}),setTheme:()=>{},
  moveTaskCategories:(raw,dest,scope)=>{
   window.bulkCalls++;const selected=JSON.parse(raw);
   if(scope!=='guest'||selected.some(x=>!tasks.some(t=>t.id===x.id&&t.category===x.from&&t.status!=='done')))return JSON.stringify({error:'משימה השתנתה'});
   inverse=selected;tasks=tasks.map(t=>selected.some(x=>x.id===t.id)?{...t,category:dest,updatedAt:t.updatedAt+1}:t);return JSON.stringify({moved:selected.length,token:'bulk-token'});
  },
  undoTaskCategories:(token,scope)=>{window.bulkUndos++;if(token!=='bulk-token'||scope!=='guest'||!inverse)return JSON.stringify({error:'אין פעולה לביטול'});tasks=tasks.map(t=>inverse.some(x=>x.id===t.id)?{...t,category:inverse.find(x=>x.id===t.id).from,updatedAt:t.updatedAt+1}:t);const count=inverse.length;inverse=null;return JSON.stringify({restored:count})}
 };
 window.staleBulk=()=>{tasks=tasks.map(t=>t.id==='bulk-0'?{...t,category:'home'}:t)};
});
await categoryBulkPage.goto(pathToFileURL(path.join(__dirname,'../app/src/main/assets/index.html')).href);
assert.equal(await categoryBulkPage.locator('.brand-wordmark').textContent(),'mindDrop');
assert.equal(await categoryBulkPage.locator('.brand-wordmark').evaluate(el=>getComputedStyle(el).direction),'ltr');
assert.equal(await categoryBulkPage.locator('.brand-d').count(),1);
await categoryBulkPage.locator('nav button[data-screen=overview]').click();
await categoryBulkPage.locator('#openBulk').click();
assert.equal(await categoryBulkPage.locator('#bulkSource').inputValue(),'other');
assert.equal(await categoryBulkPage.locator('#bulkList input').count(),13);
assert.equal(await categoryBulkPage.locator('#bulkNext').isDisabled(),true);
await categoryBulkPage.locator('#bulkSelectAll').click();assert.match(await categoryBulkPage.locator('#bulkCount').textContent(),/13/);
await categoryBulkPage.locator('#bulkList input').first().uncheck();assert.match(await categoryBulkPage.locator('#bulkCount').textContent(),/12/);
await categoryBulkPage.locator('#bulkSelectAll').click();assert.match(await categoryBulkPage.locator('#bulkCount').textContent(),/13/);
assert.ok(await categoryBulkPage.locator('#bulkFooter').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
if(shot)await categoryBulkPage.screenshot({path:path.join(shot,'minddrop-bulk-selection.png')});
await categoryBulkPage.locator('#bulkNext').click();
await categoryBulkPage.locator('.bulk-destination[data-category=work]').click();
await categoryBulkPage.locator('#bulkConfirmStep').click();
assert.equal(await categoryBulkPage.evaluate(()=>window.bulkCalls),0);
assert.match(await categoryBulkPage.locator('.bulk-confirm-title').textContent(),/13/);
if(shot)await categoryBulkPage.screenshot({path:path.join(shot,'minddrop-bulk-confirm.png')});
await categoryBulkPage.locator('#bulkConfirm').click();
assert.equal(await categoryBulkPage.evaluate(()=>window.bulkCalls),1);
assert.equal(await categoryBulkPage.locator('#bulkDialog').isVisible(),false);
const bulkMoved=await categoryBulkPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()));
const bulkInitial=await categoryBulkPage.evaluate(()=>window.bulkInitial);
assert.equal(bulkMoved.filter(t=>t.category==='work').length,13);
assert.equal(bulkMoved.find(t=>t.id==='closed').category,'other');
for(const t of bulkMoved){const before=bulkInitial.find(v=>v.id===t.id);assert.deepEqual({...t,category:before.category,updatedAt:before.updatedAt},before)}
await categoryBulkPage.getByRole('button',{name:'בטל העברה'}).click();
assert.equal(await categoryBulkPage.evaluate(()=>window.bulkUndos),1);
assert.equal(await categoryBulkPage.evaluate(()=>JSON.parse(window.MindDropNative.tasks()).filter(t=>t.category==='other').length),14);
await categoryBulkPage.locator('#openBulk').click();await categoryBulkPage.locator('#bulkSelectAll').click();await categoryBulkPage.locator('#bulkNext').click();await categoryBulkPage.locator('.bulk-destination[data-category=work]').click();await categoryBulkPage.locator('#bulkConfirmStep').click();
await categoryBulkPage.evaluate(()=>window.staleBulk());await categoryBulkPage.locator('#bulkConfirm').click();
assert.equal(await categoryBulkPage.evaluate(()=>window.bulkCalls),1);assert.match(await categoryBulkPage.locator('#bulkError').textContent(),/הרשימה השתנתה/);
assert.deepEqual(categoryBulkErrors,[]);
await categoryBulkPage.close();
await browser.close();console.log('UI smoke passed: chat intent, follow-up, task creation, safe layout, reduced keyboard height, 320px editor, category overview, timeline, dark mode.');
})().catch(e=>{console.error(e);process.exit(1)});
