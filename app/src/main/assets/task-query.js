// Read-only tools. All values and counts come from the current account's saved task snapshot.
(function(root){
"use strict";
const C=typeof module!=="undefined"?require("./conversation.js"):root.MindConversation;
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const enums={action:["count","list","next","overview","breakdown"],status:["open","done","all"],get category(){return ["all",...Object.keys(C.categories)]},priority:["all",...Object.keys(C.priorities)],date:["any","today","tomorrow","overdue","undated","week","future"]};
function validate(q){
 if(!q||typeof q!=="object"||Array.isArray(q))throw Error("Invalid query");
 const r={action:q.action,status:q.status||"open",category:q.category||"all",priority:q.priority||"all",date:q.date||"any",remindersOnly:q.remindersOnly===true};
 for(const [k,v]of Object.entries(enums))if(!v.includes(r[k]))throw Error("Invalid "+k);
 if(r.action==="breakdown")r.status="all";
 if(q.remindersOnly!==undefined&&typeof q.remindersOnly!=="boolean")throw Error("Invalid remindersOnly");
 return r;
}
const completedPattern=/(?:בוצע(?:ה|ו)?|שבוצעו|הושלמ(?:ה|ו)|השלמתי|עשיתי|סיימתי|שהסתיימו|הסתיימו|שסיימתי|סגורות|גמור(?:ות|ים))/;
const openPattern=/(?:פתוח(?:ות|ים|ה)?|ממתינות|מחכות|נשארו|בקנה|עוד לא|שלא (?:בוצע|סיימתי)|טרם)/;
const nounPattern=/(?:משימ[הות]|תזכור[תות]|בקנה|מחכות לי|ממתינות לי|מה עוד נשאר|מה יש לי היום|מה יש לי מחר|מה עליי לעשות|מה אני צריך לעשות|מה נותר לי|מה נשאר לי|מטלות)/;
function looksLikeTaskQuestion(raw){
 const t=P.normalize(raw);if(/(?:כמה|איזה)\s+משימות\s+(?:אפשר|ניתן|את יכולה|אתה יכול)/.test(t))return false;return /^(?:לא[ ,.!?]+|אז[ ,]+|רגע[ ,]+|ו)*(?:כמה|מה|אילו|איזה|האם יש|יש (?:לי|לנו)|תראה|תציג|תן לי|תני לי|סיכום|מתי)/.test(t)&&(nounPattern.test(t)||completedPattern.test(t)||openPattern.test(t));
}
function recognize(raw,previous=null){
 let t=P.normalize(raw).replace(/[?!.,]+$/,"").trim();
 if(/^(?:תזכיר(?:י)? לי|צור(?:י)? לי|הוסף|תוסיף(?:י)?|תקבע(?:י)?|שמור|תעיר|ליצור|להוסיף)/.test(t))return null;
 if(/^(?:יש לי|יש לנו)(?: בשבילך| עבורך)?\s+(?:\d{1,3}|[א-ת]+(?:\s+עשר(?:ה)?)?)\s+(?:משימות|תזכורות)(?:\s|[,:.!?]|$)/.test(t)&&!/[?]/.test(raw))return null;
 let old=null;try{if(previous)old=validate(previous)}catch{}
 const correction=/^(?:לא(?:[ ,.!?]+לא)*[ ,.!?]+|רגע[ ,.!?]+)/.test(t);
 t=t.replace(/^(?:(?:לא|רגע|אז|אוקיי|אבל)[ ,.!?]+)+/,"").replace(/^(?:אני (?:שואל|שואלת|מתכוון|מתכוונת)[: ,]+)?/,"").replace(/^ו(?=כמה|מה|איזה|אילו|האם)/,"");
 // A correction with no conjunction means the last request supersedes the preceding one.
 if(correction&&!/(?:וכמה|(?:^|\s)ו\s+כמה|וגם|לעומת|בנוסף|מצד שני)/.test(t)){
  const parts=t.split(/(?=כמה\s)/).filter(Boolean);if(parts.length>1)t=parts[parts.length-1].trim();
 }
 const explicit=nounPattern.test(t),shortStatus=openPattern.test(t)||completedPattern.test(t)||/יסתיימו/.test(t);
 const follow=!!old&&(/^(?:כמה|מה (?:עם|לגבי)|רק|הצג|תציג|תראה|וכמה|ומה)/.test(t)||/^(?:פתוחות|סגורות|בוצעו|הושלמו|הסתיימו|עתידיות|עבודה|לימודים|אישי|בית)$/.test(t));
 const isQuestion=/^(?:כמה|מה|איזה|אילו|האם יש|יש (?:לי|לנו)|תראה(?:י)? לי|תציג(?:י)? לי|הצג|הציגי|תן לי|תני לי|סיכום|מתי)/.test(t)||follow;
 if(/(?:כמה|איזה)\s+משימות\s+(?:אפשר|ניתן|את יכולה|אתה יכול)/.test(t))return null;
 if(!isQuestion||(!explicit&&!shortStatus&&!follow))return null;
 // Protect open drafts: a category/date alone is a follow-up only when a query context exists.
 if(follow&&!explicit&&!shortStatus&&!Object.entries(C.categories).some(([k,name])=>k.startsWith("custom:")&&t.includes(name))&&!/(?:עבודה|מקצועי|בית|משפחה|לימוד|אישי|פרטי|רעיו|החלמה|בריאות|דחו|חשוב|קריטי|היום|מחר|שבוע|באיחור|מועד|עתיד|כולן|הכל|הכול|סה"כ|בסך הכל|בסך הכול|תראה|תציג|הצג|פירוט|רשימה)/.test(t))return null;
 const next=/(?:הבא[הות]?|הקרוב[הות]?|הבא בתור)/.test(t);
 const negatedCompletion=/(?:לא|טרם|עוד לא|שלא)\s+(?:בוצע[הו]?|הסתיימו|סיימתי|הושלמו)/.test(t);
 const opened=openPattern.test(t)||negatedCompletion;
 const completed=completedPattern.test(t)&&!negatedCompletion;
 // In this common speech-recognition wording "יסתיימו" contrasts with "פתוחות"; present actual statuses.
 const split=(opened&&(completed||/יסתיימו/.test(t)))||/פילוח|חלוקה לפי סטטוס|מצב המשימות|כמה (?:מכל|בסך הכל|בסך הכול)|כל המשימות כולל/.test(t);
 const count=/^כמה/.test(t),summary=/^(?:סיכום|מה המצב)/.test(t);
 const all=/(?:כל המשימות|כולן|הכל|הכול|סה"כ|בסך הכל|בסך הכול)/.test(t)&&!opened&&!completed;
 const inherit=follow&&!explicit&&!all;
 const status=split||all?"all":completed?"done":opened?"open":inherit?old.status:"open";
 if(/יסתיימו/.test(t)&&!opened&&!completed)return {unsupported:"האם התכוונת למשימות שכבר סומנו כבוצעו, או למשימות שמתוכננות לעתיד? כתוב ״בוצעו״ או ״עתידיות״."};
 if(completed&&/(?:היום|מחר|השבוע|אתמול)/.test(t)&&!/(?:מועד|מתוכננ)/.test(t))return {unsupported:"אפשר לספור משימות שבוצעו, אבל כרגע אין נתון נפרד של תאריך הביצוע. אוכל לספור את כולן או להציג לפי מועד המשימה."};
 let category=inherit?old.category:"all";
 const cats={work:/עבודה|מקצועי/,home:/בית ומשפחה|משפחה|בית/,study:/לימודים|לימוד/,recovery:/החלמה|בריאות/,personal:/אישי|אישית|פרטי/,idea:/רעיונות/,other:/קטגוריית אחר|קטגוריה אחר|כללי/};
 for(const [k,re]of Object.entries(cats))if(C.categories[k]&&re.test(t)){category=k;break}
 const custom=Object.entries(C.categories).filter(([key,name])=>key.startsWith("custom:")&&t.includes(name)).sort((a,b)=>b[1].length-a[1].length);
 if(custom.length)category=custom[0][0];
 const priority=/לא קריטי/.test(t)?"low":/חשוב.*לא דחו/.test(t)?"important":/דחו[ףפות]|דחיפות/.test(t)?"urgent":/חשוב/.test(t)?"important":inherit?old.priority:"all";
 const date=/באיחור|עבר זמנ|מועד.*עבר|פג תוקף/.test(t)?"overdue":/ללא מועד|בלי מועד|בלי תאריך/.test(t)?"undated":/מחר/.test(t)?"tomorrow":/היום/.test(t)?"today":/השבוע|שבוע הקרוב/.test(t)?"week":/עתידי(?:ות|ים)?|בעתיד|שעוד צפוי/.test(t)?"future":inherit?old.date:"any";
 if(inherit&&completed&&date!=="any"&&!/(?:מועד|מתוכננ)/.test(t))return {unsupported:"אתה שואל על משימות שבוצעו בתקופה הזו? כרגע נשמר מועד התזכורת, לא תאריך הביצוע. אוכל להציג את סך המשימות שבוצעו."};
 if(date==="any"&&/אתמול|בחודש|חודש הבא|בשנה|שנה הבאה|בעוד|\d{1,2}[./]\d{1,2}/.test(t))return {unsupported:"כדי לסנן לפי מועד, שאל על היום, מחר, השבוע הקרוב, משימות באיחור או ללא מועד."};
 const listRequested=/^(?:תראה|תציג|הצג|איזה|אילו)|רשימה|פירוט/.test(t);
 const action=next?"next":split||all&&count?"breakdown":count?"count":summary?"overview":listRequested?"list":inherit?(old.action==="breakdown"&&status!=="all"?"count":old.action):"list";
 return validate({action,status:action==="breakdown"?"all":status,category,priority,date,remindersOnly:inherit?old.remindersOnly:!/(?:משימ[הות]|בקנה|מטלות)/.test(t)&&/תזכור[תות]/.test(t)});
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
  if(q.date==="future")return at!==null&&at>=n;
  if(q.date==="today")return at!==null&&at>=+start&&at<+tom;
  if(q.date==="tomorrow")return at!==null&&at>=+tom&&at<+tomorrowEnd;
  if(q.date==="week")return at!==null&&at>=+start&&at<+week;return true
 };
 const relevant=tasks.filter(match).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.createdAt-b.createdAt);
 const filters=[q.category!=="all"?C.categories[q.category]:"",q.priority!=="all"?C.priorities[q.priority]:"", {today:"היום",tomorrow:"מחר",overdue:"באיחור",undated:"ללא מועד",week:"בשבעת הימים הקרובים",future:"עם מועד עתידי"}[q.date]||""].filter(Boolean);
 const label=(q.remindersOnly?"תזכורות":"משימות")+(q.status==="done"?" שבוצעו":q.status==="open"?" פתוחות":"")+(filters.length?" ("+filters.join(" · ")+")":"");
 if(q.action==="next"){const next=relevant.find(t=>t.dueAt!=null&&t.dueAt>=n);return next?"המשימה הבאה: "+next.title+"\n"+dueLabel(next)+(next.details?"\n"+next.details:""):"אין כרגע משימה עתידית מתאימה. "+relevant.filter(t=>t.dueAt!=null&&t.dueAt<n).length+" באיחור."}
 if(q.action==="breakdown"||q.status==="all"&&(q.action==="count"||q.action==="overview")){
  const open=relevant.filter(t=>t.status!=="done"),done=relevant.length-open.length,overdue=open.filter(t=>t.dueAt!=null&&t.dueAt<n).length;
  return "לפי הרשימה המעודכנת"+(filters.length?" ("+filters.join(" · ")+")":"")+":\nפתוחות: "+open.length+"\nבוצעו: "+done+"\nסה״כ: "+relevant.length+(q.date==="any"?"\nמתוך הפתוחות, "+overdue+" באיחור. משימה שעבר זמנה אינה נחשבת אוטומטית לבוצעה.":"");
 }
 if(q.action==="count"||q.action==="overview"){
  let msg="יש לך "+relevant.length+" "+label+".";
  if(q.status==="done")msg+=" אלו משימות שסומנו כבוצעו.";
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
const api={validate,recognize,answer,looksLikeTaskQuestion};if(typeof module!=="undefined")module.exports=api;else root.MindTaskQuery=api;
})(typeof window!=="undefined"?window:globalThis);
