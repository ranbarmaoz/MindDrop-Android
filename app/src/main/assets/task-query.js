// Read-only tools. All values and counts come from the current account's saved task snapshot.
(function(root){
"use strict";
const C=typeof module!=="undefined"?require("./conversation.js"):root.MindConversation;
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const enums={action:["count","list","next","overview"],status:["open","done","all"],category:["all",...Object.keys(C.categories)],priority:["all",...Object.keys(C.priorities)],date:["any","today","tomorrow","overdue","undated","week"]};
function validate(q){
 if(!q||typeof q!=="object"||Array.isArray(q))throw Error("Invalid query");
 const r={action:q.action,status:q.status||"open",category:q.category||"all",priority:q.priority||"all",date:q.date||"any",remindersOnly:q.remindersOnly===true};
 for(const [k,v]of Object.entries(enums))if(!v.includes(r[k]))throw Error("Invalid "+k);
 if(q.remindersOnly!==undefined&&typeof q.remindersOnly!=="boolean")throw Error("Invalid remindersOnly");
 return r;
}
function recognize(raw){
 const t=P.normalize(raw).replace(/[?!.,]+$/,"").trim();
 if(/^(?:תזכיר(?:י)? לי|צור(?:י)? לי|הוסף|תוסיף(?:י)?|תקבע(?:י)?|שמור|תעיר|ליצור|להוסיף)/.test(t))return null;
 // "יש לי כמה משימות" is a batch declaration, not a request to read tasks.
 if(/^(?:יש לי|יש לנו)(?: בשבילך| עבורך)?\s+(?:\d{1,3}|[א-ת]+(?:\s+עשר(?:ה)?)?)\s+(?:משימות|תזכורות)(?:\s|[,:.!?]|$)/.test(t)&&!/[?]/.test(raw))return null;
 const isQuestion=/^(?:כמה|מה|איזה|אילו|האם יש|יש (?:לי|לנו)|תראה(?:י)? לי|תציג(?:י)? לי|הצג|הציגי|תן לי|תני לי|סיכום|מתי)/.test(t);
 if(/(?:כמה|איזה)\s+משימות\s+(?:אפשר|ניתן|את יכולה|אתה יכול)/.test(t))return null;
 if(!isQuestion||!/(?:משימ[הות]|תזכור[תות]|בקנה|מחכות לי|ממתינות לי|מה עוד נשאר|מה יש לי היום|מה יש לי מחר|מה עליי לעשות|מה אני צריך לעשות|מה נותר לי|מה נשאר לי)/.test(t))return null;
 const next=/(?:הבא[הות]?|הקרוב[הות]?|הבא בתור)/.test(t),completed=/(?:בוצע[הו]?|השלמתי|עשיתי|סיימתי|סגורות)/.test(t);
 const count=/^כמה/.test(t),summary=/^(?:סיכום|מה המצב)/.test(t);
 const status=completed?"done":/(?:כולל משימות שבוצעו|כל המשימות כולל)/.test(t)?"all":"open";
 // We do not have a dedicated completedAt field, only dueAt. Avoid misrepresenting due dates as completion dates.
 if(completed&&/(?:היום|מחר|השבוע|אתמול)/.test(t)&&!/(?:מועד|מתוכננ)/.test(t))return {unsupported:"אפשר לספור משימות שבוצעו, אבל כרגע אין נתון נפרד של תאריך הביצוע. אוכל לספור את כולן או להציג לפי מועד המשימה."};
 let category="all";
 const cats={work:/עבודה|מקצועי/,home:/בית ומשפחה|משפחה|בית/,study:/לימודים|לימוד/,recovery:/החלמה|בריאות/,personal:/אישי|אישית|פרטי/,idea:/רעיונות/,other:/קטגוריית אחר|קטגוריה אחר/};
 for(const [k,re]of Object.entries(cats))if(re.test(t)){category=k;break}
 const priority=/לא קריטי/.test(t)?"low":/חשוב.*לא דחו/.test(t)?"important":/דחו[ףפות]|דחיפות/.test(t)?"urgent":/חשוב/.test(t)?"important":"all";
 const date=/באיחור|עבר זמנ|מועד.*עבר|פג תוקף/.test(t)?"overdue":/ללא מועד|בלי מועד|בלי תאריך/.test(t)?"undated":/מחר/.test(t)?"tomorrow":/היום/.test(t)?"today":/השבוע|שבוע הקרוב/.test(t)?"week":"any";
 // A query with a date we cannot interpret should ask instead of silently returning everything.
 if(date==="any"&&/אתמול|בחודש|חודש הבא|בשנה|שנה הבאה|בעוד|\d{1,2}[./]\d{1,2}/.test(t))return {unsupported:"כדי לסנן לפי מועד, שאל על היום, מחר, השבוע הקרוב, משימות באיחור או ללא מועד."};
 return validate({action:next?"next":count?"count":summary?"overview":"list",status,category,priority,date,remindersOnly:!/(?:משימ[הות]|בקנה)/.test(t)&&/תזכור[תות]/.test(t)});
}
function day(t){const d=new Date(t);d.setHours(0,0,0,0);return d}
function dueLabel(t){return t.dueAt?new Date(t.dueAt).toLocaleString("he-IL",{weekday:"short",day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}):"ללא מועד"}
function answer(raw,tasks,now=new Date()){
 if(raw.unsupported)return raw.unsupported;
 const q=validate(raw),n=now.getTime(),start=day(now),tom=new Date(start),week=new Date(start);tom.setDate(tom.getDate()+1);week.setDate(week.getDate()+7);
 const tomorrowEnd=new Date(tom);tomorrowEnd.setDate(tomorrowEnd.getDate()+1);
 const match=t=>{const at=t.dueAt==null?null:Number(t.dueAt);
  if(q.status!=="all"&&(q.status==="done"?t.status!=="done":t.status==="done"))return false;
  if(q.category!=="all"&&q.category!==t.category||q.priority!=="all"&&q.priority!==t.priority||q.remindersOnly&&!t.remind)return false;
  if(q.date==="overdue")return at!==null&&at<n&&t.status!=="done";
  if(q.date==="undated")return at===null;
  if(q.date==="today")return at!==null&&at>=+start&&at<+tom;
  if(q.date==="tomorrow")return at!==null&&at>=+tom&&at<+tomorrowEnd;
  if(q.date==="week")return at!==null&&at>=+start&&at<+week;return true
 };
 const relevant=tasks.filter(match).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.createdAt-b.createdAt);
 const filters=[q.category!=="all"?C.categories[q.category]:"",q.priority!=="all"?C.priorities[q.priority]:"", {today:"היום",tomorrow:"מחר",overdue:"באיחור",undated:"ללא מועד",week:"בשבעת הימים הקרובים"}[q.date]||""].filter(Boolean);
 const label=(q.remindersOnly?"תזכורות":"משימות")+(q.status==="done"?" שבוצעו":q.status==="open"?" פתוחות":"")+(filters.length?" ("+filters.join(" · ")+")":"");
 if(q.action==="next"){const next=relevant.find(t=>t.dueAt!=null&&t.dueAt>=n);return next?"המשימה הבאה: "+next.title+"\n"+dueLabel(next)+(next.details?"\n"+next.details:""):"אין כרגע משימה עתידית מתאימה. "+relevant.filter(t=>t.dueAt!=null&&t.dueAt<n).length+" באיחור."}
 if(q.action==="count"||q.action==="overview"){
  let msg="יש לך "+relevant.length+" "+label+".";
  if(q.status==="open"&&q.date==="any"){
   const overdue=relevant.filter(t=>t.dueAt!=null&&t.dueAt<n).length,undated=relevant.filter(t=>t.dueAt==null).length;
   msg+="\n"+overdue+" באיחור · "+undated+" ללא מועד · "+(relevant.length-overdue-undated)+" עם מועד עתידי.";
  }
  if(q.action==="overview"&&relevant.length)msg+="\n"+Object.entries(C.categories).map(([k,v])=>[v,relevant.filter(t=>t.category===k).length]).filter(([,c])=>c).map(([v,c])=>v+": "+c).join(" · ");
  return msg;
 }
 if(!relevant.length)return "לא מצאתי "+label+".";
 return "מצאתי "+relevant.length+" "+label+":\n"+relevant.slice(0,12).map((t,i)=>(i+1)+". "+t.title+" - "+dueLabel(t)).join("\n")+(relevant.length>12?"\nועוד "+(relevant.length-12)+" משימות. את כולן אפשר לראות בציר הזמן.":"");
}
const api={validate,recognize,answer};if(typeof module!=="undefined")module.exports=api;else root.MindTaskQuery=api;
})(typeof window!=="undefined"?window:globalThis);
