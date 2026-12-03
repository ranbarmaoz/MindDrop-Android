// A cleanup session reviews a fixed snapshot of visible, open tasks. Skipping never mutates a task.
(function(root){
"use strict";
const attention=(t,now)=>!t.dueAt||Number(t.dueAt)<=now;
function ordered(tasks,all,now=Date.now()){
 return tasks.filter(t=>t.status!=="done"&&t.alarmState!=="ringing"&&(all||attention(t,now))).sort((a,b)=>{
  const bucket=t=>t.dueAt&&t.dueAt<=now?0:!t.dueAt?1:2;
  return bucket(a)-bucket(b)||(a.dueAt||0)-(b.dueAt||0)||(a.createdAt||0)-(b.createdAt||0);
 });
}
function start(tasks,all,now=Date.now()){return {ids:ordered(tasks,all,now).map(t=>t.id),decisions:Object.create(null),all,started:now}}
function decide(session,id,kind){if(!session||!session.ids.includes(id)||session.decisions[id])return false;session.decisions[id]=kind;return true}
function undo(session,id){if(!session||!Object.hasOwn(session.decisions,id))return false;delete session.decisions[id];return true}
function next(session,tasks){if(!session)return null;const lookup=new Map(tasks.filter(t=>t.status!=="done"&&t.alarmState!=="ringing").map(t=>[t.id,t]));return session.ids.map(id=>!session.decisions[id]&&lookup.get(id)).find(Boolean)||null}
function counts(session,tasks){const c={done:0,deleted:0,rescheduled:0,skipped:0,unavailable:0,reviewed:0,handled:0,total:session?.ids.length||0};if(!session)return c;const live=new Set(tasks.filter(t=>t.status!=="done"&&t.alarmState!=="ringing").map(t=>t.id));for(const id of session.ids){const state=session.decisions[id]||(!live.has(id)?"unavailable":"");if(state in c)c[state]++}c.handled=c.done+c.deleted+c.rescheduled;c.reviewed=c.handled+c.skipped+c.unavailable;return c}
const api={attention,ordered,start,decide,undo,next,counts};if(typeof module!=="undefined")module.exports=api;else root.MindCleanup=api
})(typeof window!=="undefined"?window:globalThis);
