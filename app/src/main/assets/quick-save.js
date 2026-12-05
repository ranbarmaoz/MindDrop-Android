// Explicit fast capture. No AI, inference from task titles, DB writes or chat state.
(function(root){
"use strict";
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const C=typeof module!=="undefined"?require("./conversation.js"):root.MindConversation;
const trigger=/^שמירה\s+מהירה(?=$|[\s:])/;
const MAX=50;
const months=["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
const weekdays=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
const ord=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שביעי","שמיני","תשיעי","עשירי","אחד עשר","שנים עשר"];
const cardinal=["אחד","שניים","שלושה","ארבעה","חמישה","שישה","שבעה","שמונה","תשעה","עשרה","אחד עשר","שנים עשר","שלושה עשר","ארבעה עשר","חמישה עשר","שישה עשר","שבעה עשר","שמונה עשר","תשעה עשר","עשרים","עשרים ואחד","עשרים ושניים","עשרים ושלושה","עשרים וארבעה","עשרים וחמישה","עשרים ושישה","עשרים ושבעה","עשרים ושמונה","עשרים ותשעה","שלושים","שלושים ואחד"];
const words=Object.fromEntries([...cardinal.map((v,i)=>[v,i+1]),...ord.map((v,i)=>[v,i+1]),["שני",2],["שני עשר",12],["שניים עשר",12]]);
const wordPattern=Object.keys(words).sort((a,b)=>b.length-a.length).join("|");
const dd="(?:\\d{1,2}|ה?(?:"+wordPattern+"))";
const mm="(?:\\d{1,2}|ה?(?:"+ord.join("|")+"|"+months.join("|")+"))";
const datePatterns=[
 "(?:בתאריך\\s*|ב-\\s*)?\\d{4}-\\d{1,2}-\\d{1,2}",
 "(?:בתאריך\\s*|ב-\\s*|ב)?\\d{1,2}\\s*[./-]\\s*\\d{1,2}(?:\\s*[./-]\\s*\\d{2,4})?",
 "(?:בתאריך\\s*|ב-\\s*|ב)?"+dd+"\\s+(?:ל(?:חודש\\s+)?|ב\\s*|בחודש\\s+)"+mm+"(?:\\s+(?:בשנת\\s+)?\\d{4})?(?![\\d:])",
 "(?:בתאריך\\s*|ב-\\s*|ב)?"+dd+"\\s+לחודש(?:\\s+הזה)?",
 "(?:ל|ב)?(?:מחרתיים|מחר|היום|הערב|הלילה)",
 "(?:ליום|ביום|יום)\\s+(?:"+weekdays.join("|")+")(?:\\s+הבא(?:ה)?)?",
 "(?:ל|ב)(?:"+weekdays.join("|")+")(?:\\s+הבא(?:ה)?)?",
 "(?:בעוד|עוד|תוך)\\s+(?:\\d{1,3}\\s+|(?:"+wordPattern+")\\s+)?(?:ימים|יום|יומיים|שבועות|שבועיים|שבוע|חודשים|חודשיים|חודש|שנים|שנתיים|שנה)"
];
const period="(?:בבוקר|בצהריים|אחר הצהריים|אחה[\"']?צ|אחר הצהרים|בערב|בלילה)";
const timeWords=[...Object.keys(words), "אפס","אחת","שתיים","שתים","שלוש","ארבע","חמש","שש","שבע","תשע","עשר","אחת עשרה","שתים עשרה","שתיים עשרה","שלוש עשרה","ארבע עשרה","חמש עשרה","שש עשרה","שבע עשרה","שמונה עשרה","תשע עשרה"].sort((a,b)=>b.length-a.length).join("|");
const relativePatterns=["(?:בעוד|עוד|תוך)\\s+(?:רבע|חצי)\\s+שעה","(?:בעוד|עוד|תוך)\\s+(?:\\d{1,3}\\s+|(?:"+wordPattern+")\\s+)?(?:דקות|דקה|שעתיים|שעות|שעה)(?:\\s+ו(?:חצי|רבע))?"];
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
 const s=norm(raw).replace(/^(?:בתאריך\s*|ב-\s*)/,"");
 let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
 if(m)return exactDate(+m[1],+m[2],+m[3]);
 m=s.match(/^ב?(\d{1,2})\s*[./-]\s*(\d{1,2})(?:\s*[./-]\s*(\d{2,4}))?$/);
 if(m)return calendar(+m[1],+m[2],m[3]?+m[3]:null,now);
 m=s.match(new RegExp("^ב?("+dd+")\\s+(?:ל(?:חודש\\s+)?|ב\\s*|בחודש\\s+)("+mm+")(?:\\s+(?:בשנת\\s+)?(\\d{4}))?$"));
 if(m){const month=months.indexOf(m[2].replace(/^ה/,""))+1||val(m[2]);return calendar(val(m[1]),month,m[3]?+m[3]:null,now)}
 m=s.match(new RegExp("^ב?("+dd+")\\s+לחודש(?:\\s+(הזה))?$"));
 if(m){const n=val(m[1]);return exactDate(now.getFullYear(),now.getMonth()+1,n)}
 const relative=s.replace(/^ל(?=מחר|היום|הערב|הלילה|יום)/,"").replace(/^ב(?=מחר|היום|הערב|הלילה)/,"");
 const weekday=relative.match(/^(?:ליום|ביום|יום|ב|ל)\s*(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?:\s+(הבא(?:ה)?))?$/);
 if(weekday){const d=dateOnly(now);let delta=(weekdays.indexOf(weekday[1])-d.getDay()+7)%7;if(delta===0&&weekday[2])delta=7;d.setDate(d.getDate()+delta);return d}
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
 title=clean(title.replace(/^(?:תזכיר(?:י)? לי|תזכורת|שעון מעורר|שמור(?: לי)?)\s*[:,-]?\s+/,""));
 for(let i=0;i<8;i++){
  let found=edge(title,["(?:בלי|ללא)\\s+(?:צלצול|תזכורת|שעון מעורר|שעה)"]);
  if(found){silent=true;title=found.rest;continue}
  found=edge(title,relativePatterns);
  if(found){const r=P.findDate(found.raw,now);if(!r?.relative||!Number.isFinite(r.ms)||r.ms<=+now)return {error:"מועד יחסי לא תקין: "+found.raw};if(exact!==null&&exact!==r.ms)return {error:"שני מועדים יחסיים שונים"};exact=r.ms;title=found.rest;continue}
  found=edge(title,datePatterns)||embedded(title,datePatterns.slice(0,4));
  if(found){const d=parseDate(found.raw,now);if(!d)return {error:"תאריך לא תקין: "+found.raw};if(date&&+date!==+d)return {error:"שני תאריכים שונים"};date=d;title=found.rest;continue}
  found=edge(title,timePatterns)||embedded(title,[timePatterns[0],timePatterns[3]]);
  // A bare hour is safe only with an explicit separator; "20 טיפות" is a title.
  if(!found){const bare=title.match(/^(\d{1,2})\s*[-|:]\s+(.+)$/);if(bare)found={raw:bare[1],rest:bare[2]}}
  if(found){const t=parseTime(found.raw);if(!t)return {error:"שעה לא תקינה: "+found.raw};if(time&&(t.h!==time.h||t.min!==time.min))return {error:"שתי שעות שונות"};time=t;title=found.rest;continue}
  break;
 }
 title=clean(title);
 if(/(?:^|\s)(?:בתאריך\s*|בשעה\s*)?(?:\d+[./]\d+(?:[./]\d+)?|\d+:\d+|\d{4}-\d+-\d+)(?=$|[\s,;:.!?-])/.test(title))return {error:"נשאר תאריך או שעה שלא ניתן לפרש; אפשר לכתוב בשדה נפרד"};
 if(!title||!/[א-תa-z]/i.test(title)||title.length>1000)return {error:"חסרה כותרת תקינה למשימה"};
 if(details.length>2000)return {error:"הפירוט ארוך מ-2,000 תווים"};
 if(exact!==null&&(time||date||sharedDate))return {error:"מועד יחסי מדויק ותאריך או שעה נוספים באותה משימה"};
 const at=exact===null?new Date(date||sharedDate||dateOnly(now)):new Date(exact);
 if(exact!==null)time={h:at.getHours(),min:at.getMinutes()};else at.setHours(time?.h??12,time?.min??0,0,0);
 if(time&&(at.getHours()!==time.h||at.getMinutes()!==time.min))return {error:"השעה אינה קיימת בתאריך הזה (מעבר שעון)"};
 return {task:{title,details:details||title,category:cat,priority:pri,dueAt:+at,remind:!!time&&!silent&&+at>+now,status:"open"},past:!!time&&!silent&&+at<=+now,dateOnly:!time};
}
function parse(input,now=new Date()){
 const raw=String(input||"").trim();if(!trigger.test(raw))return null;
 let body=raw.replace(trigger,"").replace(/^\s*:\s*/,"").trim();
 let lines=body.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),shared=null,expected=null;
 if(lines.length>1){
  const header=norm(lines[0]).replace(/:$/,"").trim();
  const dateHeader=header.replace(/^(?:תאריך|לכל המשימות)\s*:\s*/,"");
  shared=onlyDate(dateHeader,now);
  if(shared)lines.shift();
  else if(/^(?:תאריך|לכל המשימות)\s*:/.test(header))return {errors:["תאריך משותף לא תקין"]};
 }
 if(lines.length&&/^\d{1,2}\s+משימות\s*:$/.test(lines[0]))expected=Number(lines.shift().match(/^\d+/)[0]);
 // Semicolons separate tasks unless they introduce a labeled description.
 lines=lines.flatMap(l=>/\b(?:details)\s*:|(?:פירוט|תיאור|הערות)\s*:/.test(l)?[l]:l.split(/;\s*/)).map(s=>s.trim()).filter(Boolean);
 if(!lines.length)return {errors:["לא נמצאו משימות. כתוב ״שמירה מהירה:״ ואחריה משימה בכל שורה."]};
 if(lines.length>MAX)return {errors:["אפשר לשמור עד 50 משימות בכל הודעה."]};
 if(expected!==null&&expected!==lines.length)return {errors:["הוצהרו "+expected+" משימות אבל נמצאו "+lines.length+"."]};
 const items=[],errors=[];
 lines.forEach((line,i)=>{const item=task(line,now,shared);if(item.error)errors.push("שורה "+(i+1)+": "+item.error+" (״"+line+"״)");else items.push(item)});
 return errors.length?{errors}:{items};
}
const api={parse};if(typeof module!=="undefined")module.exports=api;else root.MindQuickSave=api;
})(typeof window!=="undefined"?window:globalThis);
