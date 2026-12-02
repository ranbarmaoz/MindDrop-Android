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
function findDate(text,now){
 const r=findRelative(text,now);if(r)return r;
 let m=text.match(/(?:ב-?\s*)?(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/);
 if(m){let yr=m[3]?Number(m[3]):now.getFullYear();if(yr<100)yr+=2000;let d=new Date(yr,Number(m[2])-1,Number(m[1]));if(d.getDate()!==Number(m[1])||d.getMonth()!==Number(m[2])-1)return {invalid:true,match:m[0]};if(!m[3]&&d<day(now))d=new Date(yr+1,d.getMonth(),d.getDate());return {date:d,match:m[0]}}
 m=text.match(/מחרתיים|מחר|היום|הערב|הלילה/);if(m)return {date:days(now,m[0]==="מחרתיים"?2:m[0]==="מחר"?1:0),match:m[0]};
 const names=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];m=text.match(/(?:ביום|יום|ביום\s+|ב)\s*(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?:\s+הבא)?/);
 if(m){let diff=(names.indexOf(m[1])-now.getDay()+7)%7;if(!diff&&m[0].includes("הבא"))diff=7;return {date:days(now,diff),match:m[0],weekday:true}}
 return null;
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
function cleanTitle(text,parts){let title=text.replace(/^(?:בבקשה\s*)?(?:תזכיר(?:י)? לי|תזכורת|שים לי תזכורת|תעיר אותי|תקבע לי תזכורת)\s*[:,-]?\s*/,"");for(const p of parts)if(p)title=title.replace(p," ");return title.replace(/\b(?:בערב|בבוקר|בצהריים|בלילה)\b/g," ").replace(/(?:^|\s)(?:בבוקר|בערב|בצהריים|בלילה|וחצי|ורבע)(?=\s|$)/g," ").replace(/\s+/g," ").replace(/^[,\-\s]+|[,\-\s]+$/g,"").trim()||text}
function setTime(d,t){const x=day(d);x.setHours(t.h,t.min,0,0);return x}
function parse(input,now=new Date(),pending=null){
 const text=normalize(input);if(!text)return {kind:"ask",question:"מה להזכיר לך?",pending};
 const date=findDate(text,now);let time=findTime(text,!!pending);
 if(date?.invalid||time?.invalid)return {kind:"ask",question:"התאריך או השעה לא תקינים. מתי להזכיר לך?",pending:pending||{title:cleanTitle(text,[date?.match,time?.match]),...classify(text,true)}};
 const explicit=/תזכיר|תזכורת|שעון מעורר|תעיר|אזעקה/.test(text);
 const base=pending||{title:cleanTitle(text,[date?.match,time?.match]),...classify(text,!!date||!!time||explicit)};
 if(date?.relative){if(date.ms<=now.getTime())return {kind:"ask",question:"בחר מועד עתידי.",pending:base};return {kind:"task",task:{title:base.title,category:base.category,priority:base.priority,dueAt:date.ms,remind:true,status:"open"},tentative:false}}
 let target=date?.date||(pending?.date?new Date(pending.date):null);if(!target&&time){target=day(now);if(setTime(target,time)<=now)target=days(now,1)}
 if(target&&!time)return {kind:"ask",question:"באיזו שעה להזכיר לך?",pending:{...base,date:target.getTime()}};
 if(time&&target){let due=setTime(target,time);if(date?.weekday&&due<=now)due=setTime(days(target,7),time);if(due<=now){return {kind:"ask",question:"השעה הזאת כבר עברה. באיזו שעה או ביום אחר להזכיר?",pending:{...base,date:target.getTime()}}}
 return {kind:"task",task:{title:base.title,category:base.category,priority:base.priority,dueAt:due.getTime(),remind:true,status:"open"},tentative:!!time.tentative}}
 if(explicit||pending)return {kind:"ask",question:"מתי להזכיר לך?",pending:base};
 return {kind:"task",task:{...base,dueAt:null,remind:false,status:"open"},tentative:false}
}
const api={parse,classify,dateKey,normalize};if(typeof module!=="undefined")module.exports=api;else root.MindParser=api;
})(typeof window!=="undefined"?window:globalThis);
