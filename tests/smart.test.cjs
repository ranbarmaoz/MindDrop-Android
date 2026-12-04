const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../app/src/main/assets/conversation.js'),AI=require('../app/src/main/assets/local-ai.js'),Q=require('../app/src/main/assets/task-query.js');
const now=new Date('2026-12-03T10:00:00+02:00');
const request='תזכיר לי מחר ב-10:00 להכין שיעור על מערכים';
test('missing category and priority ask, guesses cannot authorize a save',()=>{
 let r=C.advance(request,now);assert.equal(r.pending.phase,'classify');assert.match(r.text,/קטגוריה.*עדיפות/);
 r=C.advance('כן',now,r.pending);assert.equal(r.kind,'reply');assert.equal(r.pending.phase,'classify');
 r=C.advance('עבודה',now,r.pending);assert.equal(r.pending.phase,'classify');assert.match(r.text,/עדיפות/);
 r=C.advance('דחוף וחשוב',now,r.pending);assert.equal(r.pending.phase,'review');assert.equal(r.pending.items[0].task.category,'work');assert.equal(r.pending.items[0].task.priority,'urgent');assert.equal(C.advance('אישור ושמירה',now,r.pending).kind,'commit')
});
test('explicit metadata and improvise flags avoid redundant questions',()=>{
 let r=C.advance(request+'; קטגוריה: עבודה, עדיפות: לא קריטי',now);assert.equal(r.pending.phase,'review');assert.equal(r.pending.items[0].task.priority,'low');
 r=C.advance(request+' תאלתר',now);assert.equal(r.pending.phase,'review');
 r=C.advance('תזכיר לי מחר לקרוא ספר תאלתר',now);assert.equal(r.pending.phase,'clarify');assert.ok(r.pending.items[0].pending.needsTime)
});
test('batch classification can apply to all without merging tasks',()=>{
 let r=C.advance('צור לי 2 משימות למחר:\n1. 10:00 - להכין שיעור\n2. 10:00 - לשלוח מייל',now);
 r=C.advance('השתמש בכותרות כפירוט',now,r.pending);assert.equal(r.pending.phase,'review');
 r=C.advance('לכולן: עבודה',now,r.pending);assert.equal(r.pending.phase,'review');
 r=C.advance('לכולן: חשוב אבל לא דחוף',now,r.pending);assert.equal(r.pending.phase,'review');assert.ok(r.pending.items.every(e=>e.task.category==='work'&&e.task.priority==='important'));
 assert.equal(C.advance('אישור ושמירה',now,r.pending).items.length,2)
});
test('legacy draft cannot bypass new classification gate',()=>{
 const task={title:'בדיקה',details:'פירוט',category:'other',priority:'low',dueAt:now.getTime()+60000,remind:true,status:'open'};
 const r=C.advance('כן',now,{type:'session',expected:1,collecting:false,items:[{task}],phase:'review'});assert.equal(r.pending.phase,'classify');assert.equal(r.kind,'reply')
});
test('fast mode routes recognized requests and clarification locally',()=>{
 const basic=C.advance(request,now);assert.equal(AI.routeModel(request,null,basic),false);
 assert.equal(AI.routeModel('עבודה',basic.pending,C.advance('עבודה',now,basic.pending)),false);
 assert.equal(AI.routeModel('מה המצב?',null,C.advance('מה המצב?',now)),false);
 assert.equal(AI.routeModel('ספרי לי משהו מעניין',null,C.advance('ספרי לי משהו מעניין',now)),true)
});
const t=(id,title,category,priority,dueAt,status='open',remind=true)=>({id,title,category,priority,dueAt,status,remind,createdAt:1});
const tasks=[t('1','מייל','work','urgent',now.getTime()-60000),t('2','קניות','home','important',now.getTime()+60000),t('3','רעיון','idea','low',null,'open',false),t('4','הושלמה','work','urgent',now.getTime()-300000,'done',false)];
test('count query sees stored data including overdue and undated, not completed',()=>{
 const q=Q.recognize('כמה משימות יש לנו בקנה?');assert.equal(q.action,'count');assert.match(Q.answer(q,tasks,now),/3 משימות פתוחות/);assert.match(Q.answer(q,tasks,now),/1 באיחור · 1 ללא מועד/);assert.match(Q.answer(q,tasks.slice(0,2),now),/2 משימות פתוחות/)
});
test('queries filter category, urgency, date and next task',()=>{
 assert.match(Q.answer(Q.recognize('כמה משימות עבודה דחופות יש?'),tasks,now),/1 משימות פתוחות/);
 assert.match(Q.answer(Q.recognize('מה המשימה הבאה?'),tasks,now),/קניות/);
 assert.match(Q.answer(Q.recognize('כמה משימות שבוצעו'),tasks,now),/1 משימות שבוצעו/);
 assert.equal(Q.recognize('תזכיר לי מחר כמה משימות יש לנו'),null);
 assert.match(Q.answer(Q.recognize('כמה משימות עשיתי היום'),tasks,now),/אין נתון נפרד/)
});
test('model query tool strictly validates filters and never saves data',()=>{
 const payload=JSON.stringify({type:'query',query:{action:'count',category:'work'}});
 const r=AI.apply(payload,'כמה מטרות לעבודה יש לי',null,now);assert.equal(r.kind,'query');assert.match(Q.answer(r.query,tasks,now),/1 משימות פתוחות/);
 assert.throws(()=>AI.parseModel(JSON.stringify({type:'query',query:{action:'delete'}})));
});

