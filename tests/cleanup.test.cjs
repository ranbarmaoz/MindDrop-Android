const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../app/src/main/assets/cleanup.js');
const now=1700000000000;
const tasks=[
 {id:'future',status:'open',dueAt:now+60000,createdAt:1},
 {id:'older',status:'open',dueAt:now-90000,createdAt:2},
 {id:'undated',status:'open',dueAt:null,createdAt:3},
 {id:'overdue',status:'open',dueAt:now-50000,createdAt:4},
 {id:'completed',status:'done',dueAt:now-90000,createdAt:5},
 {id:'ringing',status:'open',alarmState:'ringing',dueAt:now-1,createdAt:6}
];
test('review focuses oldest overdue and undated, excludes completed and active alarms',()=>{
 assert.deepEqual(C.ordered(tasks,false,now).map(x=>x.id),['older','overdue','undated']);
 assert.deepEqual(C.ordered(tasks,true,now).map(x=>x.id),['older','overdue','undated','future']);
});
test('review counts skipped separately from tasks handled, never mutates skipped tasks',()=>{
 const s=C.start(tasks,true,now),snapshot=JSON.stringify(tasks);
 assert.equal(C.next(s,tasks).id,'older');assert.equal(C.decide(s,'older','done'),true);
 assert.equal(C.next(s,tasks).id,'overdue');C.decide(s,'overdue','skipped');
 assert.equal(C.next(s,tasks).id,'undated');C.decide(s,'undated','rescheduled');C.decide(s,'future','deleted');
 assert.equal(C.next(s,tasks),null);
 const c=C.counts(s,tasks);assert.equal(c.handled,3);assert.equal(c.reviewed,4);assert.equal(c.skipped,1);assert.equal(JSON.stringify(tasks),snapshot)
});
test('undo requeues the task without losing other decisions',()=>{
 const s=C.start(tasks,true,now);C.decide(s,'older','deleted');C.decide(s,'overdue','done');
 assert.equal(C.undo(s,'older'),true);assert.equal(C.next(s,tasks).id,'older');
 assert.equal(C.counts(s,tasks).handled,1);assert.equal(C.undo(s,'older'),false);
});
test('external deletion/completion does not count as an action the user took in cleanup',()=>{
 const s=C.start(tasks,false,now),live=tasks.filter(t=>t.id!=='older').map(x=>x.id==='overdue'?{...x,status:'done'}:x);
 const c=C.counts(s,live);assert.equal(c.unavailable,2);assert.equal(c.handled,0);assert.equal(c.reviewed,2);assert.equal(C.next(s,live).id,'undated');
});
