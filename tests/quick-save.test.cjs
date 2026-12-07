const test=require('node:test'),assert=require('node:assert/strict');
const Q=require('../app/src/main/assets/quick-save.js');
const C=require('../app/src/main/assets/conversation.js'),A=require('../app/src/main/assets/local-ai.js');
const now=new Date(2026,11,5,8,0);
const parse=body=>Q.parse('שמירה מהירה:\n'+body,now);
function one(body){const r=parse(body);assert.ok(r.items,JSON.stringify(r));assert.equal(r.items.length,1);return r.items[0]}
function at(y,m,d,h,min=0){return +new Date(y,m-1,d,h,min)}
test('keyword is explicit and must begin the message',()=>{
 for(const s of ['איך משתמשים בשמירה מהירה','תזכיר לי לקרוא שמירה מהירה','שמירה מהירה?','שמירה מהירהד'])assert.equal(Q.parse(s,now),null);
 assert.ok(Q.parse('שמירה מהירה',now).errors);
});
test('nine reminder example preserves all tasks and times without classifications inferred from titles',()=>{
 const r=parse('1. 10:30 טיפות פעם ראשונה\n2. 10:00 ויטמינים A B C D\n3. 11:30 ברזל\n4. 13:30 סידן\n5. 14:20 אבץ\n6. 1530 קפה\n7. 16:45 טיפות פעם שניה\n8. 2200 טיפות פעם שלישית\n9. 23 45 מגנזיום וציפרלקס');
 assert.equal(r.items.length,9);
 const expected=[[10,30],[10,0],[11,30],[13,30],[14,20],[15,30],[16,45],[22,0],[23,45]];
 r.items.forEach(({task:t},i)=>{assert.equal(t.dueAt,at(2026,12,5,...expected[i]));assert.equal(t.category,'other');assert.equal(t.priority,'important');assert.equal(t.remind,true);assert.equal(t.details,t.title)});
 assert.equal(r.items[8].task.title,'מגנזיום וציפרלקס');
});
for(const date of ['1.1','1/1','01/01','01.01','1-1','הראשון לראשון','ראשון לראשון','1 בינואר','הראשון לינואר','אחד בינואר','1.1.27','01/01/27','1-1-27','01/01/2027','2027-01-01','בתאריך 1.1.2027','ב-1/1/2027','הראשון לראשון 2027']){
 test('date spelling '+date,()=>assert.equal(one(date+' 10:00 - פגישה').task.dueAt,at(2027,1,1,10)));
}
for(const [date,expected] of [['היום',at(2026,12,5,10)],['מחר',at(2026,12,6,10)],['מחרתיים',at(2026,12,7,10)],['ביום ראשון',at(2026,12,6,10)],['ליום שני',at(2026,12,7,10)],['בשבת הבאה',at(2026,12,12,10)],['יום שבת הבא',at(2026,12,12,10)],['עוד שבוע',at(2026,12,12,10)],['החמישי לחודש',at(2026,12,5,10)],['29.2',at(2028,2,29,10)],['31.12.2025',at(2025,12,31,10)]]){
 if(expected===null)continue;
 test('relative/calendar '+date,()=>assert.equal(one(date+' 10:00 פגישה').task.dueAt,expected));
}
for(const [time,h,m] of [['15:30',15,30],['1530',15,30],['23 45',23,45],['9:05',9,5],['905',9,5],['בשעה 9',9,0],['ב-4 וחצי אחר הצהריים',16,30],['בשלוש וחצי',3,30],['שלוש וחצי אחר הצהריים',15,30],['10 בבוקר',10,0],['9 בערב',21,0],['14 - ',14,0],['ב-12:15',12,15]]){
 test('time spelling '+time,()=>assert.equal(one(time+' פגישה').task.dueAt,at(2026,12,h<8?6:5,h,m)));
}
test('shared date with per-item override',()=>{
 const r=Q.parse('שמירה מהירה למחר:\n10:00 עבודה\n1/1 11:00 פגישה\nלקנות חלב',now);
 assert.deepEqual(r.items.map(x=>x.task.dueAt),[at(2026,12,6,10),at(2027,1,1,11),at(2026,12,6,12)]);
 assert.equal(r.items[2].task.remind,true);
});
test('text without clock has a default noon alarm; no inference from task names or numbers',()=>{
 for(const title of ['20 טיפות ברזל','ויטמין B12','דחוף להכין שיעור','ללמוד 2 מערכים','לעבוד על פרויקט בבית']){
  const {task:t,dateOnly}=one(title);assert.equal(t.title,title);assert.equal(t.category,'other');assert.equal(t.priority,'important');assert.equal(t.dueAt,at(2026,12,5,12));assert.equal(t.remind,true);assert.equal(dateOnly,true);
 }
});
test('elapsed time without date proposes tomorrow; an explicit past date stays blocked',()=>{const r=one('07:30 משימה');assert.equal(r.task.dueAt,at(2026,12,6,7,30));assert.equal(r.task.remind,true);assert.equal(r.rolled,true);const p=one('היום 07:30 משימה');assert.equal(p.task.dueAt,at(2026,12,5,7,30));assert.equal(p.past,true);assert.equal(C.advance('שמירה מהירה',now,C.capture([p],now).pending).kind,'reply')});
test('identical times stay independent',()=>{const r=parse('10:00 חלב\n10:00 לחם');assert.equal(r.items.length,2);assert.equal(r.items[0].task.dueAt,r.items[1].task.dueAt)});
test('semicolon, bullets and single-line command',()=>{assert.equal(Q.parse('שמירה מהירה: 10:00 א; 11:00 ב',now).items.length,2);assert.equal(parse('- 10:00 פגישה\n• 11:00 שיעור').items.length,2)});
test('optional explicit overrides and literal details',()=>{const {task:t}=one('להכין שיעור | תחום: עבודה | עדיפות: דחוף וחשוב | תאריך: 1/1 | שעה: 15:30 | פירוט: יחידה 3 בשעה 08:00');assert.equal(t.category,'work');assert.equal(t.priority,'urgent');assert.equal(t.details,'יחידה 3 בשעה 08:00');assert.equal(t.dueAt,at(2027,1,1,15,30))});
test('suffix and embedded schedules',()=>{assert.equal(one('פגישה מחר ב-17:00').task.dueAt,at(2026,12,6,17));assert.equal(one('להיפגש ב-17:00 עם דנה').task.title,'להיפגש עם דנה');assert.equal(one('להיפגש ב-17:00 עם דנה').task.dueAt,at(2026,12,5,17))});
test('explicit no-alarm request stays outside the automatic capture flow',()=>{assert.equal(Q.recognize('10:00 לקרוא ספר בלי צלצול',now),null);assert.equal(C.capture([one('10:00 לקרוא ספר בלי צלצול')],now).pending,null)});
test('invalid, conflicting or blank lines reject the entire batch before any write',()=>{
 for(const bad of ['31.2 10:00 בדיקה','29/2/2027 בדיקה','25:00 משימה','10:75 משימה','10:00','1.1 2.1 10:00 פגישה','10:00 פגישה 11:00','משימה | תחום: לא קיים','משימה | שעה: 10:00 | שעה: 11:00','משימה 123:45','משימה | תאריך: 31/11','2027-02-31 פגישה']){
  const r=parse('10:00 תקין\n'+bad);assert.ok(r.errors,bad+' '+JSON.stringify(r));assert.equal(r.items,undefined,bad)
 }
});
test('declared count and 50-task limit are validated',()=>{assert.ok(parse('2 משימות:\n10:00 א').errors);assert.ok(parse(Array.from({length:51},()=> 'משימה').join('\n')).errors);assert.equal(parse(Array.from({length:50},()=> 'משימה').join('\n')).items.length,50)});

