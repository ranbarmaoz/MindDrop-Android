// Local, deterministic conversation state machine: collect, clarify, review, commit.
// No database writes or alarm scheduling occur in this module.
(function(root){
"use strict";
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const MAX=50;
const yes=/^(?:כן|אישור|אשר|אשרי|מאשר|מאשרת|אישור ושמירה|אשר הכל|אשר הכול|כן,? שמור(?: הכל| הכול)?|שמור את כולן)$/;
const cancel=/^(?:בטל|בטלי|ביטול|עזוב|עזבי|בטל הכל|בטל הכול)$/;
const finish=/^(?:סיימתי|זה הכל|זה הכול|אלו כל המשימות|אלה כל המשימות|זהו)$/;
const detailsAll=/^(?:השתמש(?:י)? בכותרות כפירוט|הכותרות מספיקות|אין פירוט נוסף לכולן|אין פירוט נוסף לכל המשימות)$/;
const question=/^(?:מה|איך|למה|מדוע|מתי|איפה|האם|איזה|מי|כמה|אפשר|אני יכול|את יכולה|אתה יכול)(?:\s|$)/;
// Classification is a user decision, not just a keyword guess. Parser defaults are suggestions.
const categories={work:"עבודה",home:"בית ומשפחה",study:"לימודים",recovery:"החלמה",personal:"אישי",idea:"רעיונות",other:"אחר"};
const priorities={urgent:"דחוף וחשוב",important:"חשוב אבל לא דחוף",low:"לא קריטי"};
const aliases={work:"עבודה|מקצועי|מקצועית",home:"בית ומשפחה|משפחה|בית",study:"לימודים|לימוד",recovery:"החלמה|בריאות",personal:"אישי|אישית|חיים אישיים|פרטי|פרטית",idea:"רעיונות|רעיון",other:"כללי|אחר|אחרת"};
function improvise(raw){return /^תאלתר(?:י)?\s*[,;:]\s*/u.test(raw.trim())|| /(?:^|[\s,;.!?:])תאלתר(?:י)?(?:\s+(?:לכולן|לכולם|לכל המשימות|לגבי הסיווג))?[.!?\s]*$/u.test(raw.trim())}
function stripImprovise(raw){return raw.trim().replace(/^תאלתר(?:י)?\s*[,;:]\s*/u,"").replace(/(?:^|[\s,;.!?:])תאלתר(?:י)?(?:\s+(?:לכולן|לכולם|לכל המשימות|לגבי הסיווג))?[.!?\s]*$/u,"").trim()}
function allMeta(raw){return /(?:לכולן|לכולם|לכל המשימות|כל המשימות הן|קטגוריה משותפת|עדיפות משותפת)/.test(raw)}
function metadata(raw,answer=false){
 let t=P.normalize(raw).replace(/[״"]/g,"").trim(),category=null,priority=null;
 const values=[];
 for(const [key,name]of Object.entries(categories)){
  const a=aliases[key]||name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const contextual=new RegExp("(?:קטגוריה(?: משותפת)?\\s*[:=-]?\\s*|סיווג\\s*[:=-]?\\s*|קשור(?:ה)?\\s+ל|שייך(?:ת)?\\s+ל|זה\\s+(?:ל|ב)?|משימ(?:ת|ות)\\s+)(?:"+a+")(?=\\s|[,;.!?]|$)");
  const direct=new RegExp("(?:^|[,;:]\\s*|(?:^|\\s)לכולן\\s*[:=-]?\\s*|(?:^|\\s)לכל המשימות\\s*[:=-]?\\s*)(?:"+a+")(?=\\s*(?:[,;.!?]|$)|\\s+(?:דחוף|חשוב|לא קריטי|עדיפות))");
  if(contextual.test(t)||(answer&&direct.test(t)))values.push(key)
 }
 if(values.length===1)category=values[0];
 if(/חשוב(?:ה)?\s+(?:(?:אבל|אך)\s+לא|ולא|לא)\s+דחו[ףפה]/.test(t))priority="important";
 else if(/(?:^|\s|[,;:])לא\s+קריטי(?:ת)?(?:\s|[,;.!?]|$)/.test(t))priority="low";
 else if(/(?:^|\s|[,;:])דחו[ףפה](?:\s+ו?חשוב(?:ה)?)?(?:\s|[,;.!?]|$)/.test(t)&&!/(?:לא|אינו)\s+דחו[ףפה]/.test(t))priority="urgent";
 else if(answer&&/^(?:עדיפות\s*[:=-]?\s*)?חשוב(?:ה)?[.!?]?$/.test(t))priority="important";
 return {category,priority};
}
function sosFlag(raw){return /(?:^|[\s,;:])SOS(?:[\s,;:.!?]|$)/i.test(raw)}
function stripSos(raw){return raw.replace(/(?:^|[\s,;:])SOS(?=[\s,;:.!?]|$)/gi," ").trim()}
function annotate(e,raw,answer=false){if(sosFlag(raw))e.sos=true;e.meta=e.meta||{};const m=metadata(raw,answer);for(const k of ["category","priority"])if(m[k])e.meta[k]=m[k];if(improvise(raw))e.meta.improvise=true;return e}
function metadataIndex(s){return s.items.findIndex(e=>e.task&&(!e.meta?.category||!e.meta?.priority))}
function prepareMetadata(s){
 for(const e of s.items){e.meta=e.meta||{};if(!e.task)continue;
   if(e.meta.improvise||s.improvise){e.meta.category=e.meta.category||(categories[e.task.category]?e.task.category:"other");e.meta.priority=e.meta.priority||e.task.priority||"low";}
   if(e.meta.category)e.task.category=e.meta.category;if(e.meta.priority)e.task.priority=e.meta.priority;if(e.sos)e.task.sos=true;
 }
}
function metadataQuestion(s,i){const e=s.items[i],intro=(s.items.length>1?"משימה "+(i+1)+" מתוך "+s.items.length+" - ":"")+"״"+e.task.title+"״: ";
 return intro+(!e.meta?.category&&!e.meta?.priority?"לאיזו קטגוריה היא שייכת, ומה העדיפות שלה?":
 !e.meta?.category?"לאיזו קטגוריה היא שייכת?":"מה העדיפות שלה?")+(s.items.length>1?" אפשר גם לקבוע סיווג משותף לכל המשימות.":"")+" אם תרצה שאחליט בשבילך, כתוב ״תאלתר״."}

function state(expected=null,collecting=false,shared=""){return {type:"session",expected,collecting,shared,items:[],editing:null,phase:"collect",countMismatch:false}}
function migrate(p){if(!p)return null;if(p.type==="session")return JSON.parse(JSON.stringify(p));return {...state(1,false),items:[{raw:p.title||"",pending:p}]}}
function result(s,text){return {kind:"reply",pending:s,text}}
function capture(items,now=new Date()){
 if(!Array.isArray(items)||!items.length||items.length>MAX||items.some(e=>!e.task?.remind||!Number.isFinite(e.task.dueAt)))return result(null,"לא ניתן לקבוע תזכורת בלי מועד תקין וצלצול.");
 const s=state(items.length,false);s.phase="captureChoice";s.requireAlarm=true;s.batch=items.length>1;
 s.items=items.map(e=>({...e,task:{...e.task,remind:true},meta:{...e.meta}}));
 const dateText=items.length===1?" ל"+P.formatDate(new Date(items[0].task.dueAt)):"";
 return result(s,"זיהיתי "+items.length+" "+(items.length===1?"משימה":"משימות")+dateText+". איך תרצה לשמור?");
}
function captureDecision(s,text,now){
 if(/^(?:שמירה מהירה|תזכורת מהירה|שמור מהר|שמור מיד)$/.test(text)){
  if(s.items.some(e=>!e.task?.remind||!Number.isFinite(e.task.dueAt)||e.task.dueAt<=+now))return result(s,"אחד המועדים כבר עבר או אינו תקין. ערוך אותו לפני שמירה כדי שלכל משימה יהיה צלצול עתידי.");
  return {kind:"commit",fastCapture:true,pending:s,items:s.items.map(e=>({task:e.task,tentative:false}))};
 }
 if(/^(?:מיון והתאמה|מיון|מיין והתאם|סיווג מפורט)$/.test(text)){
  for(const e of s.items){const t=e.task;if(!t)continue;const guess=P.classify(t.title+" "+t.details,true);t.category=e.meta?.category||guess.category;t.priority=e.meta?.priority||guess.priority;}
  return next(s,now,"נעבור על הסיווגים והפרטים. ");
 }
 return result(s,"בחר ״שמירה מהירה״ או ״מיון והתאמה״. עדיין לא נשמר דבר.");
}
function parseList(raw,now){
 const lines=raw.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const numbered=lines.map((line,i)=>({line,i,m:line.match(/^(\d{1,2})[.)]\s+(.+)$/)})).filter(v=>v.m);
 let lead=numbered.length?lines.slice(0,numbered[0].i).join(" "):lines[0]||"";
 const normalized=P.normalize(lead);
 const decl=normalized.match(/(?:^|\s)(?:יש לי(?: בשבילך)?|יש לי עבורך|אני רוצה(?: לתת לך| להגדיר| ליצור| להוסיף)?|צור(?:י)? לי|תיצור(?:י)? לי|הגדר(?:י)? לי|תקבע(?:י)? לי|הוסף|הוסיפי|תוסיף(?:י)? לי|תעשה(?:י)? לי|תזכיר(?:י)? לי)\s+((?:\d{1,3}|[א-ת]+(?:\s+עשר(?:ה)?)?|מספר))\s+(?:תזכורות|משימות)(?:\s|[,:.!?]|$)/);
 const header=/^(?:(?:\d{1,2})\s+)?(?:משימות|תזכורות)(?:\s|:|$)/.test(normalized)&&lines.length>1;
 const bullets=lines.every(l=>/^[-•]\s+/.test(l));
 const plain=lines.length>1&&lines.every(l=>/^(?:ל[א-ת]+|תזכיר(?:י)? לי|תזכורת|\d{1,2}:\d{2}|SOS\s+ל[א-ת]+)(?:\s|$)/i.test(l));
 if(!numbered.length&&!decl&&!header&&!(bullets&&lines.length>1)&&!plain){
  const commands=raw.split(/(?:\r?\n|;\s*|,\s*|\s+ו)(?=תזכיר(?:י)? לי\s)/).map(x=>x.trim()).filter(Boolean);
  if(commands.length>1)return {expected:commands.length,items:commands,shared:"",collecting:false,warnings:[]};
  return null;
 }
 let expected=decl?P.number(decl[1]):numbered.length||null;
 if(decl&&/כמה|מספר|הרבה/.test(decl[1]))expected=null;
 if(!Number.isFinite(expected))expected=null;
 if(expected!==null&&(expected<1||expected>MAX))return {error:"אפשר להגדיר בין 1 ל-"+MAX+" משימות בקבוצה. כתוב לי מספר קטן יותר."};
 const date=P.findDate(normalized,now);
 let shared="",warnings=[];
 if(date?.invalid)return {error:"התאריך המשותף אינו תקין. כתוב את הרשימה עם תאריך תקין."};
 if(date?.date){
  const d=date.date,names=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
  const weekday=normalized.match(/יום\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/);
  if(weekday&&names[d.getDay()]!==weekday[1])return {error:"יום השבוע והתאריך שכתבת אינם תואמים. כתוב את הרשימה עם המועד הנכון."};
  shared=[String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join(".");
 }else if(date?.relative)shared=date.match;
 // Only extract individual numbered lines. Any other text stays visible for review.
 let items=numbered.map(v=>v.m[2]);
 if(numbered.length){
  const nums=numbered.map(v=>Number(v.m[1]));
  if(nums.some((n,i)=>n!==i+1))warnings.push("המספור ברשימה אינו רציף. בדוק שלא חסרה משימה.");
  const unnumbered=lines.slice(numbered[0].i).filter(l=>!/^\d{1,2}[.)]\s+/.test(l));
  // A trailing instruction such as the time format is not a separate reminder.
  if(unnumbered.some(l=>!/^(?:כל השעות|יש ליצור|הפעל|נא להפעיל|חשוב שכל|שתי התזכורות)/.test(l)))warnings.push("יש טקסט נוסף מחוץ לרשימה; בדוק שהכנסתי את כל המשימות הדרושות.");
 }else if(decl||header){
  // A colon only introduces tasks when it follows the header, not a clock such as 10:00.
  const colon=lines[0].match(/:\s*(?!\d)(.*)$/);
  if(lines.length>1)items=[...(colon?.[1]?.trim()?[colon[1].trim()]:[]),...lines.slice(1)];
  else if(colon?.[1])items=colon[1].split(/;\s*/).map(x=>x.trim()).filter(Boolean);
 }else if(bullets||plain){items=lines;shared="";}
 items=items.map(x=>x.replace(/^[-•]\s+/,"").trim()).filter(Boolean);
 if(!decl&&expected===null)expected=items.length;
 if(decl&&expected===null&&items.length)expected=items.length;
 if(items.length>MAX)return {error:"הרשימה כוללת יותר מ-"+MAX+" פריטים. חלק אותה לכמה קבוצות."};
 const meta=metadata(lead,true);
 const groupCategory=Object.entries(categories).find(([k,v])=>new RegExp("(?:הכל|הכול|כולם|כולן)\\s+(?:ל|ב)?"+v.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?:\\s|[,;:]|$)").test(P.normalize(lead)));
 if(groupCategory)meta.category=groupCategory[0];
 const sharedNoAlarm=/(?:בלי|ללא)\s+(?:צלצולים?|תזכורות?|שעון מעורר)/.test(lead);
 return {expected,items,shared,meta,sharedNoAlarm,sharedSos:sosFlag(lead),collecting:expected===null||items.length<expected,warnings};
}
function makeEntry(raw,now,shared,batch){
 let input=stripSos(stripImprovise(raw)).replace(/(?:בלי|ללא)\s+צלצולים?/g,"בלי תזכורת");
 if(shared&&!P.findDate(P.normalize(input),now))input=shared+" "+input;
 if(batch)input="תזכיר לי "+input.replace(/^תזכיר(?:י)? לי\s*/,"");
 const p=P.parse(input,now);
 if(p.kind==="task")return annotate({raw,task:p.task,tentative:p.tentative},raw);
 if(p.kind==="ask"){
   const d=P.findDate(P.normalize(input),now),t=P.findTime(P.normalize(input));let past=false;
   if(d?.date&&t&&!t.invalid){const at=new Date(d.date);at.setHours(t.h,t.min,0,0);past=at<=now&&!d.weekday;}
   return annotate({raw,pending:p.pending,question:(past?"המועד שכתבת כבר עבר. ":"")+p.question,past,invalid:!!(d?.invalid||t?.invalid)},raw);
 }
 // Preserve an unrecognized item; never silently drop it from the count.
 return {raw,pending:{title:"",details:"",needsTitle:true,needsDate:true,needsTime:true,needsDetails:true},question:"לא הבנתי את הפריט. כתוב את הכותרת, המועד והפירוט שלו."};
}
function isBatch(s){return !!s&&(s.batch===true||s.expected>1||s.items.length>1||s.collecting)}
function applyBatchDefaults(s,now){
 if(!isBatch(s))return;
 for(const e of s.items){
  if(e.pending?.title&&!e.pending.needsTitle&&e.pending.needsDetails){e.pending.details=e.pending.title;e.pending.needsDetails=false;e.autoDetails=true;
   // Never reinterpret the title or invent a time; retain validated temporal fields.
   if(!e.pending.needsDate&&!e.pending.needsTime&&!e.invalid){
    const r=P.parse("כן",now,e.pending);if(r.kind==="task"){e.task=r.task;e.tentative=r.tentative;delete e.pending;delete e.question;}
   }
  }
  const t=e.task||e.pending;if(!t)continue;e.meta=e.meta||{};
  if(!e.meta.category){const name=Object.entries(categories).find(([k,v])=>k!=="other"&&v.length>1&&(t.title||"").includes(v));e.meta.category=name?.[0]||(categories[t.category]?t.category:"other");e.autoCategory=true;}
  if(!e.meta.priority){e.meta.priority=t.priority||"low";e.autoPriority=true;}
  t.category=e.meta.category;t.priority=e.meta.priority;e.sos=e.sos??!!t.sos;t.sos=!!e.sos;
 }
}
function batchResolve(s,now,command){
 let count=0;
 for(const e of s.items){
  if(e.task||!e.pending?.title||e.pending.needsTitle||e.invalid)continue;
  const p=e.pending;
  if(command==="noAlarm"){const r=P.parse("בלי תזכורת",now,p);if(r.kind==="task"){e.task=r.task;e.tentative=r.tentative;delete e.pending;delete e.question;delete e.past;count++}}
  else if(p.date&&!p.needsDate&&p.needsTime&&!e.past){const r=P.parse("לא משנה",now,p);if(r.kind==="task"){e.task=r.task;e.tentative=true;delete e.pending;delete e.question;count++}}
 }
 return next(s,now,count?"עודכנו "+count+" משימות. ":"לא נמצא מועד מתאים לעדכון אוטומטי. ");
}
function editBatch(s,index,fields,now=new Date()){
 s=migrate(s);if(!s||(!isBatch(s)&&!s.requireAlarm)||s.collecting||s.phase==="count"||!s.items[index])return result(s,"לא ניתן לערוך את הטיוטה כרגע.");
 const title=String(fields.title||"").trim(),details=String(fields.details||"").trim()||title;
 const dueAt=fields.dueAt==null?null:Number(fields.dueAt),remind=s.requireAlarm||!!fields.remind;
 if(!title||title.length>1000||details.length>2000||!categories[fields.category]||!priorities[fields.priority]||(dueAt!==null&&!Number.isFinite(dueAt))||(remind&&(!dueAt||dueAt<=+now)))throw Error("יש לבחור כותרת ומועד עתידי לצלצול.");
 s.items[index]={raw:title,task:{title,details,category:fields.category,priority:fields.priority,dueAt,remind,status:"open",sos:!!fields.sos},sos:!!fields.sos,meta:{category:fields.category,priority:fields.priority},autoDetails:!String(fields.details||"").trim()};
 if(s.phase==="captureChoice")return result(s,"הטיוטה עודכנה. בחר איך לשמור.");
 return next(s,now,"הטיוטה עודכנה. ");
}
function firstIncomplete(s){return s.items.findIndex(e=>!e.task)}
function expire(s,now){
 for(const e of s.items){if(e.task?.remind&&e.task.dueAt<=now.getTime()){const t=e.task;e.pending={title:t.title,details:t.details,category:t.category,priority:t.priority,needsDate:true,needsTime:true,needsDetails:false,needsTitle:false};e.question="המועד עבר. באיזה תאריך ושעה להזכיר במקום?";e.past=true;delete e.task;delete e.tentative;}}
}
function next(s,now,prefix=""){
 if(s.requireAlarm){
  for(const e of s.items)if(e.task&&!e.task.remind){const t=e.task;e.pending={title:t.title,details:t.details,category:t.category,priority:t.priority,needsDate:true,needsTime:true,needsTitle:false,needsDetails:false};e.question="בחר מועד עתידי לצלצול.";delete e.task;delete e.tentative;}
 }
 expire(s,now);
 const count=s.items.length;
 const warnings=s.warnings?.length?" "+s.warnings.join(" "):"";
 if(s.collecting){
  s.phase="collect";
  return result(s,prefix+(s.expected!==null?"קיבלתי "+count+" מתוך "+s.expected+" משימות.":"קיבלתי "+count+" משימות.")+(s.expected!==null?" כתוב את המשימות הנותרות.":" אפשר להמשיך לשלוח משימות או לכתוב ״סיימתי״.")+warnings);
 }
 if(!count)return result(null,"לא קיבלתי משימות. כתוב לי מה תרצה שאזכיר לך.");
 if(s.expected!==null&&s.expected!==count){s.countMismatch=true;s.phase="count";return result(s,prefix+"ביקשת "+s.expected+" משימות, אבל זיהיתי "+count+". אפשר להשלים את החסרות או לאשר את המספר שזיהיתי."+warnings);}
 s.countMismatch=false;
 applyBatchDefaults(s,now);
 const idx=firstIncomplete(s);
 if(isBatch(s)&&idx>=0){s.phase="batch";const missing=s.items.filter(e=>!e.task),past=missing.filter(e=>e.past).length;
  return result(s,prefix+"זיהיתי "+count+" משימות. ל-"+missing.length+" חסר מועד או פרט חיוני."+ (past?" "+past+" מועדים כבר עברו.":"")+" אפשר להשלים את החסרות יחד או לערוך כל משימה. עדיין לא נשמר דבר."+warnings);
 }
 if(idx>=0){s.phase="clarify";const e=s.items[idx];return result(s,prefix+(count>1?"משימה "+(idx+1)+" מתוך "+count+" - ":"")+(e.question||"מה המועד והפירוט של המשימה?")+warnings);}
 prepareMetadata(s);const mi=metadataIndex(s);
 if(mi>=0){s.phase="classify";return result(s,prefix+metadataQuestion(s,mi)+warnings)}
 s.phase="review";return result(s,prefix+(count===1?"הבנתי את המשימה והפרטים שלה.":"הבנתי "+count+" משימות נפרדות, עם המועדים והפרטים שלהן.")+" בדוק את הסיכום ואשר לשמור. עדיין לא נקבעו תזכורות."+warnings);
}
function advance(raw,now=new Date(),pending=null){
 const text=P.normalize(raw).replace(/[.!?]+$/,"").trim();let s=migrate(pending);
 if(!text)return result(s,"מה תרצה שאזכיר לך?");
 if(cancel.test(text))return result(null,s?"ביטלתי את הטיוטה. לא נשמרו משימות חדשות.":"אין טיוטה פתוחה לביטול.");
 if(s?.phase==="captureChoice")return captureDecision(s,text,now);
 if(s?.requireAlarm&&/(?:בלי|ללא)\s+(?:צלצולים?|תזכורות?|מועד|שעון מעורר|שעה)|רק משימה/.test(text))return result(s,"במסלול הזה כל המשימות חייבות צלצול. בחר מועד עתידי או בטל את הטיוטה.");
 if(/(?:אפשר|יכול|יכולה|ניתן|איך).*(?:כמה|מספר|יותר מתזכורת אחת|הרבה|מספר רב של).*(?:תזכורות|משימות)/.test(text))return result(s,"כן. אפשר לכתוב לי כמה תזכורות בהודעה אחת, למשל רשימה ממוספרת, או לומר כמה משימות יש ולשלוח אחת אחרי השנייה. אציג סיכום לפני שמירה.");
 const chat=P.greeting(text);if(chat)return result(s,chat);
 if(s&&improvise(raw)&&!stripImprovise(raw)){s.improvise=true;return next(s,now,"אציע קטגוריה ועדיפות בעצמי. ");}

 if(!s){
  const list=parseList(stripImprovise(raw),now);
  if(list?.error)return result(null,list.error);
  if(list){
   s=state(list.expected,list.collecting,list.shared);s.batch=true;s.warnings=list.warnings;s.sharedMeta=list.meta||{};s.sharedNoAlarm=!!list.sharedNoAlarm;s.sharedSos=!!list.sharedSos;
   s.items=list.items.map(x=>makeEntry(x+(s.sharedNoAlarm?" בלי תזכורת":""),now,list.shared,true));s.improvise=improvise(raw);
   for(const e of s.items){e.meta={...s.sharedMeta,...Object.fromEntries(Object.entries(e.meta||{}).filter(([,v])=>v))};if(s.sharedSos)e.sos=true;}
   return next(s,now);
  }
  if((raw.match(/תזכיר(?:י)? לי/g)||[]).length>1||((raw.match(/\b\d{1,2}:\d{2}\b/g)||[]).length>1&&!/פירוט\s*:/.test(raw)))return result(null,"נראה שיש כאן יותר מתזכורת אחת. כתוב כל משימה בשורה נפרדת עם מספר, כדי שלא אפספס אף אחת.");
  const p=P.parse(stripSos(stripImprovise(raw)),now);
  if(p.kind==="reply")return result(null,p.text);
  s=state(1,false);s.items=[annotate(p.kind==="task"?{raw,task:p.task,tentative:p.tentative}:{raw,pending:p.pending,question:p.question},raw)];return next(s,now);
 }
 if(isBatch(s)&&!s.collecting&&s.phase!=="count"){
  if(/^(?:השתמש(?:י)? בכותרות כפירוט|הכותרות מספיקות|אין פירוט נוסף לכולן)$/.test(text))return next(s,now);
  if(/^(?:קבע שעות חסרות ל-12:00|12:00 לחסרות|לא משנה לכל החסרות)$/.test(text))return batchResolve(s,now,"noon");
  if(/^(?:בלי צלצולים לחסרות|ללא צלצול לחסרות|בלי תזכורת לחסרות)$/.test(text))return batchResolve(s,now,"noAlarm");
  if(/^(?:לכולן|לכולם|לכל המשימות|הכל|הכול)\s*[:= -]/.test(text)){
   const m=metadata(raw,true),group=text.replace(/^(?:לכולן|לכולם|לכל המשימות|הכל|הכול)\s*[:= -]*/,"").replace(/^[לב]/,"");
   const cat=Object.entries(categories).find(([k,v])=>v===group||v===text.replace(/^(?:לכולן|לכולם|לכל המשימות|הכל|הכול)\s*[:= -]*/,""));
   if(cat)m.category=cat[0];
   if(m.category||m.priority||sosFlag(raw)){
    for(const e of s.items){e.meta=e.meta||{};if(m.category){e.meta.category=m.category;e.autoCategory=false}if(m.priority){e.meta.priority=m.priority;e.autoPriority=false}if(sosFlag(raw))e.sos=true}
    return next(s,now,"עדכנתי את כל המשימות. ");
   }
  }
  if(/^(?:לכולן|לכולם|לכל המשימות|הכל|הכול)\s*[:= -]/.test(text)){
   const rest=text.replace(/^(?:לכולן|לכולם|לכל המשימות|הכל|הכול)\s*[:= -]*/,"");
   const date=P.findDate(rest,now),time=P.findTime(rest,true),off=/(?:בלי|ללא)\s+(?:צלצולים?|תזכורות?)/.test(rest);
   if(date?.invalid||time?.invalid)return result(s,"התאריך או השעה לא תקינים.");
   if(date?.date||date?.relative||time||off){
    for(const e of s.items){
     const t=e.task||e.pending;if(!t?.title||e.invalid)continue;
     if(off){if(e.task)e.task.remind=false;else{const r=P.parse("בלי תזכורת",now,e.pending);if(r.kind==="task"){e.task=r.task;delete e.pending;delete e.question;delete e.past;}}continue}
     let base=e.pending?{...e.pending}:{title:t.title,details:t.details,category:t.category,priority:t.priority,needsTitle:false,needsDetails:false,noAlarm:!t.remind};
     if(e.task?.dueAt){const oldDate=new Date(t.dueAt);base.date=new Date(oldDate.getFullYear(),oldDate.getMonth(),oldDate.getDate()).getTime();base.time={h:oldDate.getHours(),min:oldDate.getMinutes()}}
     const d=date?.date;if(d){base.date=+d;delete base.exactAt;base.weekday=false;}
     if(date?.relative){base.exactAt=date.ms;delete base.date;delete base.time}
     if(time&&!date?.relative){if(base.exactAt){const x=new Date(base.exactAt);base.date=+new Date(x.getFullYear(),x.getMonth(),x.getDate());delete base.exactAt}base.time=time}
     base.needsDate=!base.date&&!base.exactAt;base.needsTime=!base.time&&!base.exactAt;
     const r=P.parse("כן",now,base);delete e.task;delete e.pending;delete e.past;
     if(r.kind==="task"){e.task=r.task;e.tentative=r.tentative}else{e.pending=r.pending;e.question=r.question;e.past=!!(d&&time&&+new Date(d.getFullYear(),d.getMonth(),d.getDate(),time.h,time.min)<=+now)}
    }
    return next(s,now,"עדכנתי את המועד המשותף. ");
   }
  }
  if(s.phase==="batch"&&yes.test(text))return result(s,"נותרו משימות עם פרטים חסרים. בחר מועד, או שמור את החסרות בלי צלצולים.");
 }
 if(s.phase==="review"&&yes.test(text)){
  expire(s,now);applyBatchDefaults(s,now);prepareMetadata(s);if(firstIncomplete(s)>=0)return next(s,now,"אחד המועדים כבר עבר. ");if(metadataIndex(s)>=0)return next(s,now);
  return {kind:"commit",pending:s,items:s.items.map(e=>({task:e.task,tentative:e.tentative}))};
 }
 if(s.phase==="count"&&/^(?:אשר(?:י)? מספר משימות|אשר(?:י)? את המספר|כן)$/.test(text)){s.expected=s.items.length;s.collecting=false;return next(s,now);}
 if(detailsAll.test(text)&&!s.collecting){
  for(const e of s.items){if(e.pending?.needsDetails&&e.pending.title){const p=P.parse("אין פירוט נוסף",now,e.pending);if(p.kind==="task"){e.task=p.task;e.tentative=p.tentative;delete e.pending;delete e.question;}else if(p.kind==="ask"){e.pending=p.pending;e.question=p.question;}}}
  return next(s,now);
 }
 const edit=text.match(/^(?:ערוך|ערכי|תקן|תקני|שנה|שני) משימה\s+(\d{1,2})$/);
 if(edit){
  const i=Number(edit[1])-1;if(i<0||i>=s.items.length)return result(s,"אין משימה במספר הזה.");
  s.editing=i;s.phase="edit";return result(s,"כתוב מחדש את משימה "+(i+1)+" - הכותרת, המועד והפירוט הרצויים. הטיוטה הישנה נשמרת עד שתחליף אותה.");
 }
 if(s.phase==="classify"){
  const idx=metadataIndex(s);if(idx<0)return next(s,now);
  if(yes.test(text))return result(s,"עדיין חסר סיווג. "+metadataQuestion(s,idx));
  if(question.test(text))return result(s,metadataQuestion(s,idx));
  const m=metadata(raw,true);if(!m.category&&!m.priority)return result(s,"לא הצלחתי לזהות קטגוריה או עדיפות. "+metadataQuestion(s,idx));
  const targets=allMeta(raw)?s.items:[s.items[idx]];
  for(const e of targets){e.meta=e.meta||{};if(m.category)e.meta.category=m.category;if(m.priority)e.meta.priority=m.priority}
  return next(s,now);
 }
 if(s.phase==="edit"){
  if(question.test(text))return result(s,"כדי לערוך, שלח את הנוסח החדש של המשימה או בטל את הטיוטה.");
  const i=s.editing;s.items[i]=makeEntry(raw,now,s.shared||"",true);s.editing=null;return next(s,now);
 }
 if(s.collecting||s.phase==="count"){
  if(finish.test(text)){
   s.collecting=false;return next(s,now);
  }
  if(question.test(text))return result(s,"אפשר לשלוח את המשימות, אחת בכל הודעה או כרשימה. עדיין לא שמרתי אותן.");
  if(yes.test(text))return result(s,"טרם קיבלתי את כל המשימות. כתוב את ההמשך או ״סיימתי״.");
  const batch=parseList(raw,now);if(batch?.error)return result(s,batch.error);
  const entries=batch?batch.items:[raw];if(!entries.length)return result(s,"שלח את פרטי המשימות עצמן.");
  if(s.items.length+entries.length>MAX)return result(s,"הקבוצה מוגבלת ל-"+MAX+" משימות.");
  s.items.push(...entries.map(x=>{const e=makeEntry(x+(s.sharedNoAlarm?" בלי תזכורת":""),now,batch?.shared||s.shared,true);e.meta={...s.sharedMeta,...Object.fromEntries(Object.entries(e.meta||{}).filter(([,v])=>v))};if(s.sharedSos)e.sos=true;return e}));
  if(batch?.warnings?.length)s.warnings=[...(s.warnings||[]),...batch.warnings];
  s.collecting=s.expected===null||s.items.length<s.expected;
  return next(s,now);
 }
 if(s.phase==="batch")return result(s,"אפשר לערוך משימה לפי מספר, לקבוע 12:00 לשעות חסרות, או לשמור את החסרות בלי צלצולים.");
 if(s.phase==="review")return result(s,"עדיין לא שמרתי דבר. אפשר לאשר את הסיכום, לבחור משימה לעריכה או לבטל.");
 if(question.test(text)&&!P.findDate(text,now)&&!P.findTime(text,true))return result(s,"אני משלימה את הפרטים של המשימות. "+(s.items[firstIncomplete(s)]?.question||"מה תרצה שאזכיר לך?"));
 if(yes.test(text))return result(s,"עדיין חסרים פרטים. "+(s.items[firstIncomplete(s)]?.question||""));
 const idx=firstIncomplete(s);if(idx<0)return next(s,now);
 // A fresh numbered list during clarification must not be eaten as a detail.
 if(parseList(raw,now))return result(s,"קיבלתי רשימה חדשה בזמן שיש טיוטה פתוחה. השלם או בטל את הטיוטה הנוכחית לפני שליחת הרשימה החדשה.");
 const e=s.items[idx];annotate(e,raw);if(improvise(raw))s.improvise=true;
 const explicit=metadata(raw,true);if((explicit.category||explicit.priority)&&/^(?:קטגוריה|סיווג|עדיפות)\s*[:=-]/.test(text)&&!P.findDate(text,now)&&!P.findTime(text,true)){
  annotate(e,raw,true);return next(s,now);
 }
 const p=P.parse(stripSos(stripImprovise(raw)),now,e.pending);
 if(p.kind==="reply")return result(s,p.text);
 if(p.kind==="task"){e.task=p.task;e.tentative=p.tentative;delete e.pending;delete e.question;}
 else{e.pending=p.pending;e.question=p.question;e.past=false;}
 return next(s,now);
}
const api={advance,capture,isBatch,editBatch,firstIncomplete,migrate,review:next,metadataIndex,metadataQuestion,annotate,improvise,metadata,categories,priorities,allMeta};if(typeof module!=="undefined")module.exports=api;else root.MindConversation=api;
})(typeof window!=="undefined"?window:globalThis);
