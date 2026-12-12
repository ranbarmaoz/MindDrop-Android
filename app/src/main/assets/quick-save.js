// Local capture: parse first, then offer an explicit save-mode choice. No DB writes.
(function(root){
"use strict";
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const C=typeof module!=="undefined"?require("./conversation.js"):root.MindConversation;
const reminderPrefix=/^(?:תזכיר(?:י)? לי|תזכורת|שעון מעורר|שמור(?: לי)?(?: כמשימה)?|אני צרי[ךכה] לזכור)\s*[:,-]?\s+/;
const trigger=/^(?:שמירה|תזכורת|הזנה|קליטה)\s+מהירה(?=$|[\s:])/;
const MAX=50;
const months=["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
const ord=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שביעי","שמיני","תשיעי","עשירי","אחד עשר","שנים עשר"];
const cardinal=["אחד","שניים","שלושה","ארבעה","חמישה","שישה","שבעה","שמונה","תשעה","עשרה","אחד עשר","שנים עשר","שלושה עשר","ארבעה עשר","חמישה עשר","שישה עשר","שבעה עשר","שמונה עשר","תשעה עשר","עשרים","עשרים ואחד","עשרים ושניים","עשרים ושלושה","עשרים וארבעה","עשרים וחמישה","עשרים ושישה","עשרים ושבעה","עשרים ושמונה","עשרים ותשעה","שלושים","שלושים ואחד"];
const words=Object.fromEntries([...cardinal.map((v,i)=>[v,i+1]),...ord.map((v,i)=>[v,i+1]),["שני",2],["שני עשר",12],["שניים עשר",12]]);
const wordPattern=Object.keys(words).sort((a,b)=>b.length-a.length).join("|");
const relativeWords=[...Object.keys(words),"אחת","שתי","שתיים","שתים","שלוש","ארבע","חמש","שש","שבע","תשע","עשר","אחת עשרה","שתיים עשרה","שתים עשרה"].sort((a,b)=>b.length-a.length).join("|");
const dd="(?:\\d{1,2}|ה?(?:"+wordPattern+"))";
const mm="(?:\\d{1,2}|ה?(?:"+ord.join("|")+"|"+months.join("|")+"))";
const datePatterns=[
 "(?:בתאריך\\s*|ב-\\s*)?\\d{4}-\\d{1,2}-\\d{1,2}",
 "(?:בתאריך\\s*|ב-\\s*|ב)?\\d{1,2}\\s*[./-]\\s*\\d{1,2}(?:\\s*[./-]\\s*\\d{2,4})?",
 "(?:בתאריך\\s*|ביום\\s+|ב-\\s*|ב)?"+dd+"\\s+(?:ל(?:חודש\\s+)?|ב\\s*|בחודש\\s+|של\\s+)"+mm+"(?:\\s+(?:בשנת\\s+)?\\d{4})?(?![\\d:])",
 "(?:בתאריך\\s*|ביום\\s+|ב-\\s*|ב)?"+dd+"\\s+לחודש(?:\\s+הזה)?",
 "(?:ל|ב)?(?:מחרתיים|מחר|היום|הערב|הלילה)",
 P.weekdayPattern,
 "(?:בעוד|עוד|תוך)\\s+(?:\\d{1,3}\\s+|(?:"+relativeWords+")\\s+)?(?:ימים|יום|יומיים|שבועות|שבועיים|שבוע|חודשים|חודשיים|חודש|שנים|שנתיים|שנה)"
];
const period="(?:בבוקר|בצהריים|אחר הצהריים|אחה[\"']?צ|אחר הצהרים|בערב|בלילה)";
const timeWords=[...Object.keys(words), "אפס","אחת","שתיים","שתים","שלוש","ארבע","חמש","שש","שבע","תשע","עשר","אחת עשרה","שתים עשרה","שתיים עשרה","שלוש עשרה","ארבע עשרה","חמש עשרה","שש עשרה","שבע עשרה","שמונה עשרה","תשע עשרה"].sort((a,b)=>b.length-a.length).join("|");
const relativePatterns=["(?:בעוד|עוד|תוך)\\s+(?:רבע|חצי)\\s+שעה","(?:בעוד|עוד|תוך)\\s+(?:\\d{1,3}\\s+|(?:"+relativeWords+")\\s+)?(?:דקות|דקה|שעתיים|שעות|שעה)(?:\\s+ו(?:חצי|רבע))?"];
const timePatterns=[
 "(?:בשעה\\s*|שעה\\s+|ב-?\\s*)?\\d{1,2}:\\d{1,2}(?:\\s+"+period+")?",
 "(?:בשעה\\s*|ב-\\s*|ב)?\\d{1,2}\\s+\\d{2}(?:\\s+"+period+")?",
 "(?:בשעה\\s*|ב-\\s*|ב)?\\d{3,4}(?:\\s+"+period+")?",
 "(?:בשעה\\s*|ב-\\s*|ב\\s*|שעה\\s+)(?:\\d{1,2}|(?:"+timeWords+"))(?:\\s+ו(?:חצי|רבע))?(?:\\s+"+period+")?",
 "(?:\\d{1,2}|(?:"+timeWords+"))(?:\\s+ו(?:חצי|רבע))?\\s+"+period,
 "(?:\\d{1,2}|(?:"+timeWords+"))\\s+ו(?:חצי|רבע)(?:\\s+"+period+")?"
];
const norm=P.normalize;
const clean=s=>s.replace(/^[\s,;|:-]+|[\s,;|:-]+$/g,"").trim();
const dateOnly=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
function val(s){return /^\d+$/.test(s)?Number(s):words[s.replace(/^ה/,"")]??P.number(s)}
function exactDate(year,month,day){
 if(year<100)year+=2000;
 if(year<1970||year>9999||month<1||month>12||day<1||day>31)return null;
 const d=new Date(year,month-1,day);
 return d.getFullYear()===year&&d.getMonth()===month-1&&d.getDate()===day?d:null;
}
function calendar(day,month,year,now){
 if(year!=null)return exactDate(year,month,day);
 // An omitted year means the upcoming occurrence, including a leap day.
 for(let y=now.getFullYear();y<=now.getFullYear()+8;y++){const d=exactDate(y,month,day);if(d&&d>=dateOnly(now))return d;}
 return null;
}
function parseDate(raw,now){
 const s=norm(raw).replace(/^(?:בתאריך\s*|ביום\s+(?=ה?[א-ת]+\s+של)|ב-\s*)/,"");
 let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
 if(m)return exactDate(+m[1],+m[2],+m[3]);
 m=s.match(/^ב?(\d{1,2})\s*[./-]\s*(\d{1,2})(?:\s*[./-]\s*(\d{2,4}))?$/);
 if(m)return calendar(+m[1],+m[2],m[3]?+m[3]:null,now);
 m=s.match(new RegExp("^ב?("+dd+")\\s+(?:ל(?:חודש\\s+)?|ב\\s*|בחודש\\s+|של\\s+)("+mm+")(?:\\s+(?:בשנת\\s+)?(\\d{4}))?$"));
 if(m){const month=months.indexOf(m[2].replace(/^ה/,""))+1||val(m[2]);return calendar(val(m[1]),month,m[3]?+m[3]:null,now)}
 m=s.match(new RegExp("^ב?("+dd+")\\s+לחודש(?:\\s+(הזה))?$"));
 if(m){const n=val(m[1]);return exactDate(now.getFullYear(),now.getMonth()+1,n)}
 const relative=s.replace(/^ל(?=מחר|היום|הערב|הלילה|יום)/,"").replace(/^ב(?=מחר|היום|הערב|הלילה)/,"");
 const weekday=P.findWeekday(s,now);
 if(weekday&&weekday.match===s)return weekday.date;
 const parsed=P.findDate(relative,now);
 return parsed?.date||null;
}
function parseTime(raw){
 let s=norm(raw).replace(/^(?:בשעה\s*|שעה\s+|ב-?\s*)/,"");
 const p=s.match(new RegExp("\\s+("+period+")$"));if(p)s=s.slice(0,p.index);
 let h,m=0,match=s.match(/^(\d{1,2})(?::|\s+)(\d{1,2})$/);
 if(match){h=+match[1];m=+match[2]}
 else if(/^\d{3,4}$/.test(s)){h=+s.slice(0,-2);m=+s.slice(-2)}
 else{const fraction=s.match(/\s+ו(חצי|רבע)$/);if(fraction){m=fraction[1]==="חצי"?30:15;s=s.slice(0,fraction.index)}h=P.number(s);if(!Number.isFinite(h))h=val(s)}
 if(!Number.isInteger(h)||h>23||h<0||m>59)return null;
 if(p){const part=p[1];if(/בבוקר/.test(part)){if(h>12)return null;if(h===12)h=0;}else if(/בלילה/.test(part)){if(h===12)h=0;else if(h>=6&&h<12)h+=12;}else{if(h<12)h+=12;}}
 return {h,min:m};
}
function edge(s,patterns){
 for(const pattern of patterns){
  const front=s.match(new RegExp("^("+pattern+")(?=$|[\\s,;|:-])"));
  if(front)return {raw:front[1],rest:clean(s.slice(front[0].length))};
  const back=s.match(new RegExp("(?:^|[\\s,;|:-])("+pattern+")$"));
  if(back)return {raw:back[1],rest:clean(s.slice(0,back.index))};
 }
 return null;
}
// Unambiguous numeric clocks and explicit labels are also supported inside a sentence.
function embedded(s,patterns){
 for(const pattern of patterns){
  const m=s.match(new RegExp("(?:^|[\\s,;|])("+pattern+")(?=$|[\\s,;|])"));
  if(m)return {raw:m[1],rest:clean(s.slice(0,m.index)+" "+s.slice(m.index+m[0].length)).replace(/\s+/g," ")};
 }
 return null;
}
function onlyDate(s,now){const d=edge(s,datePatterns);return d&&!d.rest?parseDate(d.raw,now):null}
function category(s){
 const name=norm(s);
 if(/^(?:אחר|אחרת|כללי)$/.test(name))return "other";
 return Object.keys(C.categories).find(k=>C.categories[k]===name)||null;
}
function priority(s){return Object.keys(C.priorities).find(k=>C.priorities[k]===norm(s))||null}
function task(line,now,sharedDate){
 let title=norm(line).replace(/^(?:\d{1,2}[.)]\s+|[-•*]\s+)/,"").replace(/^(?:משימה\s+\d{1,2}\s*[:.-]\s*|משימה\s*:\s*)/,"");
 let date=null,time=null,exact=null,details="",cat="other",pri="important",silent=false;const seen=new Set();
 const sos=/(?:^|[\s,;:])SOS(?=$|[\s,;:.!?])/i.test(title);if(sos)title=title.replace(/(?:^|[\s,;:])SOS(?=$|[\s,;:.!?])/gi," ").trim();
 const fields=title.split(/\s*\|\s*/);title=fields.shift();
 for(const field of fields){
  const pair=field.match(/^(תחום|קטגוריה|עדיפות|תאריך|שעה|פירוט|תיאור|הערות)\s*:\s*(.+)$/);
  if(!pair)return {error:"שדה לא מוכר: "+field};
  const [,key,v]=pair,canonical=key==="קטגוריה"?"תחום":/^(?:תיאור|הערות)$/.test(key)?"פירוט":key;
  if(seen.has(canonical))return {error:"השדה "+canonical+" מופיע פעמיים"};seen.add(canonical);
  if(key==="תחום"||key==="קטגוריה"){cat=category(v);if(!cat)return {error:"תחום לא מוכר: "+v}}
  else if(key==="עדיפות"){pri=priority(v);if(!pri)return {error:"עדיפות לא מוכרת: "+v}}
  else if(key==="תאריך"){date=onlyDate(v,now);if(!date)return {error:"תאריך לא תקין: "+v}}
  else if(key==="שעה"){time=parseTime(v);if(!time)return {error:"שעה לא תקינה: "+v}}
  else details=v;
 }
 // A labeled detail is literal; numbers within it must never become an alarm.
 const desc=title.match(/^(.*?)\s*[,;]?\s*(?:פירוט|תיאור|הערות)\s*:\s*(.+)$/);if(desc){title=desc[1];details=desc[2]}
 title=clean(title.replace(reminderPrefix,""));
 for(let i=0;i<8;i++){
  let found=edge(title,["(?:בלי|ללא)\\s+(?:צלצול|תזכורת|שעון מעורר|שעה)"]);
  if(found){silent=true;title=found.rest;continue}
  found=edge(title,relativePatterns);
  if(found){const r=P.findDate(found.raw,now);if(!r?.relative||!Number.isFinite(r.ms)||r.ms<=+now)return {error:"מועד יחסי לא תקין: "+found.raw};if(exact!==null&&exact!==r.ms)return {error:"שני מועדים יחסיים שונים"};exact=r.ms;title=found.rest;continue}
  found=edge(title,datePatterns)||embedded(title,[...datePatterns.slice(0,5),P.weekdayEmbeddedPattern]);
  if(found){const d=parseDate(found.raw,now);if(!d)return {error:"תאריך לא תקין: "+found.raw};if(date&&+date!==+d)return {error:"שני תאריכים שונים"};date=d;title=found.rest;continue}
  found=edge(title,timePatterns)||embedded(title,[timePatterns[0],timePatterns[3]]);
  // A bare hour is safe only with an explicit separator; "20 טיפות" is a title.
  if(!found){const bare=title.match(/^(\d{1,2})\s*[-|:]\s+(.+)$/);if(bare)found={raw:bare[1],rest:bare[2]}}
  if(found){const t=parseTime(found.raw);if(!t)return {error:"שעה לא תקינה: "+found.raw};if(time&&(t.h!==time.h||t.min!==time.min))return {error:"שתי שעות שונות"};time=t;title=found.rest;continue}
  break;
 }
 title=clean(title.replace(reminderPrefix,"")).replace(/[?!]+$/,"").trim();
 if(/(?:^|\s)(?:בתאריך\s*|בשעה\s*)?(?:\d+[./]\d+(?:[./]\d+)?|\d+:\d+|\d{4}-\d+-\d+)(?=$|[\s,;:.!?-])/.test(title))return {error:"נשאר תאריך או שעה שלא ניתן לפרש; אפשר לכתוב בשדה נפרד"};
 if(/(?:^|\s)(?:בתאריך|בשעה|ביום\s+ה?[א-ת]+\s+של|בשבוע הבא|בחודש הבא)(?=\s|$)/.test(title))return {error:"נותר ביטוי מועד שלא זוהה",recoverable:true};
 if(!title||!/[א-תa-z]/i.test(title)||title.length>1000)return {error:"חסרה כותרת תקינה למשימה"};
 if(details.length>2000)return {error:"הפירוט ארוך מ-2,000 תווים"};
 if(exact!==null&&(time||date||sharedDate))return {error:"מועד יחסי מדויק ותאריך או שעה נוספים באותה משימה"};
 const explicitDate=!!(date||sharedDate),dateOnlyFlag=!time&&exact===null,hasSchedule=!!(date||sharedDate||time||exact!==null);
 const at=exact===null?new Date(date||sharedDate||dateOnly(now)):new Date(exact);
 if(exact!==null)time={h:at.getHours(),min:at.getMinutes()};else at.setHours(time?.h??12,time?.min??0,0,0);
 if(time&&(at.getHours()!==time.h||at.getMinutes()!==time.min))return {error:"השעה אינה קיימת בתאריך הזה (מעבר שעון)"};
 let rolled=false;
 if(!silent&&+at<=+now&&dateOnlyFlag&&+dateOnly(at)===+dateOnly(now)){
  // Prefer noon. After noon propose the next full hour today, or 23:59 if necessary.
  const sameDay=new Date(now);sameDay.setMinutes(0,0,0);sameDay.setHours(sameDay.getHours()+1);
  if(+dateOnly(sameDay)!==+dateOnly(now)){sameDay.setTime(+dateOnly(now));sameDay.setHours(23,59,0,0)}
  if(+sameDay>+now)at.setTime(+sameDay);
 }
 if(!silent&&+at<=+now&&!explicitDate&&exact===null){
  // Date omitted: preview tomorrow at the requested hour; the user's choice authorizes the proposal.
  at.setDate(at.getDate()+1);if(dateOnlyFlag)at.setHours(12,0,0,0);rolled=true;
 }
 return {task:{title,details:details||title,category:cat,priority:pri,dueAt:+at,remind:!silent,status:"open",sos},past:!silent&&+at<=+now,dateOnly:dateOnlyFlag,rolled,hasSchedule,explicitDate,meta:{...(seen.has("תחום")?{category:cat}:{}),...(seen.has("עדיפות")?{priority:pri}:{})},raw:line};
}
function parse(input,now=new Date()){
 const correction=P.correctWeekdays(input),raw=correction.text.trim();if(!trigger.test(raw))return null;if(correction.ambiguous.length)return {errors:["לאיזה יום התכוונת? "+correction.ambiguous[0].candidates.join(" או ")],recoverable:true};
 let body=raw.replace(trigger,"").replace(/^\s*:\s*/,"").trim();
 let lines=body.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),shared=null,expected=null;
 if(lines.length>1){
  const h=norm(lines[0]).match(/^(?:(?:צור(?:י)? לי|תיצור(?:י)? לי|הגדר(?:י)? לי|תוסיף(?:י)? לי)\s+)?(?:(\d{1,2})\s+)?(?:משימות|תזכורות)(?:\s+נפרדות)?(?:\s+(.+?))?\s*:\s*$/);
  if(h&&h[2]&&!onlyDate(h[2],now))return {errors:["לא הצלחתי לזהות את התאריך המשותף: "+h[2]]};
  if(h){
   if(h[1])expected=Number(h[1]);
   if(h[2])shared=onlyDate(h[2],now);
   lines.shift();
  }
 }
 if(lines.length>1){
  const header=norm(lines[0]).replace(/:$/,"").trim();
  const dateHeader=header.replace(/^(?:תאריך|לכל המשימות)\s*:\s*/,"");
  const headerDate=onlyDate(dateHeader,now);
  if(headerDate){shared=headerDate;lines.shift();}
  else if(/^(?:תאריך|לכל המשימות)\s*:/.test(header))return {errors:["תאריך משותף לא תקין"]};
 }
 if(lines.length&&/^\d{1,2}\s+משימות\s*:$/.test(lines[0]))expected=Number(lines.shift().match(/^\d+/)[0]);
 // Semicolons separate tasks unless they introduce a labeled description.
 lines=lines.flatMap(l=>/\b(?:details)\s*:|(?:פירוט|תיאור|הערות)\s*:/.test(l)?[l]:l.split(/;\s*/)).map(s=>s.trim()).filter(Boolean);
 if(!lines.length)return {errors:["לא נמצאו משימות. כתוב משימה אחת בכל שורה, עם שעה או תאריך."]};
 if(lines.length>MAX)return {errors:["אפשר לשמור עד 50 משימות בכל הודעה."]};
 if(expected!==null&&expected!==lines.length)return {errors:["הוצהרו "+expected+" משימות אבל נמצאו "+lines.length+"."]};
 const items=[],errors=[];let recoverable=true;
 lines.forEach((line,i)=>{const item=task(line,now,shared);if(item.error){errors.push("שורה "+(i+1)+": "+item.error+" (״"+line+"״)");recoverable=recoverable&&!!item.recoverable}else items.push(item)});
 return errors.length?{errors,recoverable}:{items};
}
// Recognize new reminder input without requiring a keyword. Never intercept ordinary questions,
 // explicit no-alarm tasks, or the old "send me N tasks" collection prompt.

 // Structured natural-language batches: metadata is not a task; clocks in descriptions are literal.
 function recognizeSchedule(input,now=new Date()){
  let raw=String(input||"").replace(/\r\n?/g,"\n").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\u00a0/g," ").replace(/[–—−]/g,"-").replace(/\*\*|__/g,"").trim();
  if(!raw)return null;
  // Preserve the explicit quick-save and counted-batch confirmation flows.
  const heading=raw.split("\n")[0].trim();
  if(trigger.test(raw)||/^(?:(?:צור(?:י)?|תיצור(?:י)?|הגדר(?:י)?|תוסיף(?:י)?|הוסף(?:י)?)\s+(?:לי\s+)?)?\d{1,2}\s+(?:משימות|תזכורות)(?:\s|:|$)/.test(heading)||/(?:בלי|ללא)\s+(?:צלצולים?|תזכורות?|מועד|שעון מעורר)|רק משימה/.test(heading)||/(?:קטגוריה|עדיפות|תחום)\s*[: ]/.test(heading))return null;
  // Keep recurring/relative-only and complex unstructured requests in the existing conversation flow.
  if(/(?:כל יום|כל שבוע|כל חודש|מדי יום|מדי שבוע|מדי חודש|תזכורות חוזרות)(?!\s*[.!?]*$)/.test(raw)&&!/אל תיצור תזכורות חוזרות/.test(raw))return null;
  const clock=/^\s*(?:(?:[-•*]\s+|\d{1,2}[.)]\s+|#{1,6}\s+))*\s*(\d{1,2}:\d{1,2})(?:\s*-\s*|\s+)(.*)$/;
  const directive=/^(?:(?:צור|צרי|תיצור|תצרי|הגדר|הגדירי|תזכיר לי|תזכירי לי|שמור|שמרי|הוסף|הוסיפי)\s+(?:לי\s+)?(?:את\s+)?(?:כל\s+)?(?:ה)?(?:משימות|תזכורות|דברים)(?:\s+הבאים|\s+הבאות)?|(?:כל|לכל)\s+(?:ה)?(?:משימות|תזכורות)|להלן\s+(?:לוח הזמנים|המשימות|התזכורות)|לוח הזמנים שלי|אל תיצור תזכורות חוזרות|צור משימה נפרדת לכל שורה)(?=$|[\s:,.!-])/;
  const stripRow=s=>s.trim().replace(/^(?:#{1,6}\s+|[-•*]\s+|\d{1,2}[.)]\s+)+/,"").trim();
  const lines=raw.split("\n").map(stripRow).filter(Boolean);
  const first=lines[0]||"";
  if(!directive.test(first)&&lines.filter(x=>clock.test(x)).length<2&&!(lines.length===1&&/^\d{1,2}:\d{2}\s*-\s*.+\s+\d{1,2}:\d{2}\s*-\s*/.test(first)))return null;
  // Split continuous schedules only at clock boundaries not qualified as a deadline or range.
  const rows=[];
  for(const line of lines){
   const marks=[...line.matchAll(/(?:^|\s)(?:(?:\d{1,2}[.)]|[-•*])\s+)?(\d{1,2}:\d{1,2})(?=\s*-\s*|\s+)/g)].filter(m=>{
    const before=line.slice(0,m.index).trimEnd();
    if(/(?:עד|עד השעה|לסיים ב-?|לסיים עד|דדליין|בשעה|בין|מ-?|[-])$/.test(before)&&!/(?:^|\s)משימות$/.test(before))return false;
    if(!before)return true;
    if(directive.test(line)&&!/\d{1,2}:\d{1,2}/.test(before))return true;
    return /^\d{1,2}:\d{1,2}/.test(line)||/\d{1,2}:\d{1,2}/.test(before);
   });
   if(!marks.length){rows.push(line);continue}
   let cursor=0;
   for(const m of marks){if(m.index>cursor){const part=line.slice(cursor,m.index).trim();if(part)rows.push(part)}cursor=m.index;}
   const tail=line.slice(cursor).trim();if(tail)rows.push(tail);
  }
  const cleaned=rows.map(stripRow).filter(Boolean);
  const expanded=[];
  for(const row of cleaned){
   // A trailing global instruction is not part of the final task.
   const m=row.match(/^(.*?)\s+((?:כל|לכל)\s+(?:ה)?(?:משימות|תזכורות)\s+(?:הן\s+)?(?:חד[- ]?פעמיות|ליום|למחר|להיום).*)$/);
   if(m&&m[1])expanded.push(m[1].trim(),m[2].trim());else expanded.push(row);
  }
  let shared=null;const items=[],errors=[],taskRows=[];
  const weekdayNames=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
  function resolveHeader(row){
   const numeric=row.match(/(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?)/);
   const weekday=row.match(/(?:ליום|ביום|יום)\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/);
   const relative=row.match(/(?:ל|ב)?(?:מחרתיים|מחר|היום)(?![א-ת])/);
   const d=numeric?parseDate(numeric[0],now):weekday?P.findWeekday(row,now)?.date:relative?parseDate(relative[0],now):null;
   if((numeric||weekday||relative)&&!d)return "התאריך המשותף אינו תקין";
   if(d&&numeric&&weekday&&weekdayNames[d.getDay()]!==weekday[1])return "יום השבוע והתאריך אינם תואמים";
   if(d&&shared&&+d!==+shared)return "צוינו שני תאריכים משותפים שונים";
   if(d)shared=d;
   return null;
  }
  for(const row of expanded){
   if(directive.test(row)&&!clock.test(row)){
    const error=resolveHeader(row);if(error)return {errors:[error+": "+row],items:[],directBatch:true};
    continue;
   }
   if(/^#{1,6}\s|^(?:בוקר|צהריים|אחר הצהריים|ערב|לילה|לו[״"]?ז)\s*:?$/.test(row))continue;
   taskRows.push(row);
  }
  if(!taskRows.length||(!taskRows.some(r=>clock.test(r))))return null;
  if(taskRows.length>MAX)return {errors:["אפשר לקלוט עד 50 משימות בכל הודעה."],items:[],directBatch:true};
  // A global instruction with a date can appear at either end; apply it before parsing.
  for(let i=0;i<taskRows.length;i++){
   const row=taskRows[i],m=row.match(clock);let parsed;
   if(m){
    let literal=m[2].trim(),time=m[1],date=shared;
    if(!literal||!/[א-תa-z]/i.test(literal)){errors.push("שורה "+(i+1)+": חסרה כותרת - "+row);continue}
    const explicitDate=literal.match(/^(?:בתאריך\s*|ביום\s+)?(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|מחרתיים|מחר|היום)\s*[,;:-]\s*(.+)$/);
    if(explicitDate){date=parseDate(explicitDate[1],now);if(!date){errors.push("שורה "+(i+1)+": תאריך לא תקין - "+row);continue}literal=explicitDate[2]}
    parsed=task("משימה | שעה: "+time,now,date);
    if(!parsed.error){
     // Preserve every word/number, including deadlines and the end of a time range.
     const detail=literal.match(/^(.*?)\s*[.;]\s*((?:לסיים|עד השעה|דדליין|הערות|פירוט)\b.*|(?:לסיים|עד השעה|דדליין|הערות|פירוט).*)$/);
     parsed.task.title=detail&&detail[1]?detail[1]:literal;
     parsed.task.details=detail&&detail[2]?detail[2]:literal;
     const guess=P.classify(literal,true);parsed.task.category=guess.category;parsed.task.priority=guess.priority;
     parsed.raw=row;
    }
   }else{
    // Do not manufacture a noon alarm out of arbitrary prose.
    if(!shared||!directive.test(first)||!/[א-תa-z]/i.test(row)){errors.push("שורה "+(i+1)+": נדרש מועד ברור - "+row);continue}
    parsed=task(row,now,shared);
   }
   if(parsed.error||parsed.past){errors.push("שורה "+(i+1)+": "+(parsed.error||"המועד כבר עבר")+" - "+row);continue}
   items.push(parsed);
  }
  return {items,errors,directBatch:true,total:taskRows.length};
 }

function recognize(input,now=new Date()){
 const correction=P.correctWeekdays(input),raw=correction.text.trim();if(!raw)return null;if(correction.ambiguous.length)return {errors:["לאיזה יום התכוונת? "+correction.ambiguous[0].candidates.join(" או ")],recoverable:true};
 if(trigger.test(raw))return parse(raw,now);
 const normalized=norm(raw);
 if(P.greeting(normalized)||/^(?:מה|איך|למה|מתי|איפה|האם|איזה|מי|כמה|אפשר)(?:\s|$)/.test(normalized)||/(?:בלי|ללא)\s+(?:צלצולים?|תזכורות?|מועד|שעון מעורר)|רק משימה/.test(normalized)||C.improvise(raw))return null;
 const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const header=lines.length>1&&/^(?:(?:צור(?:י)? לי|תיצור(?:י)? לי|הגדר(?:י)? לי|תוסיף(?:י)? לי)\s+)?(?:\d{1,2}\s+)?(?:משימות|תזכורות)(?:\s+נפרדות)?(?:\s+.+)?\s*:$/.test(norm(lines[0]));
 // Let existing conversation handle headers with classification directives or incomplete count declarations.
 if(header&&/(?:קטגוריה|עדיפות|תחום|בלי|ללא)\s*[: ]/.test(lines[0]))return null;
 const temporal=s=>{
  const t=norm(s).replace(/^(?:\d{1,2}[.)]\s+|[-•*]\s+)/,"").replace(/^(?:תזכיר(?:י)? לי|תזכורת|שעון מעורר)\s+/,"");
  return !!(edge(t,datePatterns)||embedded(t,[...datePatterns.slice(0,5),P.weekdayEmbeddedPattern])||edge(t,timePatterns)||embedded(t,[timePatterns[0],timePatterns[3]])||edge(t,relativePatterns)||/^(?:\d{1,2})\s*[-|:]\s+/.test(t)||/\|\s*(?:תאריך|שעה)\s*:/.test(t));
 };
 const explicit=/^(?:תזכיר(?:י)? לי|תזכורת|שעון מעורר|שמור(?: לי)? כמשימה)\s+/.test(normalized);
 const rows=header?lines.slice(1):lines;
 const numbered=rows.length>1&&rows.every(l=>/^(?:\d{1,2}[.)]\s+|[-•*]\s+)/.test(l));
 const scheduled=rows.filter(temporal).length;
 const commonDate=header||lines.length>1&&!!onlyDate(norm(lines[0]).replace(/:$/,""),now);
 if(lines.length===1&&!scheduled&&!explicit)return null;
 if(lines.length>1&&!commonDate&&!numbered&&scheduled<2)return null;
 const result=parse("שמירה מהירה:\n"+raw,now);
 if(result?.items&&result.items.some(x=>!x.task.remind))return null;
 return result;
}
function modelItem(item,original,now){
 // A model's normalization is a draft only. Prefer a deterministic reading of the quoted text.
 const source=norm(item.when||"");if(source&&!norm(original).includes(source))return null;
 let r=source?task(source+" משימה",now,null):null;
 if(source&&(!r?.hasSchedule||r.error||r.task.title!=="משימה")){
  const fields=[item.date?"תאריך: "+item.date:"",item.time?"שעה: "+item.time:""].filter(Boolean);
  if(!fields.length)return null;
  r=task("משימה | "+fields.join(" | "),now,null);
  if(!r||r.error||!r.hasSchedule)return null;
  r.modelDate=true;
 }
 if(!source){if(/(?:[0-9]|מחר|היום|ביום|בשעה|בערב|בבוקר|בעוד|עוד\s)/.test(original))return null;r=task("משימה",now,null);}
 if(!r||r.error||!r.task.remind)return null;
 r.task.title=item.title;r.task.details=item.details||item.title;r.raw=item.title;r.modelDate=true;return r;
}
const api={parse,recognize,recognizeSchedule,modelItem};if(typeof module!=="undefined")module.exports=api;else root.MindQuickSave=api;
})(typeof window!=="undefined"?window:globalThis);
