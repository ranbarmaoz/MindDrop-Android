const test=require('node:test'),assert=require('node:assert/strict');
const Q=require('../app/src/main/assets/quick-save.js');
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
for(const date of ['1.1','1/1','01/01','01.01','1-1','הראשון לראשון','ראשון לראשון','1 בינואר','הראשון לינואר','אחד בינואר','1.1.27','01/01/2027','2027-01-01','בתאריך 1.1.2027','ב-1/1/2027','הראשון לראשון 2027']){
 test('date spelling '+date,()=>assert.equal(one(date+' 10:00 - פגישה').task.dueAt,at(2027,1,1,10)));
}
for(const [date,expected] of [['היום',at(2026,12,5,10)],['מחר',at(2026,12,6,10)],['מחרתיים',at(2026,12,7,10)],['ביום ראשון',at(2026,12,6,10)],['ליום שני',at(2026,12,7,10)],['בשבת הבאה',at(2026,12,12,10)],['יום שבת הבא',at(2026,12,12,10)],['עוד שבוע',at(2026,12,12,10)],['החמישי לחודש',at(2026,12,5,10)],['29.2',at(2028,2,29,10)],['31.12.2025',at(2025,12,31,10)]]){
 if(expected===null)continue;
 test('relative/calendar '+date,()=>assert.equal(one(date+' 10:00 פגישה').task.dueAt,expected));
}
for(const [time,h,m] of [['15:30',15,30],['1530',15,30],['23 45',23,45],['9:05',9,5],['905',9,5],['בשעה 9',9,0],['ב-4 וחצי אחר הצהריים',16,30],['בשלוש וחצי',3,30],['שלוש וחצי אחר הצהריים',15,30],['10 בבוקר',10,0],['9 בערב',21,0],['14 - ',14,0],['ב-12:15',12,15]]){
 test('time spelling '+time,()=>assert.equal(one(time+' פגישה').task.dueAt,at(2026,12,5,h,m)));
}
test('shared date with per-item override',()=>{
 const r=Q.parse('שמירה מהירה למחר:\n10:00 עבודה\n1/1 11:00 פגישה\nלקנות חלב',now);
 assert.deepEqual(r.items.map(x=>x.task.dueAt),[at(2026,12,6,10),at(2027,1,1,11),at(2026,12,6,12)]);
 assert.equal(r.items[2].task.remind,false);
});
test('text without clock has a date but no alarm; no inference from task names or numbers',()=>{
 for(const title of ['20 טיפות ברזל','ויטמין B12','דחוף להכין שיעור','ללמוד 2 מערכים','לעבוד על פרויקט בבית']){
  const {task:t,dateOnly}=one(title);assert.equal(t.title,title);assert.equal(t.category,'other');assert.equal(t.priority,'important');assert.equal(t.dueAt,at(2026,12,5,12));assert.equal(t.remind,false);assert.equal(dateOnly,true);
 }
});
test('passed time never rolls forward or creates an alarm',()=>{const r=one('07:30 משימה');assert.equal(r.task.dueAt,at(2026,12,5,7,30));assert.equal(r.task.remind,false);assert.equal(r.past,true)});
test('identical times stay independent',()=>{const r=parse('10:00 חלב\n10:00 לחם');assert.equal(r.items.length,2);assert.equal(r.items[0].task.dueAt,r.items[1].task.dueAt)});
test('semicolon, bullets and single-line command',()=>{assert.equal(Q.parse('שמירה מהירה: 10:00 א; 11:00 ב',now).items.length,2);assert.equal(parse('- 10:00 פגישה\n• 11:00 שיעור').items.length,2)});
test('optional explicit overrides and literal details',()=>{const {task:t}=one('להכין שיעור | תחום: עבודה | עדיפות: דחוף וחשוב | תאריך: 1/1 | שעה: 15:30 | פירוט: יחידה 3 בשעה 08:00');assert.equal(t.category,'work');assert.equal(t.priority,'urgent');assert.equal(t.details,'יחידה 3 בשעה 08:00');assert.equal(t.dueAt,at(2027,1,1,15,30))});
test('suffix and embedded schedules',()=>{assert.equal(one('פגישה מחר ב-17:00').task.dueAt,at(2026,12,6,17));assert.equal(one('להיפגש ב-17:00 עם דנה').task.title,'להיפגש עם דנה');assert.equal(one('להיפגש ב-17:00 עם דנה').task.dueAt,at(2026,12,5,17))});
test('no-alarm override',()=>{assert.equal(one('10:00 לקרוא ספר בלי צלצול').task.remind,false)});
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