test('batch declarations route into collection instead of live task count',()=>{
 for(const declaration of ['יש לי כמה משימות','יש לי בשבילך 3 תזכורות','יש לי שתי משימות']){assert.equal(Q.recognize(declaration),null);assert.equal(C.advance(declaration,now).pending.phase,'collect')}
 assert.equal(Q.recognize('יש לי משימות היום?').action,'list');
 assert.equal(C.advance('תאלתר, '+request,now).pending.phase,'review');
});

test('live query corrections distinguish open and completed counts',()=>{
 const first=Q.recognize('כמה משימות פתוחות יש');
 assert.equal(first.status,'open');assert.match(Q.answer(first,tasks,now),/3 משימות פתוחות/);
 const combined=Q.recognize('לא לא כמה יסתיימו וכמה פתוחות יש',first);
 assert.equal(combined.action,'breakdown');const a=Q.answer(combined,tasks,now);assert.match(a,/פתוחות: 3/);assert.match(a,/בוצעו: 1/);
 assert.equal(Q.recognize('לא כמה הסתיימו כמה פתוחות יש',combined).status,'open');
 assert.equal(Q.recognize('וכמה הסתיימו?',combined).status,'done');
 assert.equal(Q.recognize('כמה משימות לא בוצעו',combined).status,'open');
 const work=Q.recognize('ומה לגבי העבודה?',first);assert.equal(work.status,'open');assert.equal(work.category,'work');assert.match(Q.answer(work,tasks,now),/1 משימות פתוחות/);
});

test('exact task status questions from the reported screenshot use stored rows',()=>{
 const a=Q.recognize('כמה משימות פתוחות וכמה משימות סגורות יש לנו כרגע');
 assert.equal(a.action,'breakdown');assert.match(Q.answer(a,tasks,now),/פתוחות: 3/);assert.match(Q.answer(a,tasks,now),/בוצעו: 1/);
 const b=Q.recognize('כמה משימות פתוחות שעוד לא בוצעו',a);
 assert.equal(b.status,'open');assert.match(Q.answer(b,tasks,now),/3 משימות פתוחות/);
});

test('custom category participates in classification and live task queries',()=>{
 const custom='custom:example:גינה:🌻';C.categories[custom]='גינה';
 try{assert.equal(C.metadata('גינה',true).category,custom);const q=Q.recognize('כמה משימות פתוחות יש בגינה?');assert.equal(q.category,custom);assert.match(Q.answer(q,[t('garden','להשקות',custom,'low',null)],now),/1 משימות פתוחות/);}
 finally{delete C.categories[custom]}
});