test('relative minutes and hours stay precise and cannot be combined with another date',()=>{
 assert.equal(one('בעוד 20 דקות לבדוק מייל').task.dueAt,+now+20*60000);
 assert.equal(one('לבדוק מייל בעוד חצי שעה').task.dueAt,+now+30*60000);
 assert.ok(parse('מחר בעוד 20 דקות לבדוק מייל').errors);
});

const scenarios=[
 ['שמירה מהירה 12 לינואר תזכיר לי לבטל את המנוי לעיתון?',['לבטל את המנוי לעיתון'],[at(2027,1,12,12)]],
 ['תזכורת מהירה\n0830 קפה\n0930 טיול\n1745 עבודה',['קפה','טיול','עבודה'],[at(2026,12,5,8,30),at(2026,12,5,9,30),at(2026,12,5,17,45)]],
 ['0830 קפה\n0930 טיול\n1745 עבודה',['קפה','טיול','עבודה'],[at(2026,12,5,8,30),at(2026,12,5,9,30),at(2026,12,5,17,45)]]
];
for(const [raw,titles,due] of scenarios){
 test('user scenario: '+raw.replace(/\n/g,' / '),()=>{
  const parsed=Q.recognize(raw,now);assert.ok(parsed?.items,JSON.stringify(parsed));
  assert.deepEqual(parsed.items.map(e=>e.task.title),titles);
  assert.deepEqual(parsed.items.map(e=>e.task.dueAt),due);
  const draft=C.capture(parsed.items,now);assert.equal(draft.kind,'reply');assert.equal(draft.pending.phase,'captureChoice');
  assert.ok(draft.pending.items.every(e=>e.task.remind));
  assert.equal(A.routeModel('שמירה מהירה',draft.pending,draft,'deep'),false);
  const fast=C.advance('שמירה מהירה',now,draft.pending);assert.equal(fast.kind,'commit');assert.equal(fast.fastCapture,true);
  assert.ok(fast.items.every(e=>e.task.category==='other'&&e.task.priority==='important'&&e.task.remind));
  const sort=C.advance('מיון והתאמה',now,draft.pending);assert.notEqual(sort.kind,'commit');assert.ok(['review','classify'].includes(sort.pending.phase));assert.ok(sort.pending.items.every(e=>e.task.remind));
  assert.equal(C.advance('בטל',now,draft.pending).pending,null);
 });
}
test('noon is automatic; when noon has passed propose a future hour today',()=>{
 const afternoon=new Date(2026,11,5,18,13);
 const r=Q.recognize('תזכיר לי היום לקרוא ספר',afternoon);assert.equal(r.items[0].task.dueAt,at(2026,12,5,19));assert.equal(r.items[0].task.remind,true);
});
test('expired while choosing cannot be saved until edited',()=>{
 const d=C.capture(Q.recognize('0830 קפה',now).items,now);
 const after=new Date(2026,11,5,9);
 assert.equal(C.advance('שמירה מהירה',after,d.pending).kind,'reply');
 const edited=C.editBatch(d.pending,0,{...d.pending.items[0].task,dueAt:at(2026,12,5,10),remind:false},after);
 assert.equal(edited.pending.phase,'captureChoice');assert.equal(edited.pending.items[0].task.remind,true);
 assert.equal(C.advance('שמירה מהירה',after,edited.pending).kind,'commit');
});
test('sorting path cannot disable alarms',()=>{
 const d=C.capture(Q.recognize('01/01/27 פגישה',now).items,now);
 const sorted=C.advance('מיון והתאמה',now,d.pending);
 const r=C.advance('בלי תזכורת',now,sorted.pending);assert.equal(r.pending.items[0].task.remind,true);
 const a=C.advance('עבודה',now,sorted.pending),b=C.advance('חשוב אבל לא דחוף',now,a.pending),commit=C.advance('אישור ושמירה',now,b.pending);
 assert.equal(commit.kind,'commit');assert.equal(commit.items[0].task.remind,true);
});
test('ordinary questions and explicit collection are not mistaken for reminder capture',()=>{
 for(const raw of ['מתי הפגישה מחר?','איך כותבים 01/01/27?','יש לי כמה משימות','מה המצב?','שלום','ויטמין B12','אין לי 2000 שקל'])assert.equal(Q.recognize(raw,now),null,raw);
});
test('natural Hebrew date and clock, without keyword',()=>{
 const r=Q.recognize('ביום השני של ינואר בשבע וחצי בערב להתקשר לאבי',now);
 assert.equal(r.items[0].task.dueAt,at(2027,1,2,19,30));
});
test('AI proposes a normalized date only if a literal user source is present, never commits',()=>{
 const original='תזכיר לי ביום השני של חודש ינואר בשבע וחצי בערב להתקשר לאבי';
 const item={title:'להתקשר לאבי',details:'',when:'ביום השני של חודש ינואר בשבע וחצי בערב',date:'2027-01-02',time:'19:30',remind:true};
 const draft=A.apply(JSON.stringify({type:'reminders',items:[item]}),original,null,now,true);
 assert.equal(draft.pending.phase,'captureChoice');assert.equal(draft.pending.items[0].task.dueAt,at(2027,1,2,19,30));assert.equal(draft.pending.items[0].task.remind,true);
 const wrong=A.apply(JSON.stringify({type:'reminders',items:[{...item,when:'מחר ב-09:00'}]}),original,null,now,true);
 assert.notEqual(wrong.pending?.phase,'captureChoice');
});
test('numbered list with shared date prompts once and sets default alarm for missing clock',()=>{
 const d=Q.recognize('צור לי 3 תזכורות נפרדות למחר:\n1. 10:00 קפה\n2. 10:00 טיול\n3. לסדר בית',now);
 assert.ok(d.items.every(t=>t.task.remind));assert.equal(d.items[2].task.dueAt,at(2026,12,6,12));
});

