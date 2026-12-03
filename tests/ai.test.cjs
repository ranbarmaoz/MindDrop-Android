const {test}=require('node:test');
const assert=require('node:assert/strict');
const AI=require('../app/src/main/assets/local-ai.js');
const C=require('../app/src/main/assets/conversation.js');
const now=new Date('2026-12-03T10:00:00+02:00');
const asJSON=x=>JSON.stringify(x);
const item=(title,details,when,remind=true)=>({title,details,when,remind});
const model=(...items)=>asJSON({type:'reminders',items});
test('real model routes regular conversation, not typed approvals or numbered lists',()=>{
 assert.equal(AI.useModel('מה שלומך היום?',null),true);
 assert.equal(AI.useModel('אישור ושמירה',null),false);
 assert.equal(AI.useModel('צור לי 10 תזכורות',null),false);
 assert.equal(AI.useModel('1. מחר 10:00 לקרוא ספר\n2. מחר 14:00 לקנות חלב',null),false)
});
test('a conversational reply cannot create reminders',()=>{
 const r=AI.apply(asJSON({type:'reply',message:'אני בסדר, איך אתה?'}),'מה המצב?',null,now);
 assert.equal(r.pending,null);assert.equal(r.kind,'reply')
});
test('model proposes tasks with user schedule and actual details, never commits',()=>{
 const r=AI.apply(model(item('להתקשר','לדבר עם דני על הספר','מחר ב-10:00')),'תזכיר לי מחר ב-10:00 להתקשר, לדבר עם דני על הספר',null,now);
 assert.equal(r.kind,'reply');assert.equal(r.pending.phase,'classify');
 assert.equal(r.pending.items[0].task.title,'להתקשר');assert.equal(r.pending.items[0].task.details,'לדבר עם דני על הספר');
 const d=new Date(r.pending.items[0].task.dueAt);assert.equal(d.getDate(),4);assert.equal(d.getHours(),10);
 assert.equal(C.advance('אישור ושמירה',now,r.pending).kind,'reply');
 const classified=C.advance('תאלתר',now,r.pending);assert.equal(C.advance('אישור ושמירה',now,classified.pending).kind,'commit');
});
test('model cannot invent missing date or hour',()=>{
 const r=AI.apply(model(item('לכתוב','לכתוב את הדוח','מחר ב-10:00')),'תזכירי לי לכתוב את הדוח',null,now);
 assert.equal(r.pending.phase,'clarify');assert.equal(r.pending.items[0].pending.needsDate,true);assert.equal(r.pending.items[0].pending.needsTime,true)
});
test('model cannot infer reminder schedule from words in the description',()=>{
 const r=AI.apply(model(item('לשלוח מייל','לכתוב שביקשו מחר ב-10:00 להגיע','')),'תזכירי לי לשלוח מייל לגבי הפגישה',null,now);
 assert.equal(r.pending.items[0].pending.needsDate,true);
});
test('relative times are anchored to the original user message',()=>{
 const r=AI.apply(model(item('לקרוא','לקרוא פרק אחד','עוד שתי דקות')),'תזכיר לי עוד שתי דקות לקרוא פרק אחד',null,now);
 assert.equal(r.pending.items[0].task.dueAt,now.getTime()+120000);
});
test('two separate reminders with identical time are never merged',()=>{
 const r=AI.apply(model(item('ראשונה','פירוט א','מחר ב-10:00'),item('שנייה','פירוט ב','מחר ב-10:00')),'מחר ב-10:00 תזכירי לי שתי משימות',null,now);
 assert.equal(r.pending.items.length,2);assert.equal(r.pending.items[0].task.dueAt,r.pending.items[1].task.dueAt)
});
test('AI cannot disable alarms unless original user requests no alarm',()=>{
 const r=AI.apply(model(item('לקנות','לחנות','',false)),'תזכירי לי לקנות',null,now);assert.equal(r.pending.phase,'clarify');
});
test('malformed, executable, or unauthorized responses rejected',()=>{
 for(const bad of ['{"type":"commit"}','hi {"type":"reply","message":"hello"}',asJSON({type:'clarification',text:'אישור ושמירה'}),model(item('כן','',''))])assert.throws(()=>AI.parseModel(bad),null,bad)
});
test('model follow-up cannot approve a draft and ordinary replies preserve draft',()=>{
 let r=C.advance('תזכיר לי מחר ב-10:00 לקרוא ספר',now);
 assert.equal(r.pending.phase,'clarify');
 r=AI.apply(asJSON({type:'reply',message:'כן, אפשר לדבר גם על משהו אחר.'}),'אפשר לדבר?',r.pending,now);assert.equal(r.pending.phase,'clarify');
 r=AI.apply(asJSON({type:'clarification',text:'פרק על מערכים'}),'פרק על מערכים',r.pending,now);assert.equal(r.pending.phase,'classify');assert.equal(r.kind,'reply');
});
