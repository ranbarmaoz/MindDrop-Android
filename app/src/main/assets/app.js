(function(){
"use strict";
const $=id=>document.getElementById(id), native=window.MindDropNative;
const cats={work:{name:"עבודה",icon:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>'},home:{name:"בית ומשפחה",icon:'<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>'},study:{name:"לימודים",icon:'<path d="M12 6C9 3 5 3 3 4v15c3-1 6 0 9 2 3-2 6-3 9-2V4c-3-1-6 0-9 2ZM12 6v15"/>'},recovery:{name:"החלמה",icon:'<path d="M12 20 4.7 12.6a5 5 0 0 1 7.3-6.8 5 5 0 0 1 7.3 6.8Z"/>'},personal:{name:"אישי",icon:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'},idea:{name:"רעיונות",icon:'<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0l-1 2H9Z"/>'},other:{name:"אחר",icon:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'}};
const priorities={urgent:"דחוף וחשוב",important:"חשוב אבל לא דחוף",low:"לא קריטי"};
const statusNames={scheduled:"צלצול מתוזמן",ringing:"מצלצל כעת",stopped:"הצלצול נעצר",cancelled:"התזכורת בוטלה",permission:"נדרשת הרשאה להפעלת צלצול",failed:"הצלצול לא תוזמן",missed:"מועד הצלצול חלף",none:"לא הוגדר צלצול"};
function getCloud(){try{return native?.accountState?JSON.parse(native.accountState()):{scope:"guest",signedIn:false,version:"3.0",guestCount:0}}catch{return {scope:"guest",signedIn:false,version:"3.0",guestCount:0}}}
let cloud=getCloud(),scope=cloud.scope||"guest",importPending=false;
const scoped=(key,who=scope)=>who==="guest"?key:who+"."+key;
const safe=(key,def,who=scope)=>{try{return JSON.parse(localStorage.getItem(scoped(key,who))||"null")??def}catch{return def}};
const persist=(key,v)=>{try{localStorage.setItem(scoped(key),JSON.stringify(v))}catch{}};
let theme=safe("minddrop.theme","system");let tasks=[],messages=safe("minddrop.chat",[]),pending=safe("minddrop.pending",null),mode=safe("minddrop.mode","auto"),current="chat",editId=null,completed=false,permissions={exact:false,notifications:false,fullScreen:false},toastTimer,deleteTarget=null;
let aiState={status:"unavailable"},aiRequest=null,aiSequence=0;
function localState(){try{return native?.aiState?JSON.parse(native.aiState()):{status:"unavailable"}}catch{return {status:"unavailable"}}}
function aiButton(){
 if(aiState.status==="downloading"){try{aiState=JSON.parse(native.aiCancelDownload());renderAi()}catch{tell("לא ניתן לבטל את ההורדה.")};return}
 if(["ready","verifying","unavailable"].includes(aiState.status))return;
 if(!$("aiSetup").open)$("aiSetup").showModal();
}
function renderAi(){
 const state=aiState.status||"unavailable",active=state==="ready",down=state==="downloading",verify=state==="verifying",visible=state!=="unavailable"&&!active;
 $("aiBanner").classList.toggle("hidden",!visible);$("aiProgress").classList.toggle("hidden",!down&&!verify);
 $("aiProgress").value=aiState.percent||0;
 $("aiBannerTitle").textContent=down?"התקנת AI מקומי":verify?"בדיקת תקינות המודל":"שדרוג לשיחה חכמה";
 $("aiBannerDetail").textContent=down?(aiState.message||"מוריד מודל")+" · "+(aiState.percent||0)+"%":verify?"בינתיים אפשר להמשיך בשיחה":aiState.message||"הורדה חד-פעמית · כ-2.6GB";
 $("aiAction").textContent=down?"ביטול":verify?"מאמת...":"הפעל";$("aiAction").disabled=verify;
 $("aiSettingsState").textContent=active?"מוכן · עובד ללא אינטרנט":aiState.message||"הורדה חד-פעמית · כ-2.6GB";
 $("aiSettingsAction").textContent=active?"AI מקומי פעיל":down?"בטל הורדה":verify?"מאמת...":"הפעל AI מקומי";
 $("aiSettingsAction").disabled=active||verify||state==="unavailable";
 $("chatStatus").textContent=aiRequest?"כותבת...":active?(aiState.busy?"AI מקומי · מעבד ברקע":"AI מקומי · פרטי"):down?"מורידה AI · מצב בסיסי":"הראש שלך קצת יותר שקט";
 $("send").disabled=!!aiRequest;$("mic").disabled=!!aiRequest;
}
function pollAi(){const before=aiState.status;aiState=localState();renderAi();if(before!=="ready"&&aiState.status==="ready")tell("הבינה המלאכותית המקומית מוכנה!")}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function button(label,cls,fn){const b=node("button",cls,label);b.type="button";b.addEventListener("click",fn);return b}
function tell(text){const t=$("toast");t.textContent=text;t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),4400)}
let feedbackTimer;
function actionFeedback(kind,title){
 const panel=$("actionFeedback"),icon=$("feedbackIcon");panel.dataset.kind=kind;
 icon.innerHTML=kind==="done"?'<svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>':'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6M14 10v6"/></svg>';
 $("feedbackTitle").textContent=kind==="done"?"המשימה בוצעה!":"המשימה נמחקה";
 $("feedbackDetail").textContent=title||"";panel.classList.remove("hidden");clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>panel.classList.add("hidden"),3400);
 try{native?.playFeedback?.(kind)}catch{}
}
function doneTask(id){
 const t=tasks.find(x=>x.id===id);if(!t)return;
 const done=t.status!=="done";
 try{save({...t,status:done?"done":"open",remind:false});if($("editor").open)$("editor").close();refresh();if(done)actionFeedback("done",t.title);else tell("המשימה נפתחה מחדש");}
 catch(e){if($("editor").open)$("editInfo").textContent=e.message;else tell(e.message)}
}
function completeButton(t,cls="quick-complete"){const b=button(t.status==="done"?"פתח מחדש":"בוצע",cls,()=>doneTask(t.id));b.setAttribute("aria-label",(t.status==="done"?"פתח מחדש: ":"סמן כבוצע: ")+t.title);const ico=node("span","complete-icon",t.status==="done"?"↶":"✓");b.prepend(ico);return b}
function readTasks(){try{tasks=native?JSON.parse(native.tasks()):safe("minddrop.preview",[]);permissions=native?JSON.parse(native.permissions()):{exact:false,notifications:false,fullScreen:false}}catch{tell("לא ניתן לטעון את הנתונים.")}}
function save(t){let result;if(native){result=JSON.parse(native.save(JSON.stringify({...t,scope})));if(result.error)throw Error(result.error)}else{const old=tasks.find(x=>x.id===t.id);result={...t,id:old?.id||crypto.randomUUID(),createdAt:old?.createdAt||Date.now(),alarmState:t.remind?"failed":"none"};tasks=[...tasks.filter(x=>x.id!==result.id),result];persist("minddrop.preview",tasks)}readTasks();return result}
let deleteRequest=null;
window.deleteResult=(id,result)=>{if(!deleteRequest||deleteRequest.id!==id)return;const req=deleteRequest;deleteRequest=null;if(result.error)req.reject(Error(result.error));else req.resolve()};
async function remove(id){if(native){if(native.removeAsync){await new Promise((resolve,reject)=>{deleteRequest={id,resolve,reject};try{native.removeAsync(id,scope)}catch(e){deleteRequest=null;reject(e)}})}else{const r=JSON.parse(native.remove(id));if(r.error)throw Error(r.error)}}else{tasks=tasks.filter(t=>t.id!==id);persist("minddrop.preview",tasks)}readTasks()}
function formatted(at){if(!at)return "ללא מועד";const d=new Date(at);return d.toLocaleDateString("he-IL",{weekday:"long"})+" · "+[String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join(".")+" · "+d.toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false})}
function detailBlock(t){const el=node("details","task-details");el.append(node("summary","","פירוט המשימה"),node("p","",t.details||"טרם הוזן פירוט למשימה הישנה."));return el}
function plannedDate(e){if(e.task)return formatted(e.task.dueAt);const p=e.pending||{};if(p.exactAt)return formatted(p.exactAt);if(p.date&&p.time){const d=new Date(p.date);d.setHours(p.time.h,p.time.min,0,0);return formatted(d.getTime())}if(p.noAlarm)return "ללא צלצול";if(p.date)return new Date(p.date).toLocaleDateString("he-IL",{weekday:"long",day:"numeric",month:"numeric",year:"numeric"})+" · חסרה שעה";if(p.time)return "חסר תאריך · "+String(p.time.h).padStart(2,"0")+":"+String(p.time.min).padStart(2,"0");return "חסר מועד"}
function renderDraft(wrap){
 if(!pending)return;
 const s=MindConversation.migrate(pending);if(!s)return;
 const panel=node("section","draft-panel");panel.setAttribute("aria-label","סיכום טיוטה");panel.append(node("div","draft-label","טיוטה · עדיין לא נשמרה"),node("strong","draft-heading",s.items.length+" "+(s.items.length===1?"משימה":"משימות")+(s.expected!==null&&s.expected!==s.items.length?" מתוך "+s.expected:"")));
 for(const [idx,e] of s.items.entries()){
  const t=e.task||e.pending||{},row=node("div","draft-row"),top=node("div","draft-top");
  top.append(node("span","draft-num",String(idx+1)),node("strong","",t.title||e.raw||"חסרה כותרת"),button("עריכה","draft-edit",()=>send("ערוך משימה "+(idx+1))));
  row.append(top,node("div","draft-time",plannedDate(e)));
  if(t.details)row.append(node("p","draft-detail",t.details));else row.append(node("div","draft-missing","חסר פירוט"));
  if(e.tentative)row.append(node("div","draft-time","12:00 כברירת מחדל"));
  if(e.past)row.append(node("p","draft-missing","המועד המקורי כבר עבר: "+e.raw));
  else if(e.pending?.needsDate||e.pending?.needsTime)row.append(node("p","draft-missing","יש להשלים או לתקן את המועד"));
  panel.append(row)
 }
 const actions=node("div","draft-actions");
 if(s.phase==="review")actions.append(button(s.items.length===1?"אישור ושמירה":"אישור ושמירת "+s.items.length+" משימות","primary",()=>send("אישור ושמירה")));
 else if(s.phase==="count")actions.append(button("אשר מספר משימות","primary",()=>send("אשר מספר משימות")));
 else if(s.collecting)actions.append(button("סיימתי לשלוח","chip",()=>send("סיימתי")));
 else if(s.phase==="clarify"){
  const active=s.items[MindConversation.firstIncomplete(s)],p=active?.pending;
  if(active?.question)panel.append(node("p","draft-question",active.question));
  if(p?.needsTime&&p.date)actions.append(button("לא משנה, 12:00","chip",()=>send("לא משנה")));
  if(p?.needsDetails)actions.append(button(s.items.length>1?"השתמש בכותרות כפירוט":"אין פירוט נוסף","chip",()=>send(s.items.length>1?"השתמש בכותרות כפירוט":"אין פירוט נוסף")));
  if(p?.needsDate||p?.needsTime)actions.append(button("שמור כמשימה ללא צלצול","chip",()=>send("בלי תזכורת")));
 }
 actions.append(button("ביטול טיוטה","chip",()=>send("בטל")));panel.append(actions);wrap.append(panel)
}
function inputDate(at){if(!at)return "";const d=new Date(at);return MindParser.dateKey(d)+"T"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}
function addMessage(m){messages.push({...m,at:m.at||Date.now()});if(messages.length>120)messages=messages.slice(-120);persist("minddrop.chat",messages);renderChat(true)}
function renderChat(force=false){const wrap=$("messages"),scroll=$("scroll"),nearBottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<70,oldScroll=scroll.scrollTop;wrap.replaceChildren();let previousDay="";for(const m of messages){if(m.at){const d=new Date(m.at),key=MindParser.dateKey(d);if(key!==previousDay){previousDay=key;wrap.append(node("div","message-day",key===MindParser.dateKey(new Date())?"היום":d.toLocaleDateString("he-IL",{day:"numeric",month:"long",year:"numeric"})))}}const b=node("div","bubble "+(m.role==="user"?"user":"bot"));if(m.taskId){const t=tasks.find(x=>x.id===m.taskId);if(t){b.classList.add("task");const state=t.status==="done"?"בוצע":t.alarmState==="scheduled"?"התזכורת נקבעה":t.remind?statusNames[t.alarmState]||"הצלצול לא תוזמן":"המשימה נשמרה";b.append(node("div","status "+(t.remind&&["failed","permission","missed"].includes(t.alarmState)?"warn":""),state),node("span","task-title",t.title),node("div","time",formatted(t.dueAt)));if(m.tentative)b.append(node("div","time","בחרתי 12:00 כברירת מחדל"));b.append(detailBlock(t));const footer=node("div","task-card-footer");footer.append(node("span","category-tag",cats[t.category]?.name||"אחר"),completeButton(t,"chat-complete"),button("עריכה","chip",()=>edit(t.id)));b.append(footer);if(t.alarmState==="permission")b.append(button("הפעל הרשאות","chip",showSetup))}else continue}else b.append(node("div","message-text",m.text||""));if(m.at){const stamp=node("span","message-stamp",new Date(m.at).toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false}));b.append(stamp)}wrap.append(b)}
 if(aiRequest){const typing=node("div","bubble bot typing");typing.setAttribute("aria-label","MindDrop כותבת");typing.append(node("i"),node("i"),node("i"),node("span","","כותבת..."),button("מצב בסיסי","chip",()=>fallbackAi("ממשיכה במצב התזכורות הבסיסי.")));wrap.append(typing)}
 renderDraft(wrap);
 $("welcome").classList.toggle("hidden",messages.length>0); $("chatDay").classList.add("hidden");if(force||nearBottom)requestAnimationFrame(scrollBottom);else scroll.scrollTop=oldScroll;
}
function scrollBottom(){const scroll=$("scroll");if(scroll)scroll.scrollTop=scroll.scrollHeight}
function resizeInput(){const el=$("input");el.style.height="auto";el.style.height=Math.min(el.scrollHeight,window.innerHeight<530?67:88)+"px";requestAnimationFrame(scrollBottom)}
function send(text){text=(text||"").trim();if(!text)return;if(aiRequest){tell("רגע, אני עדיין מעבדת את ההודעה הקודמת.");return}addMessage({role:"user",text});
 const at=new Date();
 try{
  if(aiState.status==="ready"&&!aiState.busy&&native?.aiAsk&&MindAi.useModel(text,pending)){
   const id=String(Date.now())+"-"+(++aiSequence);aiRequest={id,scope,text,at,pending:pending?JSON.parse(JSON.stringify(pending)):null};renderAi();renderChat(true);
   aiRequest.timer=setTimeout(()=>fallbackAi("העיבוד המקומי מתארך. ממשיכה במצב הבסיסי."),120000);
   native.aiAsk(id,MindAi.envelope(text,pending,messages,at),scope);
   return;
  }
  processResult(MindConversation.advance(text,at,pending));
 }catch(e){clearTimeout(aiRequest?.timer);aiRequest=null;renderAi();addMessage({role:"bot",text:"לא הצלחתי לעבד את ההודעה. אפשר לנסות שוב."})}
}
function basicForRequest(req,message){
 addMessage({role:"bot",text:message});
 const fallback=MindConversation.advance(req.text,req.at,req.pending);
 if(fallback.kind==="commit")addMessage({role:"bot",text:"כדי לשמור, אשר במפורש את הטיוטה."});else processResult(fallback);
}
function fallbackAi(message){const req=aiRequest;if(!req)return;clearTimeout(req.timer);aiRequest=null;pollAi();renderAi();basicForRequest(req,message)}
window.localAiResult=(id,encoded)=>{
 const req=aiRequest;if(!req||req.id!==id||req.scope!==scope)return;
 clearTimeout(req.timer);aiRequest=null;pollAi();renderAi();
 try{
  const data=JSON.parse(encoded);if(data.error)throw Error(data.error);
  const r=MindAi.apply(data.text,req.text,req.pending,req.at);
  if(r.kind==="commit")throw Error("Model may not save");
  processResult(r);
 }catch(e){
  basicForRequest(req,"ה-AI המקומי לא הצליח להשלים את ההבנה. אנסה את מנגנון התזכורות הבסיסי.");
 }
};
function processResult(parsed){try{
 pending=parsed.pending??null;persist("minddrop.pending",pending);
 if(parsed.kind==="reply"){addMessage({role:"bot",text:parsed.text});return}
 if(parsed.kind==="commit"){
  const total=parsed.items.length;let saved=0,scheduled=0,withoutAlarm=0;const problems=[];
  // Save each authorized task separately. Persist progress so retrying cannot repeat earlier successes.
  for(const entry of parsed.items){
   const t=entry.task;
   try{
    const result=save(t);saved++;
    if(!result.remind)withoutAlarm++;else if(result.alarmState==="scheduled")scheduled++;else problems.push(result.title+" - "+(statusNames[result.alarmState]||"הצלצול לא תוזמן"));
    pending.items.shift();pending.expected=pending.items.length;persist("minddrop.pending",pending.items.length?pending:null);
    addMessage({role:"bot",taskId:result.id,tentative:entry.tentative});
   }catch(e){problems.push("לא נשמרה המשימה ״"+t.title+"״: "+e.message);break}
  }
  if(saved===total)pending=null;
  persist("minddrop.pending",pending);
  renderOverview();renderTimeline();
  let summary="נשמרו "+saved+" מתוך "+total+" משימות. "+scheduled+" צלצולים תוזמנו."+(withoutAlarm?" "+withoutAlarm+" משימות ללא צלצול.":"");
  if(problems.length)summary+="\n"+problems.join("\n");
  if(saved<total)summary+="\nהמשימות שלא נשמרו נשארו בטיוטה. אפשר לאשר שוב או לבטל.";
  addMessage({role:"bot",text:summary});
 }
 }catch(e){addMessage({role:"bot",text:"לא ניתן להשלים את הפעולה: "+e.message})}}