test('next weekday and coming weekday in natural capture, date field, suffix and no-hour default',()=>{
 const anchor=new Date(2026,11,7,10);
 for(const phrase of ['יום שלישי הבא','ביום שלישי הבא','בשלישי הבא','שלישי הבא','ליום שלישי הבא']){
  for(const raw of ['תזכיר לי '+phrase+' ב-15:00 להתקשר לאבי','להתקשר '+phrase+' ב-15:00 לאבי','להתקשר לאבי ב-15:00 '+phrase,'להתקשר לאבי | תאריך: '+phrase+' | שעה: 15:00']){
   const x=Q.recognize(raw,anchor);assert.ok(x?.items,JSON.stringify([raw,x]));assert.equal(x.items[0].task.dueAt,at(2026,12,15,15),raw);assert.equal(x.items[0].task.title,'להתקשר לאבי',raw);
  }
 }
 const close=Q.recognize('תזכיר לי יום שלישי הקרוב להתקשר לאבי',anchor);
 assert.equal(close.items[0].task.dueAt,at(2026,12,8,12));
 const next=Q.recognize('תזכיר לי יום שלישי הבא להתקשר לאבי',anchor);
 assert.equal(next.items[0].task.dueAt,at(2026,12,15,12));
 const d=C.capture(next.items,anchor);assert.match(d.text,/יום שלישי 15\.12\.2026/);
 assert.equal(C.advance('שמירה מהירה',anchor,d.pending).items[0].task.dueAt,at(2026,12,15,12));
 assert.equal(Q.recognize('מחר ב-15:00 לקנות מתנה לשני הילדים',anchor).items[0].task.title,'לקנות מתנה לשני הילדים');
});
test('shared next weekday applies to all rows and explicit per-row date overrides',()=>{
 const anchor=new Date(2026,11,7,10);
 const r=Q.recognize('צור לי 3 תזכורות נפרדות ליום שלישי הבא:\n1. 10:00 פגישה\n2. 11:00 שיחה\n3. יום שלישי הקרוב 13:00 קניות',anchor);
 assert.ok(r.items,JSON.stringify(r));assert.deepEqual(r.items.map(e=>e.task.dueAt),[at(2026,12,15,10),at(2026,12,15,11),at(2026,12,8,13)]);
});
test('model fallback cannot replace a deterministic next weekday with coming weekday',()=>{
 const anchor=new Date(2026,11,7,10),original='תזכיר לי ביום שלישי הבא ב-15:00 לדבר עם אבי';
 const item={title:'לדבר עם אבי',details:'',when:'ביום שלישי הבא ב-15:00',date:'2026-12-08',time:'15:00',remind:true};
 const d=A.apply(JSON.stringify({type:'reminders',items:[item]}),original,null,anchor,true);
 assert.equal(d.pending.items[0].task.dueAt,at(2026,12,15,15));
});
test('quick save confirmation includes actual persisted reminder date',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const app=fs.readFileSync(path.join(__dirname,'../app/src/main/assets/app.js'),'utf8');
 assert.match(app,/const result=save\(t\);saved\+\+;if\(quick\)confirmed.push\(result.title\+" - "\+formatted\(result.dueAt\)\)/);
 assert.match(app,/if\(confirmed.length\)summary\+="\\n"\+confirmed.join\("\\n"\)/);
});
