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
function state(expected=null,collecting=false,shared=""){return {type:"session",expected,collecting,shared,items:[],editing:null,phase:"collect",countMismatch:false}}
function migrate(p){if(!p)return null;if(p.type==="session")return JSON.parse(JSON.stringify(p));return {...state(1,false),items:[{raw:p.title||"",pending:p}]}}
function result(s,text){return {kind:"reply",pending:s,text}}
function parseList(raw,now){
 const lines=raw.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const numbered=lines.map((line,i)=>({line,i,m:line.match(/^(\d{1,2})[.)]\s+(.+)$/)})).filter(v=>v.m);
 let lead=numbered.length?lines.slice(0,numbered[0].i).join(" "):lines[0]||"";
 const normalized=P.normalize(lead);
 const decl=normalized.match(/(?:^|\s)(?:יש לי(?: בשבילך)?|יש לי עבורך|אני רוצה(?: לתת לך| להגדיר| ליצור| להוסיף)?|צור(?:י)? לי|תיצור(?:י)? לי|הגדר(?:י)? לי|תקבע(?:י)? לי|הוסף|הוסיפי|תוסיף(?:י)? לי|תעשה(?:י)? לי|תזכיר(?:י)? לי)\s+((?:\d{1,3}|[א-ת]+(?:\s+עשר(?:ה)?)?|מספר))\s+(?:תזכורות|משימות)(?:\s|[,:.!?]|$)/);
 if(!numbered.length&&!decl){
  const commands=raw.split(/(?:\r?\n|;\s*|,\s*|\s+ו)(?=תזכיר(?:י)? לי\s)/).map(x=>x.trim()).filter(Boolean);
  if(commands.length>1)return {expected:commands.length,items:commands,shared:"",collecting:false,warnings:[]};
  return null;
 }
 let expected=decl?P.number(decl[1]):numbered.length;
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
 }else if(decl){
  const rest=raw.includes(":")?raw.slice(raw.indexOf(":")+1).trim():"";
  if(rest){items=rest.split(/\r?\n|;\s*/).map(x=>x.trim()).filter(Boolean);}
  else if(lines.length>1)items=lines.slice(1);
 }
 if(items.length>MAX)return {error:"הרשימה כוללת יותר מ-"+MAX+" פריטים. חלק אותה לכמה קבוצות."};
 return {expected,items,shared,collecting:expected===null||items.length<expected,warnings};
}
function makeEntry(raw,now,shared,batch){
 let input=raw.trim();
 if(shared&&!P.findDate(P.normalize(input),now))input=shared+" "+input;
 if(batch)input="תזכיר לי "+input.replace(/^תזכיר(?:י)? לי\s*/,"");
 const p=P.parse(input,now);
 if(p.kind==="task")return {raw,task:p.task,tentative:p.tentative};
 if(p.kind==="ask"){
   const d=P.findDate(P.normalize(input),now),t=P.findTime(P.normalize(input));let past=false;
   if(d?.date&&t&&!t.invalid){const at=new Date(d.date);at.setHours(t.h,t.min,0,0);past=at<=now&&!d.weekday;}
   return {raw,pending:p.pending,question:(past?"המועד שכתבת כבר עבר. ":"")+p.question,past};
 }
 // Preserve an unrecognized item; never silently drop it from the count.
 return {raw,pending:{title:"",details:"",needsTitle:true,needsDate:true,needsTime:true,needsDetails:true},question:"לא הבנתי את הפריט. כתוב את הכותרת, המועד והפירוט שלו."};
}
function firstIncomplete(s){return s.items.findIndex(e=>!e.task)}
function expire(s,now){
 for(const e of s.items){if(e.task?.remind&&e.task.dueAt<=now.getTime()){const t=e.task;e.pending={title:t.title,details:t.details,category:t.category,priority:t.priority,needsDate:true,needsTime:true,needsDetails:false,needsTitle:false};e.question="המועד עבר. באיזה תאריך ושעה להזכיר במקום?";delete e.task;delete e.tentative;}}
}
function next(s,now,prefix=""){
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
 const idx=firstIncomplete(s);
 if(idx>=0){s.phase="clarify";const e=s.items[idx];return result(s,prefix+(count>1?"משימה "+(idx+1)+" מתוך "+count+" - ":"")+(e.question||"מה המועד והפירוט של המשימה?")+warnings);}
 s.phase="review";return result(s,prefix+(count===1?"הבנתי את המשימה והפרטים שלה.":"הבנתי "+count+" משימות נפרדות, עם המועדים והפרטים שלהן.")+" בדוק את הסיכום ואשר לשמור. עדיין לא נקבעו תזכורות."+warnings);
}
function advance(raw,now=new Date(),pending=null){
 const text=P.normalize(raw).replace(/[.!?]+$/,"").trim();let s=migrate(pending);
 if(!text)return result(s,"מה תרצה שאזכיר לך?");
 if(cancel.test(text))return result(null,s?"ביטלתי את הטיוטה. לא נשמרו משימות חדשות.":"אין טיוטה פתוחה לביטול.");
 if(/(?:אפשר|יכול|יכולה|ניתן|איך).*(?:כמה|מספר|יותר מתזכורת אחת|הרבה|מספר רב של).*(?:תזכורות|משימות)/.test(text))return result(s,"כן. אפשר לכתוב לי כמה תזכורות בהודעה אחת, למשל רשימה ממוספרת, או לומר כמה משימות יש ולשלוח אחת אחרי השנייה. אציג סיכום לפני שמירה.");
 const chat=P.greeting(text);if(chat)return result(s,chat);
 if(!s){
  const list=parseList(raw,now);
  if(list?.error)return result(null,list.error);
  if(list){
   s=state(list.expected,list.collecting,list.shared);s.warnings=list.warnings;
   s.items=list.items.map(x=>makeEntry(x,now,list.shared,true));
   return next(s,now,s.items.length?"זיהיתי "+s.items.length+" פריטים ברשימה. ":"");
  }
  if((raw.match(/תזכיר(?:י)? לי/g)||[]).length>1||((raw.match(/\b\d{1,2}:\d{2}\b/g)||[]).length>1&&!/פירוט\s*:/.test(raw)))return result(null,"נראה שיש כאן יותר מתזכורת אחת. כתוב כל משימה בשורה נפרדת עם מספר, כדי שלא אפספס אף אחת.");
  const p=P.parse(raw,now);
  if(p.kind==="reply")return result(null,p.text);
  s=state(1,false);s.items=[p.kind==="task"?{raw,task:p.task,tentative:p.tentative}:{raw,pending:p.pending,question:p.question}];return next(s,now);
 }
 if(s.phase==="review"&&yes.test(text)){
  expire(s,now);if(firstIncomplete(s)>=0)return next(s,now,"אחד המועדים כבר עבר. ");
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
 if(s.phase==="edit"){
  if(question.test(text))return result(s,"כדי לערוך, שלח את הנוסח החדש של המשימה או בטל את הטיוטה.");
  const i=s.editing;s.items[i]=makeEntry(raw,now,"",true);s.editing=null;return next(s,now);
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
  s.items.push(...entries.map(x=>makeEntry(x,now,batch?.shared||s.shared,true)));
  if(batch?.warnings?.length)s.warnings=[...(s.warnings||[]),...batch.warnings];
  s.collecting=s.expected===null||s.items.length<s.expected;
  return next(s,now);
 }
 if(s.phase==="review")return result(s,"עדיין לא שמרתי דבר. אפשר לאשר את הסיכום, לבחור משימה לעריכה או לבטל.");
 if(question.test(text)&&!P.findDate(text,now)&&!P.findTime(text,true))return result(s,"אני משלימה את הפרטים של המשימות. "+(s.items[firstIncomplete(s)]?.question||"מה תרצה שאזכיר לך?"));
 if(yes.test(text))return result(s,"עדיין חסרים פרטים. "+(s.items[firstIncomplete(s)]?.question||""));
 const idx=firstIncomplete(s);if(idx<0)return next(s,now);
 // A fresh numbered list during clarification must not be eaten as a detail.
 if(parseList(raw,now))return result(s,"קיבלתי רשימה חדשה בזמן שיש טיוטה פתוחה. השלם או בטל את הטיוטה הנוכחית לפני שליחת הרשימה החדשה.");
 const e=s.items[idx],p=P.parse(raw,now,e.pending);
 if(p.kind==="reply")return result(s,p.text);
 if(p.kind==="task"){e.task=p.task;e.tentative=p.tentative;delete e.pending;delete e.question;}
 else{e.pending=p.pending;e.question=p.question;e.past=false;}
 return next(s,now);
}
const api={advance,firstIncomplete,migrate,review:next};if(typeof module!=="undefined")module.exports=api;else root.MindConversation=api;
})(typeof window!=="undefined"?window:globalThis);
