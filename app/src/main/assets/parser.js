(function(root){
"use strict";
const nums={"אפס":0,"אחת":1,"אחד":1,"שתי":2,"שני":2,"שתיים":2,"שתים":2,"שניים":2,"שלוש":3,"שלושה":3,"ארבע":4,"ארבעה":4,"חמש":5,"חמישה":5,"שש":6,"שישה":6,"שבע":7,"שבעה":7,"שמונה":8,"תשע":9,"תשעה":9,"עשר":10,"עשרה":10,"אחת עשרה":11,"אחד עשר":11,"שתים עשרה":12,"שתיים עשרה":12,"שנים עשר":12,"שלוש עשרה":13,"שלושה עשר":13,"ארבע עשרה":14,"חמש עשרה":15,"שש עשרה":16,"שבע עשרה":17,"שמונה עשרה":18,"תשע עשרה":19,"עשרים":20,"שלושים":30,"ארבעים":40,"חמישים":50,"שישים":60};
const nPattern="(?:\\d{1,3}|"+Object.keys(nums).sort((a,b)=>b.length-a.length).join("|")+")";
function number(s){if(s==null)return NaN;return /^\d+$/.test(s)?Number(s):nums[s]}
function normalize(s){return (s||"").trim().replace(/[\u0591-\u05C7]/g,c=>c==="\u05BE"?"-":c==="\u05F3"?"'":c==="\u05F4"?'"':"").replace(/[–—−]/g,"-").replace(/\s+/g," ")}
function day(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate())}
function days(d,n){const x=day(d);x.setDate(x.getDate()+n);return x}
function months(d,n){const x=day(d),desired=x.getDate();x.setDate(1);x.setMonth(x.getMonth()+n);const end=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();x.setDate(Math.min(desired,end));return x}
function dateKey(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function findRelative(text,now){
 const start="(?:בעוד|עוד|תוך)\\s+(?:כ-?\\s*)?";
 let m=text.match(new RegExp(start+"(רבע|חצי)\\s+שעה"));
 if(m)return {ms:now.getTime()+(m[1]==="רבע"?15:30)*60000,match:m[0],relative:true};
 m=text.match(new RegExp(start+"("+nPattern+")?\\s*(דקות|דקה|שעתיים|שעות|שעה|ימים|יום|יומיים|שבועות|שבועיים|שבוע|חודשים|חודשיים|חודש|שנים|שנתיים|שנה)(?![\\u0590-\\u05ff])"));
 if(!m)return null;
 const unit=m[2];let n=m[1]?number(m[1]):/שעתיים|יומיים|שבועיים|חודשיים|שנתיים/.test(unit)?2:1;
 if(!Number.isFinite(n)||n<0)return null;
 if(/^דק/.test(unit))return {ms:now.getTime()+n*60000,match:m[0],relative:true};
 if(/^שע/.test(unit)&&!/^שנה/.test(unit)){const extra=text.slice((m.index||0)+m[0].length).match(/^\s+ו(חצי|רבע)(?![\u0590-\u05ff])/);return {ms:now.getTime()+n*3600000+(extra?(extra[1]==="חצי"?30:15)*60000:0),match:m[0]+(extra?.[0]||""),relative:true}};
 if(/^י/.test(unit))return {date:days(now,n),match:m[0]};
 if(/^שבוע/.test(unit))return {date:days(now,n*7),match:m[0]};
 if(/^חודש/.test(unit))return {date:months(now,n),match:m[0]};
 return {date:months(now,n*12),match:m[0]};
}
// User-facing calendar convention: "הבא" means the occurrence after the nearest weekday
// (today counts as the nearest occurrence if it is that weekday). "הקרוב" means the nearest.
// Use local calendar days, never a fixed millisecond offset across a daylight-saving change.
const weekdays=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
function correctWeekdays(input){
 const aliases={"ראשן":"ראשון","רשון":"ראשון","ראושן":"ראשון","שנ":"שני","שניי":"שני","שלשי":"שלישי","שליש":"שלישי","רבעי":"רביעי","רביע":"רביעי","חמשי":"חמישי","חמיש":"חמישי","ששי":"שישי","שיש":"שישי","שבתת":"שבת"};
 function dist(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]}
 const edits=[],ambiguous=[];
 function repair(w){if(weekdays.includes(w))return w;const flat=w.replace(/(.)\1+/g,"$1"),known=aliases[w]||aliases[flat]||(weekdays.includes(flat)?flat:null),choices=known?[known]:weekdays.filter(x=>dist(w,x)===1);if(choices.length===1){edits.push([w,choices[0]]);return choices[0]}if(choices.length>1)ambiguous.push({word:w,candidates:choices});return w}
 const text=String(input||"").split(/(\r?\n)/).map(line=>{const k=line.search(/(?:^|[|;,])\s*(?:פירוט|תיאור|הערות)\s*:/);let s=k<0?line:line.slice(0,k),tail=k<0?"":line.slice(k);s=s.replace(/(^|[\s,;:])((?:ליום|ביום|יום)\s+)([א-ת]{2,9})(?=$|[\s,;:.!?-])/g,(_,a,b,w)=>a+b+repair(w));s=s.replace(/(^|[\s,;:])([א-ת]{2,9})(?=\s+(?:הבא(?:ה)?|הקרוב(?:ה)?)(?=$|[\s,;:.!?-]))/g,(_,a,w)=>{if(weekdays.includes(w)||aliases[w])return a+repair(w);if(/^[בל]/.test(w))return a+w[0]+repair(w.slice(1));return a+repair(w)});return s+tail}).join("");
 return {text,edits,ambiguous};
}

const weekdayWord="(?:"+weekdays.join("|")+")";
const weekdayQualifier="(?:הבא(?:ה)?|הקרוב(?:ה)?)";
const weekdayPattern="(?:(?:(?:ליום|ביום|יום)\\s+|[בל]\\s*)"+weekdayWord+"(?:\\s+"+weekdayQualifier+")?|"+weekdayWord+"\\s+"+weekdayQualifier+")";
// Inside a full task title, prefer explicit day syntax or a qualifier so "לשני הילדים" is not a date.
const weekdayEmbeddedPattern="(?:(?:ליום|ביום|יום)\\s+"+weekdayWord+"(?:\\s+"+weekdayQualifier+")?|(?:[בל]\\s*)?"+weekdayWord+"\\s+"+weekdayQualifier+")";
function findWeekday(text,now){
 const m=text.match(new RegExp("(?:^|[\\s,;:])("+weekdayPattern+")(?=$|[\\s,;:.!?-])"));
 if(!m)return null;
 const parts=m[1].match(new RegExp("("+weekdayWord+")(?:\\s+("+weekdayQualifier+"))?$"));
 if(!parts)return null;
 const next=!!parts[2]?.startsWith("הבא"),delta=(weekdays.indexOf(parts[1])-now.getDay()+7)%7;
 return {date:days(now,delta+(next?7:0)),match:m[1],weekday:true,nextWeekday:next};
}
function formatDate(d){return "יום "+weekdays[d.getDay()]+" "+[String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join(".")}
function findDate(text,now){
 const r=findRelative(text,now);if(r)return r;
 let m=text.match(/(?:ב-?\s*)?(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/);
 if(m){let yr=m[3]?Number(m[3]):now.getFullYear();if(yr<100)yr+=2000;let d=new Date(yr,Number(m[2])-1,Number(m[1]));if(d.getDate()!==Number(m[1])||d.getMonth()!==Number(m[2])-1)return {invalid:true,match:m[0]};if(!m[3]&&d<day(now))d=new Date(yr+1,d.getMonth(),d.getDate());return {date:d,match:m[0]}}
 m=text.match(/מחרתיים|מחר|היום|הערב|הלילה/);if(m)return {date:days(now,m[0]==="מחרתיים"?2:m[0]==="מחר"?1:0),match:m[0]};
 return findWeekday(text,now);
}
function findTime(text,allowBare=false){
 let m=text.match(/(?:בשעה\s*|ב-?\s*)?(\d{1,2}):(\d{2})(?!\d)/);if(m){let h=Number(m[1]),min=Number(m[2]);if(h>23||min>59)return {invalid:true,match:m[0]};if(/בערב|אחר הצהריים|אחה.?צ|בלילה/.test(text)&&h<12)h+=12;return {h,min,match:m[0]}}
 m=text.match(new RegExp("(?:בשעה\\s*|ב-\\s*|ב\\s+)("+nPattern+")(?![\\d:./\\u0590-\\u05ff])"));
 if(!m)m=text.match(new RegExp("ב("+Object.keys(nums).sort((a,b)=>b.length-a.length).join("|")+")(?![\\u0590-\\u05ff])"));
 if(!m&&allowBare)m=text.match(new RegExp("^("+nPattern+")(?:\\s+(?:בבוקר|בערב|בצהריים|בלילה))?$"));
 if(m){let h=number(m[1]);if(!Number.isFinite(h)||h>23)return {invalid:true,match:m[0]};let min=0;if(/וחצי/.test(text))min=30;else if(/ורבע/.test(text))min=15;if(/בערב|אחר הצהריים|אחה.?צ|בלילה|בצהריים/.test(text)&&h>0&&h<12)h+=12;return {h,min,match:m[0]}}
 if(/לא משנה(?:\s+(?:לי|מה השעה|באיזו שעה|השעה))?|מתי שנוח|כל שעה/.test(text))return {h:12,min:0,match:text.match(/לא משנה(?:\s+(?:לי|מה השעה|באיזו שעה|השעה))?|מתי שנוח|כל שעה/)[0],tentative:true};
 return null;
}
function classify(text,hasTime){
 let category="other";const rules=[["work",/עבודה|שיעור|מערך|תלמיד|פיתוח|ישיבה|מנהל|אולפנ|הדרכה|מייל עבודה/i],["home",/בית|משפחה|ילדים|גן|מטבח|כלב|כלבים|חתול|קניות|מחסן/],["study",/לימוד|ללמוד|אנגלית|מבחן|קורס|תרגול/],["recovery",/החלמה|ספונסר|קבוצת NA|צעד (ארבע|חמש|[0-9])/i],["idea",/רעיון|חשבתי על|להמציא|אפליקציה/],["personal",/רופא|אישי|רכב|מוסך|ספורט|ספר|תור|לשלם/]];
 for(const [k,r] of rules)if(r.test(text)){category=k;break}
 if(/לימודים|קטגוריית לימודים/.test(text))category="study";
 let priority=/לא קריטי|לא חשוב/.test(text)?"low":/דחוף(?!\s+לא)|בהול|אסור לשכוח/.test(text)&&!/לא דחוף/.test(text)?"urgent":/חשוב/.test(text)||hasTime?"important":"low";
 return {category,priority}
}
function cleanTitle(text,parts){
 let title=text.replace(/^(?:בבקשה\s*)?(?:תזכיר(?:י)? לי|צור(?:י)? לי תזכורת|תיצור(?:י)? לי תזכורת|תזכורת|שים לי תזכורת|תקבע לי תזכורת|תעיר אותי|תוסיף לי משימה|תוסיפי לי משימה|שמור(?: לי)?(?: כמשימה)?|תשמור(?: לי)?(?: כמשימה)?|שמירה כמשימה)\s*[:,-]?\s*/,"");
 for(const p of parts)if(p)title=title.replace(p," ");
 return title.replace(/(?:^|\s)(?:בבוקר|בערב|בצהריים|בלילה|וחצי|ורבע|בלי תזכורת|ללא תזכורת|ללא מועד|דחוף וחשוב|חשוב אבל לא דחוף|לא קריטי)(?=\s|$|[,;.!?])/g," ").replace(/\s+/g," ").replace(/^[,\-\s]+|[,\-\s.!?]+$/g,"").trim();
}
function setTime(d,t){const x=day(d);x.setHours(t.h,t.min,0,0);return x}
function greeting(text){
 const t=text.replace(/[?!.,]+$/g,"").trim();
 if(/^(?:היי|הי|שלום|אהלן|הלו|בוקר טוב|ערב טוב|לילה טוב|מה המצב|מה נשמע|מה קורה|איך הולך|איך אתה|איך את|מה שלומך|מה שלומך היום)(?:\s+(?:מיינדרופ|minddrop|אחי))?$/i.test(t))return "היי! אני כאן כדי לפנות לך קצת מקום בראש. מה תרצה שאזכיר לך?";
 if(/^(?:תודה|תודה רבה|מעולה|סבבה|אחלה|יופי|סגור|אוקיי|בסדר גמור|תודה לך)$/i.test(t))return "בשמחה 💜 אני כאן כשתצטרך.";
 if(/^(?:מי את(?:ה)?|מה זה מיינדרופ|מה אתה עושה|מה את עושה|מה אפשר לעשות|איך זה עובד|איך משתמשים)(?:\s.*)?$/i.test(t))return "אני MindDrop. אפשר לכתוב לי משימות, רעיונות ותזכורות בשפה חופשית. למשל: תזכיר לי עוד שתי דקות להתקשר.";
 return null;
}
const taskWords=/(?:^|\s)(?:ל(?:לכת|קנות|שלם|התקשר|בדוק|הכין|סדר|עשות|למוד|כתוב|שלוח|הוציא|הביא|אסוף|דבר|קבוע|חדש|נקות|הזמין|פתור|הגיש|טפל|פגוש|נסוע|הגיע|צאת|קחת|סיים|תחיל|ארגן|עדכן|זכור|שתות|אכול|נוח|התאמן|קשור|שנות|חתום|בטל|בקר|החזיר|מסור|העביר|הדליק|כבות|קרוא|הדפיס|קלוט|החליף|תקן|שטוף|עבוד|הפעיל|הוריד|העלות|הקשיב|חפש|הזכיר|רשום|התכונן|קפוץ|הירשם|היכנס|מנות|הזין|צלם|קבל|בקש|ענה|החזיק|בדיקה))(?![\u0590-\u05ff])|(?:^|\s)(?:קניות|פגישה|תור|שיעור|מבחן|ישיבה|ראיון|משמרת|חידוש|תשלום|איסוף|בדיקה|משימה|רעיון|הכנת|סידור|שיחת|שיחה)(?![\u0590-\u05ff])/;
const explicitWords=/תזכיר(?:י)? לי|תזכורת|שעון מעורר|תעיר אותי|אזעקה|תוסיף לי משימה|תוסיפי לי משימה|שמור(?: לי)? כמשימה/;
const noAlarm=/(?:^|\s)(?:בלי תזכורת|ללא תזכורת|ללא מועד|בלי שעה|שמור כמשימה|רק משימה)(?:$|\s|[.!?])/;
// Split explicit or naturally explained requests into a short label and user-supplied detail.
function content(text,parts){
 const raw=cleanTitle(text,parts).replace(/^(?:כותרת|משימה)\s*:\s*/,"").trim();
 const explicit=raw.match(/^(.*?)\s*[,;]?\s*(?:פירוט|תיאור|הערות|מלל)\s*:\s*(.+)$/);
 if(explicit)return {title:explicit[1].trim().replace(/[,;]+$/,""),details:explicit[2].trim()};
 const explained=raw.match(/^(.+?)(?:\s+|[,;]\s*)(?:על|בנוגע ל|בקשר ל|לגבי|בנושא|כדי|כי|ולוודא|ולשאול|ולבדוק|שכולל|לפרט)\s+(.+)$/);
 if(explained&&explained[1].trim().length>2&&explained[2].trim().length>=3)return {title:explained[1].trim(),details:raw};
 const clause=raw.match(/^(.+?)[,;]\s+(.+)$/);
 if(clause&&clause[1].trim().length>2&&clause[2].trim().length>=3&&!/^(?:בבקשה|תודה)$/.test(clause[2]))return {title:clause[1].trim(),details:raw};
 return {title:raw,details:""};
}
function taskResult(base,at,tentative=false){return {kind:"task",task:{title:base.title,details:base.details,category:base.category,priority:base.priority,dueAt:at,remind:at!==null&&!base.noAlarm,status:"open"},tentative}}
function ask(base,question,extra={}){return {kind:"ask",question,pending:{...base,...extra}}}
function parse(input,now=new Date(),pending=null){
 const correction=correctWeekdays(input);if(correction.ambiguous.length)return {kind:"reply",text:"לאיזה יום התכוונת? "+correction.ambiguous[0].candidates.join(" או "),pending};const text=normalize(correction.text);if(!text)return {kind:"reply",text:"מה תרצה שאזכיר לך?",pending};
 if(/(?:אפשר|יכול|יכולה|ניתן|איך).*(?:כמה|מספר|יותר מתזכורת אחת|הרבה).*(?:תזכורות|משימות)/.test(text))return {kind:"reply",text:"כרגע אפשר להגדיר תזכורת אחת בכל פעם. אחרי שנשלים את הפרטים שלה, אפשר להוסיף את הבאה.",pending};
 const chat=greeting(text);if(chat)return {kind:"reply",text:chat,pending};
 const explicit=explicitWords.test(text),noTime=noAlarm.test(text);
 let date=findDate(text,now),time=findTime(text,!!pending);
 // A bare '10 בבוקר, על ...' is a valid combined follow-up.
 if(!time&&pending){const bare=text.match(new RegExp("^("+nPattern+")(?:\\s+(בבוקר|בערב|בצהריים|בלילה))?(?=\\s*[,;]|\\s+(?:על|פירוט|בנושא|לגבי)\\s)"));if(bare){const h=number(bare[1]);time=h<=23?{h:h<12&&/בערב|בצהריים|בלילה/.test(bare[2]||"")?h+12:h,min:0,match:bare[0]}:{invalid:true,match:bare[0]}}}
 // When only details are missing, words like "מחר" inside the explanation are not a reschedule.
 if(pending?.needsDetails&&!pending.needsDate&&!pending.needsTime&&!pending.needsTitle&&!/^(?:שנה|תשנה|תשני|דחה|תדחה|במקום|מועד חדש|שינוי מועד)(?:\s|$)/.test(text)){
  if(!explicit){date=null;time=null;}
 }
 const residual=content(text,[date?.match,time?.match]);let base=pending?{...pending}:{...residual,...classify(text,!!date||!!time||explicit),needsTitle:!residual.title};
 base.details=base.details||"";
 if(!pending){
  if(!explicit&&/^(?:מה|איך|למה|מתי|איפה|האם|איזה|מי|כמה)(?:\s|$)/.test(text))return {kind:"reply",text:"אני כאן בשביל משימות ותזכורות. כתוב לי מה ומתי.",pending:null};
  if(!explicit&&!taskWords.test(residual.title)&&!noTime&&!/^כותרת\s*:/.test(text)){
   if(date||time)base={title:"",details:"",...classify(text,true),needsTitle:true};
   else if(residual.title.length>=2&&residual.title.length<=80&&/[א-תA-Za-z]/.test(residual.title)&&!/^(?:בלה(?: בלה)*|חח+|מה|אה|אממ+)[.!?]*$/.test(residual.title)&&!/[?]$/.test(text)){
    return ask({...base,needsTitle:false,needsDetails:true,needsDate:true,needsTime:true},"האם ״"+residual.title+"״ היא כותרת המשימה? אם כן, כתוב לי את המועד ואת הפירוט.");
   }else return {kind:"reply",text:"לא הצלחתי להבין אם זו משימה. כתוב לי מה תרצה לעשות או מה להזכיר לך.",pending:null};
  }
 }else if(base.needsTitle){
  if(residual.title&&!noTime&&!/\?$/.test(text)){base.title=residual.title;base.details=residual.details||base.details;base.needsTitle=false;Object.assign(base,classify(base.title,true));}
 }else{
  const detailText=cleanTitle(text,[date?.match,time?.match]).replace(/^(?:פירוט|תיאור|מלל|הערות)\s*:\s*/,"").trim();
  if(/^(?:אין (?:לי )?(?:עוד |יותר )?פירוט(?: נוסף)?|אין עוד מה לפרט|אין מעבר לכותרת|זה כל הפירוט|זה הכל|זה הכול|כמו בכותרת)$/.test(detailText)){
   base.details=base.title;base.detailsConfirmed=true;
  }else if(detailText&&!noTime&&!/^(?:לא משנה|לא יודע|לא יודעת|כן|לא|סתם|בסדר)$/.test(detailText)&&!/^[\d :./-]+$/.test(detailText)&&!/\?$/.test(detailText)){
   // Explicit title changes are allowed during follow-up; otherwise new content is the explanation.
   if(/^כותרת\s*:/.test(text)){base.title=residual.title||base.title;if(residual.details)base.details=residual.details;}
   else if(!base.details||base.needsDetails){base.details=residual.details||detailText;}
   else if(/^פירוט\s*:/.test(text)){base.details=detailText;}
  }
 }
 if(noTime)base.noAlarm=true;
 if(date?.invalid||time?.invalid)return ask(base,"התאריך או השעה לא תקינים. מה המועד הנכון?");
 if(date?.relative){base.exactAt=date.ms;delete base.date;delete base.time;}
 else if(date?.date){base.date=date.date.getTime();base.weekday=!!date.weekday;delete base.exactAt;}
 if(time){base.time=time;if(!date?.relative&&base.exactAt){base.date=day(new Date(base.exactAt)).getTime();delete base.exactAt;}}
 if(base.title&&base.title.length>1000)return ask({...base,title:"",needsTitle:true},"הכותרת ארוכה מדי. מה הכותרת הקצרה של המשימה?");
 if(base.details.length>2000)return ask({...base,details:"",needsDetails:true},"הפירוט ארוך מ-2,000 תווים. אפשר לקצר אותו?");
 let at=base.exactAt||null;
 if(!at&&base.date&&base.time){at=setTime(new Date(base.date),base.time).getTime();if(base.weekday&&at<=now.getTime())at=setTime(days(new Date(base.date),7),base.time).getTime();}
 if(at!==null&&at<=now.getTime()&&!base.noAlarm){
  delete base.exactAt;delete base.time;at=null;
  if(base.date&&base.date<day(now).getTime())delete base.date;
  base.weekday=false;
 }
 const needsTitle=!base.title||!!base.needsTitle,needsDetails=!base.details,needsDate=!base.noAlarm&&!at&&!base.date,needsTime=!base.noAlarm&&!at&&!base.time;
 const state={...base,needsTitle,needsDetails,needsDate,needsTime};
 if(needsTitle)return ask(state,"מה הכותרת או המשימה עצמה? אפשר גם לכתוב את הפירוט יחד איתה.");
 if(needsDate||needsTime||needsDetails){
  const questions=[];
  if(needsDate&&needsTime)questions.push("באיזה יום ובאיזו שעה להזכיר לך?");
  else if(needsDate)questions.push("באיזה יום להזכיר לך?");
  else if(needsTime)questions.push(base.date?"זיהיתי את התאריך ל"+formatDate(new Date(base.date))+". באיזו שעה להזכיר לך?":"באיזו שעה להזכיר לך?");
  if(needsDetails)questions.push("מה חשוב שאכתוב בפירוט של ״"+base.title+"״?");
  return ask(state,questions.join(" "));
 }
 return taskResult(state,at,!!base.time?.tentative);
}
const api={parse,classify,dateKey,normalize,correctWeekdays,number,findDate,findWeekday,weekdayPattern,weekdayEmbeddedPattern,formatDate,findTime,greeting};if(typeof module!=="undefined")module.exports=api;else root.MindParser=api;
})(typeof window!=="undefined"?window:globalThis);