test('bulk capture asks only about missing schedules; explicit resolution preserves independent tasks and SOS',()=>{
 let r=C.advance('יש לי 5 משימות למחר:\n1. 10:00 - להתקשר לאבי SOS\n2. 12:00 - להכין שיעור\n3. לקנות אוכל לכלבים\n4. לסדר גינה\n5. 17:00 - לשלם חשמל',now);
 assert.equal(r.pending.phase,'batch');assert.equal(r.pending.items.length,5);
 assert.equal(r.pending.items[0].task.sos,true);assert.equal(r.pending.items[0].task.title,'להתקשר לאבי');
 assert.equal(r.pending.items[0].task.details,'להתקשר לאבי');
 assert.equal(r.pending.items[1].task.category,'work');assert.equal(r.kind,'reply');
 assert.equal(C.advance('אישור ושמירה',now,r.pending).kind,'reply');
 r=C.advance('קבע שעות חסרות ל-12:00',now,r.pending);assert.equal(r.pending.phase,'review');assert.equal(r.pending.items[2].task.dueAt,r.pending.items[1].task.dueAt);assert.equal(r.pending.items[0].task.sos,true);
 r=C.advance('אישור ושמירה',now,r.pending);assert.equal(r.kind,'commit');assert.equal(r.items.length,5);
});
test('unstructured line capture and explicitly unscheduled tasks',()=>{
 let r=C.advance('לקנות חלב\nלסדר מטבח',now);
 assert.equal(r.pending.phase,'batch');assert.equal(r.pending.items.length,2);
 r=C.advance('בלי צלצולים לחסרות',now,r.pending);assert.equal(r.pending.phase,'review');assert.ok(r.pending.items.every(e=>!e.task.remind&&!e.task.dueAt));
 r=C.advance('משימות בלי צלצולים:\n1. לקנות חלב\n2. לסדר מטבח SOS',now);assert.equal(r.pending.phase,'review');assert.equal(r.pending.items[1].task.sos,true);
});
test('batch group day and category applied before review, individual edit retains other tasks',()=>{
 let r=C.advance('משימות:\n1. 11:00 - לקרוא ספר\n2. 13:00 - לסדר מטבח SOS',now);assert.equal(r.pending.phase,'batch');
 r=C.advance('הכל למחר',now,r.pending);assert.equal(r.pending.phase,'review');
 r=C.advance('לכולן: בית ומשפחה',now,r.pending);assert.ok(r.pending.items.every(e=>e.task.category==='home'));
 const keep=r.pending.items[1].task;
 r=C.editBatch(r.pending,0,{title:'ספר חדש',details:'פרק ראשון',category:'study',priority:'urgent',dueAt:+now+600000,remind:true,sos:true},now);
 assert.equal(r.pending.items[0].task.sos,true);assert.deepEqual(r.pending.items[1].task,keep);assert.equal(r.kind,'reply');
});
test('SOS in single request persists in review and is never sent to the model',()=>{
 let r=C.advance('תזכיר לי מחר ב-15:00 להתקשר לאבי על הפגישה SOS תאלתר',now);assert.equal(r.pending.phase,'review');assert.ok(r.pending.items[0].task.sos);
 assert.equal(AI.routeModel('תזכיר לי מחר ב-15:00 להתקשר לאבי על הפגישה SOS תאלתר',null,r,'deep'),false);
 assert.ok(C.advance('אישור ושמירה',now,r.pending).items[0].task.sos)
});
test('invalid or expired batch schedule must not silently get a new alarm',()=>{
 let r=C.advance('משימות להיום:\n1. 09:00 - לקנות חלב\n2. 29:00 - לסדר מטבח',now);
 assert.equal(r.pending.phase,'batch');
 r=C.advance('קבע שעות חסרות ל-12:00',now,r.pending);assert.equal(r.pending.phase,'batch');
 assert.equal(C.advance('אישור ושמירה',now,r.pending).kind,'reply');
});