function applyTheme(){const dark=theme==="dark"||(theme==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";document.querySelectorAll("[data-theme]").forEach(b=>{if(b.tagName==="BUTTON"){b.classList.toggle("selected",b.dataset.theme===theme);b.setAttribute("aria-pressed",String(b.dataset.theme===theme))}});try{native?.setTheme(dark)}catch{}}
function options(el,items,all){el.replaceChildren();if(all)el.append(new Option(all,"all"));for(const [key,label] of Object.entries(items))el.append(new Option(typeof label==="string"?label:label.name,key))}
function visibleMode(t){let m=mode;if(m==="auto")m=new Date().getDay()===6?"shabbat":"all";return m==="all"||(m==="work"?t.category==="work":m==="home"?t.category==="home"||t.category==="personal":m==="shabbat"?t.category!=="work":true)}
function showTimeline(cat="all",priority="all"){completed=false;$("toggleCompleted").textContent="פתוחות";$("toggleCompleted").setAttribute("aria-pressed","false");$("filterCategory").value=cat;$("filterPriority").value=priority;changeScreen("timeline")}
function renderOverview(){const open=tasks.filter(t=>t.status!=="done"),display=open.filter(visibleMode),wrap=$("overviewBody");wrap.replaceChildren();const card=button("", "all-card",()=>showTimeline());const label=node("div");label.append(node("strong","","כל המשימות"),node("small","","מסודרות לפי מועד"));card.append(label,node("b","",String(open.length)));wrap.append(card);
 const grid=node("div","grid");for(const [k,c]of Object.entries(cats)){const count=display.filter(t=>t.category===k).length;if((mode==="work"&&k!=="work")||(mode==="home"&&!["home","personal"].includes(k))||((mode==="shabbat"||(mode==="auto"&&new Date().getDay()===6))&&k==="work"))continue;const tile=button("","category-card",()=>showTimeline(k));tile.dataset.category=k;const ico=node("span","tile-icon");ico.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+c.icon+'</svg>';tile.append(ico,node("b","",String(count)),node("strong","",c.name));grid.append(tile)}wrap.append(grid);wrap.append(node("h3","section-label","לפי עדיפות"));const pr=node("div","grid priority-grid");for(const[k,name]of Object.entries(priorities)){const tile=button("","category-card",()=>showTimeline("all",k));tile.append(node("div","stripe "+k),node("b","",String(display.filter(t=>t.priority===k).length)),node("strong","",name));pr.append(tile)}wrap.append(pr)}
function groupLabel(t){if(!t.dueAt)return "ללא מועד מוגדר";const d=new Date(t.dueAt),n=new Date(),tom=new Date(n);tom.setDate(tom.getDate()+1);if(t.status!=="done"&&t.dueAt<n.getTime())return "באיחור";if(MindParser.dateKey(d)===MindParser.dateKey(n))return "היום";if(MindParser.dateKey(d)===MindParser.dateKey(tom))return "מחר";return d.toLocaleDateString("he-IL",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
function renderTimeline(){const wrap=$("timelineBody");wrap.replaceChildren();const cat=$("filterCategory").value,pri=$("filterPriority").value;const filtered=tasks.filter(t=>(completed?t.status==="done":t.status!=="done")&&(cat==="all"||cat===t.category)&&(pri==="all"||pri===t.priority)).sort((a,b)=>(a.dueAt??Number.MAX_SAFE_INTEGER)-(b.dueAt??Number.MAX_SAFE_INTEGER)||b.createdAt-a.createdAt);if(!filtered.length){wrap.append(node("div","empty","אין כאן משימות כרגע. אפשר להוסיף משימה במסך השיחה."));return}
 const groups=new Map();for(const t of filtered){const key=groupLabel(t);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}for(const [key,arr]of groups){wrap.append(node("h3","group-title",key));const g=node("div","task-group");for(const t of arr){const row=node("article","task-row "+(t.status==="done"?"done":""));const main=button("","task-main",()=>edit(t.id));main.append(node("strong","",t.title));const meta=node("div","meta");meta.append(node("span","",cats[t.category]?.name||"אחר"),node("span","",priorities[t.priority]||""));main.append(meta);if(t.remind||t.alarmState==="cancelled")main.append(node("div","alarm-state "+(["permission","failed","missed"].includes(t.alarmState)?"warn":""),statusNames[t.alarmState]||""));if(t.dueAt)meta.append(node("span","",new Date(t.dueAt).toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false})));row.append(node("div","stripe "+t.priority),main,completeButton(t));g.append(row)}wrap.append(g)}}
function changeScreen(name){current=name;document.querySelectorAll(".screen").forEach(e=>e.classList.toggle("active",e.id===name));document.querySelectorAll("nav button").forEach(e=>{e.classList.toggle("selected",e.dataset.screen===name);e.setAttribute("aria-current",e.dataset.screen===name?"page":"false")});if(name==="timeline")renderTimeline();if(name==="overview")renderOverview();if(name==="chat")renderChat(true)}
function edit(id){const t=tasks.find(t=>t.id===id);if(!t)return;editId=id;$("editTitle").value=t.title;$("editDetails").value=t.details||"";$("editCategory").value=t.category;$("editPriority").value=t.priority;$("editDue").value=inputDate(t.dueAt);$("editRemind").checked=!!t.remind;$("editInfo").textContent=t.remind?statusNames[t.alarmState]||"":"";$("retry").disabled=!t.remind||!t.dueAt||t.dueAt<=Date.now()||t.status==="done";$("markDone").querySelector("span").textContent=t.status==="done"?"פתח מחדש":"סמן כבוצע";$("editor").showModal()}
function saveEditor(retry=false,complete=false){const old=tasks.find(x=>x.id===editId);if(!old)return;let due=$("editDue").value?new Date($("editDue").value).getTime():null;
 // datetime-local has minute precision. Preserve the original seconds if the user didn't change the displayed time.
 if($("editDue").value===inputDate(old.dueAt))due=old.dueAt;
 if(old.details&&!$("editDetails").value.trim()){$("editInfo").textContent="יש להשאיר פירוט למשימה.";return}
 if($("editRemind").checked&&!due){$("editInfo").textContent="בחר מועד לצלצול.";return}
 try{const t=save({...old,title:$("editTitle").value.trim(),details:$("editDetails").value.trim(),category:$("editCategory").value,priority:$("editPriority").value,dueAt:due,remind:complete&&old.status!=="done"?false:$("editRemind").checked,status:complete?(old.status==="done"?"open":"done"):old.status,retry});$("editor").close();refresh();tell(t.remind?statusNames[t.alarmState]||"נשמר":"המשימה נשמרה")}catch(e){$("editInfo").textContent=e.message}}
function renderPermissions(){const banner=$("permissionBanner");banner.replaceChildren();if(!native){banner.classList.remove("hidden");banner.append(node("span","","מצב הדגמה בלבד. האתר אינו יכול להפעיל שעון מעורר בטלפון."));}else if(!permissions.exact||!permissions.notifications){banner.classList.remove("hidden");banner.append(node("span","","כדי שהטלפון יצלצל, יש להפעיל הרשאות."),button("הפעל", "",showSetup))}else banner.classList.add("hidden");
 const box=$("setupStatus");box.replaceChildren();for(const [label,ok]of [["תזמונים מדויקים",permissions.exact],["התראות וצליל",permissions.notifications],["הצגה במסך נעול",permissions.fullScreen]]){const r=node("div","setup-row");r.append(node("span","",label),node("span",ok?"ok":"no",ok?"מאושר":"חסר אישור"));box.append(r)}$("allow").disabled=!native||(permissions.exact&&permissions.notifications&&permissions.fullScreen);$("tryAlarm").disabled=!native||!permissions.exact||!permissions.notifications}
function showSetup(){readTasks();renderPermissions();cloud=getCloud();renderCloud();if(!$("setup").open)$("setup").showModal()}
function refresh(){readTasks();renderPermissions();renderOverview();renderTimeline();renderChat()}
function renderCloud(){
 const signed=!!cloud.signedIn&&scope!=="guest";
 $("accountLabel").textContent=signed?cloud.email:"חשבון אישי";
 $("accountText").textContent=signed?cloud.syncStatus||"חשבון מחובר":"התחבר כדי לגבות את המשימות";
 $("openAccount").textContent=signed?"ניהול חשבון":"כניסה לחשבון";
 $("syncNow").classList.toggle("hidden",!signed);$("syncNow").disabled=!!cloud.syncing||!!cloud.busy;
 $("importLocal").classList.toggle("hidden",!signed||!cloud.guestCount);
 $("signedOut").classList.toggle("hidden",signed);$("signedIn").classList.toggle("hidden",!signed);
 $("signedInEmail").textContent=cloud.email||"";$("syncDetail").textContent=cloud.syncStatus||"";
 $("installedVersion").textContent=cloud.version||"3.0";
 $("accountNotice").textContent=cloud.notice||"";$("cloudNotice").textContent=cloud.notice||"";
 $("loginButton").disabled=!!cloud.busy||!native?.accountLogin;$("signupButton").disabled=$("loginButton").disabled;
 $("logoutButton").disabled=!!cloud.busy;$("checkUpdates").disabled=!!cloud.busy||!native?.checkUpdates;
 $("downloadUpdate").classList.toggle("hidden",!cloud.update);$("downloadUpdate").disabled=!!cloud.busy;
 $("updateInfo").textContent=cloud.update?"גרסה "+cloud.update.version_name+" זמינה. "+(cloud.update.notes||""):"בדוק אם קיימת גרסה חדשה.";
}
function showImport(){if(!$("importDialog").open){$("importDescription").textContent="יש "+cloud.guestCount+" משימות מקומיות. להעביר אותן לחשבון "+cloud.email+"?";$("importDialog").showModal()}}
window.cloudChanged=()=>{
 const old=cloud,prevScope=scope;cloud=getCloud();scope=cloud.scope||"guest";
 if(prevScope!==scope){
  clearTimeout(aiRequest?.timer);aiRequest=null;renderAi();
  for(const id of ["editor","deleteConfirm","accountDialog","setup","logoutDialog","importDialog","aiSetup"])if($(id).open)$(id).close();
  messages=safe("minddrop.chat",[]);pending=safe("minddrop.pending",null);theme=safe("minddrop.theme","system");mode=safe("minddrop.mode","auto");$("mode").value=mode;
  $("input").value="";resizeInput();applyTheme();changeScreen("chat");refresh();
  if(cloud.signedIn&&cloud.guestCount>0)showImport();
 }else if(old.syncing&&!cloud.syncing)refresh();
 if(importPending&&cloud.guestCount===0&&scope!=="guest"){
  importPending=false;
  const prior=safe("minddrop.chat",[],"guest"),migrated=prior.filter(m=>m.taskId);
  if(migrated.length){messages=[...messages,...migrated].slice(-120);persist("minddrop.chat",messages)}
  for(const k of ["minddrop.chat","minddrop.pending"])try{localStorage.removeItem(k)}catch{}
  refresh();
 }
 renderCloud();
};
window.startFollowup=title=>{changeScreen("chat");if(pending)tell("יש טיוטה פתוחה. השלם אותה או בטל לפני תזכורת נוספת.");else addMessage({role:"bot",text:"מה תרצה שאזכיר בהמשך למשימה ״"+title+"״?"});$("input").focus();resizeInput()};
window.refreshFromNative=()=>{refresh();window.cloudChanged();pollAi()};window.acceptSpeech=text=>{$("input").value=text;resizeInput();$("input").focus()};window.speechError=()=>tell("הכתבה אינה זמינה כרגע. אפשר להשתמש במיקרופון של המקלדת.");
document.querySelectorAll("nav button").forEach(b=>b.addEventListener("click",()=>changeScreen(b.dataset.screen)));
document.querySelectorAll("[data-example]").forEach(b=>b.addEventListener("click",()=>{$("input").value=b.dataset.example;resizeInput();$("input").focus()}));
$("composer").addEventListener("submit",e=>{e.preventDefault();if(aiRequest)return;let t=$("input").value;$("input").value="";resizeInput();send(t)});
$("mic").onclick=()=>{if(native)native.dictate();else tell("הכתבה זמינה באפליקציית אנדרואיד המותקנת.")};
$("input").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();$("composer").requestSubmit()}});
$("input").addEventListener("input",resizeInput);
$("input").addEventListener("focus",()=>requestAnimationFrame(scrollBottom));
function updateViewport(){requestAnimationFrame(()=>{window.scrollTo(0,0);resizeInput();scrollBottom()})}
window.addEventListener("resize",updateViewport);window.visualViewport?.addEventListener("resize",updateViewport);updateViewport();
document.querySelectorAll("button[data-theme]").forEach(b=>b.onclick=()=>{theme=b.dataset.theme;persist("minddrop.theme",theme);applyTheme()});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applyTheme);
applyTheme();
$("openAccount").onclick=()=>{cloud=getCloud();renderCloud();$("accountDialog").showModal()};
$("closeAccount").onclick=()=>{$("accountPassword").value="";$("accountDialog").close()};
$("continueLocal").onclick=$("closeAccount").onclick;
function authSubmit(signup){if(!$("accountForm").reportValidity())return;const pwd=$("accountPassword").value;native?.accountLogin($("accountEmail").value,pwd,signup);$("accountPassword").value="";$("accountNotice").textContent=signup?"יוצר חשבון...":"מתחבר..."}
$("accountForm").onsubmit=e=>{e.preventDefault();authSubmit(false)};
$("signupButton").onclick=()=>authSubmit(true);
$("syncNow").onclick=()=>native?.syncTasks();
$("importLocal").onclick=showImport;$("skipImport").onclick=()=>$("importDialog").close();
$("confirmImport").onclick=()=>{importPending=true;$("importDialog").close();native?.importGuest()};
$("logoutButton").onclick=()=>$("logoutDialog").showModal();$("cancelLogout").onclick=()=>$("logoutDialog").close();
$("confirmLogout").onclick=()=>{$("logoutDialog").close();native?.accountLogout()};
$("checkUpdates").onclick=()=>native?.checkUpdates();$("downloadUpdate").onclick=()=>native?.downloadUpdate();
$("aiAction").onclick=aiButton;$("aiSettingsAction").onclick=aiButton;
$("aiLater").onclick=()=>$("aiSetup").close();
$("aiDownloadStart").onclick=()=>{try{aiState=JSON.parse(native.aiDownload());$("aiSetup").close();renderAi();if(aiState.status==="error")tell(aiState.message)}catch{tell("לא ניתן להתחיל את ההורדה.")}};
$("settings").onclick=showSetup;$("closeSetup").onclick=()=>$("setup").close();$("allow").onclick=()=>native?.requestSetup();
$("tryAlarm").onclick=()=>{try{const t=save({title:"בדיקת צלצול MindDrop",details:"בדיקה של הצלצול ומסך התזכורת במכשיר.",category:"other",priority:"urgent",dueAt:Date.now()+30000,remind:true,status:"open"});refresh();$("setup").close();tell(t.alarmState==="scheduled"?"נקבע צלצול בעוד 30 שניות. נעל את המסך.":statusNames[t.alarmState]||"הצלצול לא תוזמן")}catch(e){tell(e.message)}};
$("mode").value=mode;$("mode").onchange=()=>{mode=$("mode").value;persist("minddrop.mode",mode);renderOverview()};
options($("filterCategory"),cats,"כל הקטגוריות");options($("filterPriority"),priorities,"כל העדיפויות");options($("editCategory"),cats);options($("editPriority"),priorities);
$("filterCategory").onchange=renderTimeline;$("filterPriority").onchange=renderTimeline;$("toggleCompleted").onclick=()=>{completed=!completed;$("toggleCompleted").textContent=completed?"בוצעו":"פתוחות";$("toggleCompleted").setAttribute("aria-pressed",String(completed));renderTimeline()};
$("editorForm").onsubmit=e=>{e.preventDefault();saveEditor()};$("closeEditor").onclick=()=>$("editor").close();$("retry").onclick=()=>saveEditor(true);$("markDone").onclick=()=>doneTask(editId);
$("delete").onclick=()=>{const t=tasks.find(x=>x.id===editId);if(!t)return;deleteTarget=t.id;$("deleteTaskName").textContent=t.title;$("deleteError").textContent="";$("deleteConfirm").showModal();$("cancelDelete").focus()};
$("cancelDelete").onclick=()=>$("deleteConfirm").close();
$("deleteConfirm").addEventListener("cancel",e=>{if(deleteRequest)e.preventDefault()});
$("deleteConfirm").addEventListener("close",()=>{deleteTarget=null;$("confirmDelete").disabled=false;$("cancelDelete").disabled=false});
$("confirmDelete").onclick=async()=>{const target=deleteTarget;if(!target)return;const title=tasks.find(x=>x.id===target)?.title||"";$("confirmDelete").disabled=true;$("cancelDelete").disabled=true;try{await remove(target);messages=messages.filter(m=>m.taskId!==target);persist("minddrop.chat",messages);$("deleteConfirm").close();$("editor").close();refresh();tell("המשימה נמחקה והצלצול בוטל");actionFeedback("deleted",title)}catch(e){$("deleteError").textContent=e.message;$("confirmDelete").disabled=false;$("cancelDelete").disabled=false}};
refresh();renderCloud();pollAi();setInterval(pollAi,1500);
if(native?.accountState&&!cloud.signedIn){try{if(!localStorage.getItem("minddrop.accountIntroShown")){localStorage.setItem("minddrop.accountIntroShown","1");$("accountDialog").showModal()}}catch{}}
setInterval(()=>{if(current==="overview")renderOverview();if(current==="timeline")renderTimeline()},60000);
})();
