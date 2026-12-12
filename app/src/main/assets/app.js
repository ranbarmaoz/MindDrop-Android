(function(){
"use strict";
const $=id=>document.getElementById(id), native=window.MindDropNative;
const defaults={work:{name:"עבודה",emoji:"💼"},home:{name:"בית ומשפחה",emoji:"🏡"},study:{name:"לימודים",emoji:"📚"},recovery:{name:"החלמה",emoji:"🌱"},personal:{name:"אישי",emoji:"🙋"},idea:{name:"רעיונות",emoji:"💡"},other:{name:"אחר",emoji:"🗂️"}};
const cats={...defaults};
const catText=k=>{const c=cats[k]||cats.other;return c.emoji+" "+c.name};
const emojis=["🌿","🌻","🪴","🌳","💼","🏡","📚","🎓","🧠","💡","🛠️","🛒","💰","📅","🎯","🏃","⚽","🎨","🎵","🚗","✈️","🐶","🐱","❤️","🌱","🍽️","🧹","🎁","🙋","👪","💻","🗂️"];
let categoryKey="",categoryDelete=null,moveTarget=null,doneTarget=null;

const priorities={urgent:"דחוף וחשוב",important:"חשוב אבל לא דחוף",low:"לא קריטי"};
const statusNames={muted:"מושתק במצב שקט",scheduled:"צלצול מתוזמן",ringing:"מצלצל כעת",stopped:"הצלצול נעצר",cancelled:"התזכורת בוטלה",permission:"נדרשת הרשאה להפעלת צלצול",failed:"הצלצול לא תוזמן",missed:"מועד הצלצול חלף",none:"לא הוגדר צלצול"};
function getCloud(){try{return native?.accountState?JSON.parse(native.accountState()):{scope:"guest",signedIn:false,version:"3.9.7",guestCount:0}}catch{return {scope:"guest",signedIn:false,version:"3.9.7",guestCount:0}}}
let cloud=getCloud(),scope=cloud.scope||"guest",importPending=false;
const scoped=(key,who=scope)=>who==="guest"?key:who+"."+key;
const safe=(key,def,who=scope)=>{try{return JSON.parse(localStorage.getItem(scoped(key,who))||"null")??def}catch{return def}};
const persist=(key,v)=>{try{localStorage.setItem(scoped(key),JSON.stringify(v))}catch{}};
let theme=safe("minddrop.theme","system");let tasks=[],messages=safe("minddrop.chat",[]),pending=safe("minddrop.pending",null),mode=safe("minddrop.mode","auto"),current="chat",editId=null,completed=false,permissions={exact:false,notifications:false,fullScreen:false},toastTimer,deleteTarget=null;
let aiState={status:"unavailable"},aiRequest=null,aiSequence=0,aiPreference=safe("minddrop.aiPreference","fast"),aiEnabled=safe("minddrop.aiEnabled",true)!==false;
function localState(){try{return native?.aiState?JSON.parse(native.aiState()):{status:"unavailable"}}catch{return {status:"unavailable"}}}
function aiButton(){
 if(aiState.status==="downloading"){try{aiState=JSON.parse(native.aiCancelDownload());renderAi()}catch{tell("לא ניתן לבטל את ההורדה.")};return}
 if(["ready","verifying","unavailable"].includes(aiState.status))return;
 if(!$("aiSetup").open)$("aiSetup").showModal();
}
function renderAi(){
 const state=aiState.status||"unavailable",active=state==="ready",down=state==="downloading",verify=state==="verifying",visible=aiEnabled&&state!=="unavailable"&&!active;
 $("aiBanner").classList.toggle("hidden",!visible);$("aiProgress").classList.toggle("hidden",!down&&!verify);
 $("aiProgress").value=aiState.percent||0;
 $("aiBannerTitle").textContent=down?"התקנת AI מקומי":verify?"בדיקת תקינות המודל":"שדרוג לשיחה חכמה";
 $("aiBannerDetail").textContent=down?(aiState.message||"מוריד מודל")+" · "+(aiState.percent||0)+"%":verify?"בינתיים אפשר להמשיך בשיחה":aiState.message||"הורדה חד-פעמית · כ-2.6GB";
 $("aiAction").textContent=down?"ביטול":verify?"מאמת...":"הפעל";$("aiAction").disabled=verify;
 $("aiSettingsState").textContent=!aiEnabled?"כבוי · מצב מיידי":active?"מוכן · עובד ללא אינטרנט":aiState.message||"הורדה חד-פעמית · כ-2.6GB";
 $("aiSettingsAction").textContent=active?(aiEnabled?"AI מקומי מוכן":"AI מקומי מותקן"):down?"בטל הורדה":verify?"מאמת...":"הפעל AI מקומי";
 $("aiSettingsAction").disabled=active||verify||state==="unavailable";
 $("aiToggle").setAttribute("aria-checked",String(aiEnabled));$("aiToggle").title=aiEnabled?"כבה AI ועבור למצב מיידי":"הפעל AI";
 $("chatStatus").textContent=!aiEnabled?"מצב מיידי · ללא AI":aiRequest?"MindDrop מקלידה…":active?(aiState.busy?"AI מקומי · מעבד ברקע":"AI מקומי · פרטי"):down?"מורידה AI · מצב בסיסי":"הראש שלך קצת יותר שקט";
 $("send").disabled=!!aiRequest;$("mic").disabled=!!aiRequest;document.querySelectorAll("[data-ai-pref]").forEach(b=>{b.classList.toggle("selected",b.dataset.aiPref===aiPreference);b.setAttribute("aria-pressed",String(b.dataset.aiPref===aiPreference))})
}
function pollAi(){const before=aiState.status;aiState=localState();renderAi();if(before!=="ready"&&aiState.status==="ready")tell("הבינה המלאכותית המקומית מוכנה!")}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function button(label,cls,fn){const b=node("button",cls,label);b.type="button";b.addEventListener("click",fn);return b}
function tell(text){const t=$("toast");t.textContent=text;t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),4400)}
let feedbackTimer,cleanupSession=null,cleanupDueId=null,lastUndo=null,undoTimer;
const feedbackLabels={done:"המשימה בוצעה!",deleted:"המשימה נמחקה",rescheduled:"נקבע מועד חדש",restored:"הפעולה בוטלה"};
function availableUndo(){return lastUndo&&lastUndo.scope===scope&&Date.now()<lastUndo.until&&(!native||!!native.undoLastChange)}
function clearUndo(){lastUndo=null;clearTimeout(undoTimer);$("undoFeedback").classList.add("hidden")}
function rememberUiUndo(task,kind,chat=[],session=null){
 clearUndo();
 lastUndo={task:{...task},kind,chat,scope,session,until:Date.now()+300000};
 undoTimer=setTimeout(()=>{clearUndo();if(current==="cleanup")renderCleanup()},300000);
}
function undoAction(){
 if(!availableUndo()){clearUndo();if(current==="cleanup")renderCleanup();tell("חלון הביטול הסתיים.");return}
 const u=lastUndo,id=u.task.id;
 try{
  if(native){const result=JSON.parse(native.undoLastChange(id,scope));if(result.error)throw Error(result.error)}
  else{tasks=[...tasks.filter(t=>t.id!==id),u.task];persist("minddrop.preview",tasks)}
  if(u.kind==="deleted"&&u.chat.length){messages=[...messages.filter(m=>m.taskId!==id),...u.chat].sort((a,b)=>(a.at||0)-(b.at||0)).slice(-120);persist("minddrop.chat",messages)}
  if(u.session&&u.session===cleanupSession)MindCleanup.undo(cleanupSession,id);
  clearUndo();refresh();actionFeedback("restored",u.task.title);
 }catch(e){clearUndo();if(current==="cleanup")renderCleanup();tell(e.message)}
}
$("undoFeedback").onclick=undoAction;

function actionFeedback(kind,title){
 const panel=$("actionFeedback"),icon=$("feedbackIcon");panel.dataset.kind=kind;
 icon.innerHTML=kind!=="deleted"?'<svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>':'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6M14 10v6"/></svg>';
 $("feedbackTitle").textContent=feedbackLabels[kind]||"הפעולה הושלמה";
 $("undoFeedback").classList.toggle("hidden",kind==="restored"||!availableUndo()||current==="cleanup");
 $("feedbackDetail").textContent=title||"";panel.classList.remove("hidden");clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>panel.classList.add("hidden"),3000);
 try{if(!globalMuted)native?.playFeedback?.(kind)}catch{}
}
function doneTask(id,inCleanup=false){
 const t=tasks.find(x=>x.id===id);if(!t)return;
 const done=t.status!=="done";if(!done&&t.repeat){tell("מופע של תזכורת חוזרת שכבר בוצע נשמר בהיסטוריה. ערוך את המופע הבא.");return false}
 try{
  save({...t,status:done?"done":"open",remind:false,undoable:!t.repeat});
  if(done){const session=inCleanup?cleanupSession:null;if(session)MindCleanup.decide(session,id,"done");if(!t.repeat)rememberUiUndo(t,"done",[],session)}
  else clearUndo();
  if($("editor").open)$("editor").close();refresh();if(done)actionFeedback("done",t.title);else tell("המשימה נפתחה מחדש");return true;
 }
 catch(e){if($("editor").open)$("editInfo").textContent=e.message;else tell(e.message);return false}
}
function completeButton(t,cls="quick-complete"){const b=button(t.status==="done"?"פתח מחדש":"בוצע",cls,()=>doneTask(t.id));b.setAttribute("aria-label",(t.status==="done"?"פתח מחדש: ":"סמן כבוצע: ")+t.title);const ico=node("span","complete-icon",t.status==="done"?"↶":"✓");b.prepend(ico);return b}
function readTasks(){try{tasks=native?JSON.parse(native.tasks()):safe("minddrop.preview",[]);permissions=native?JSON.parse(native.permissions()):{exact:false,notifications:false,fullScreen:false};readCategories();return true}catch{tell("לא ניתן לטעון את הנתונים.");return false}}
function previewCategories(){const settings=safe("minddrop.categories",{}),result={...defaults};for(const t of tasks){if(typeof t.category==="string"&&t.category.startsWith("custom:")){const parts=t.category.split(":");if(parts.length===4)result[t.category]={name:parts[2],emoji:parts[3]}}}for(const [id,c]of Object.entries(settings)){if(c===null&&id!=="other")delete result[id];else if(c)result[id]=c}return result}
function bridgeResult(raw){const r=JSON.parse(raw);if(r.error)throw Error(r.error);return r}
function readCategories(){
 const all=native?.categories?bridgeResult(native.categories()):native?{...defaults}:previewCategories();all.other=defaults.other;
 const key=JSON.stringify(all);if(key===categoryKey)return;categoryKey=key;
 for(const k of Object.keys(cats))delete cats[k];Object.assign(cats,all);
 for(const k of Object.keys(MindConversation.categories))delete MindConversation.categories[k];
 for(const [k,c]of Object.entries(cats))MindConversation.categories[k]=c.name;
 if(pending?.items){for(const e of pending.items){if(e.meta?.category&&!cats[e.meta.category]){e.meta.category="other";if(e.task)e.task.category="other";if(e.pending)e.pending.category="other"}}persist("minddrop.pending",pending)}
 for(const [id,first,alt]of [["filterCategory","כל הקטגוריות","all"],["editCategory",null,"other"],["moveCategorySelect",null,"other"]]){const el=$(id),before=el.value;options(el,cats,first);el.value=Object.prototype.hasOwnProperty.call(cats,before)||(first&&before==="all")?before:alt}
 if($("categoriesDialog").open)renderCategoryList();
}
function save(t){let result;if(native){result=JSON.parse(native.save(JSON.stringify({...t,scope})));if(result.error)throw Error(result.error)}else{const old=tasks.find(x=>x.id===t.id);result={...t,id:old?.id||crypto.randomUUID(),createdAt:old?.createdAt||Date.now(),alarmState:t.remind?"failed":"none"};tasks=[...tasks.filter(x=>x.id!==result.id),result];persist("minddrop.preview",tasks)}readTasks();return result}
let deleteRequest=null;
window.deleteResult=(id,result)=>{if(!deleteRequest||deleteRequest.id!==id)return;const req=deleteRequest;deleteRequest=null;if(result.error)req.reject(Error(result.error));else req.resolve()};
async function remove(id,repeatMode="series"){if(native){if(native.removeAsync){await new Promise((resolve,reject)=>{deleteRequest={id,resolve,reject};try{if(native.removeRecurringAsync)native.removeRecurringAsync(id,scope,repeatMode);else native.removeAsync(id,scope)}catch(e){deleteRequest=null;reject(e)}})}else{const r=JSON.parse(native.remove(id));if(r.error)throw Error(r.error)}}else{tasks=tasks.filter(t=>t.id!==id);persist("minddrop.preview",tasks)}readTasks()}
function formatted(at){if(!at)return "ללא מועד";const d=new Date(at);return d.toLocaleDateString("he-IL",{weekday:"long"})+" · "+[String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join(".")+" · "+d.toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false})}
function detailBlock(t){const el=node("details","task-details");el.append(node("summary","","פירוט המשימה"),node("p","",t.details||"טרם הוזן פירוט למשימה הישנה."));return el}
const tipExamples=[
 ["שתי דרכי שמירה","כתוב שעות או תאריכים בלי מילת מפתח. בחר שמירה מהירה עם ברירות מחדל וצלצול, או מיון והתאמה.","0830 קפה\n0930 טיול\n1745 עבודה"],
 ["קליטה מרובה","כתוב משימות בשורות נפרדות. אציג סיכום אחד, בלי לתחקר אותך.","משימות למחר:\n1. 10:00 - לשלוח מייל\n2. 12:00 - לקנות חלב\n3. לסדר את המטבח"],
 ["מועד יחסי","אפשר לקבוע צלצול בלי לחשב את השעה בעצמך.","תזכיר לי עוד 20 דקות להוציא את הכלבים"],
 ["תאריך משותף","כותרת עם תאריך חלה על כל השורות, אלא אם כתבת מועד אחר בפריט.","3 משימות למחר:\n1. 10:00 - לקרוא ספר\n2. 12:00 - לקנות חלב\n3. 17:00 - להתקשר לחבר"],
 ["קטגוריה משותפת","כתוב קטגוריה בכותרת, או 'לכולן: עבודה' בטיוטה פתוחה.","משימות למחר, קטגוריה: עבודה:\n1. 10:00 - להכין שיעור\n2. 13:00 - לשלוח מייל"],
 ["עדיפות משותפת","אפשר לקבוע עדיפות לכל הרשימה בהודעה אחת.","משימות למחר, עדיפות: דחוף וחשוב:\n1. 10:00 - לשלוח מייל\n2. 11:00 - לבדוק מסמך"],
 ["SOS","הוסף SOS למשימה כדי שתבלוט בכרטיסים ובהתראה. מצב שקט עדיין מכובד.","תזכיר לי מחר ב-10:00 להתקשר לאבי SOS"],
 ["אין שעה?","במצב מרובה אפשר לבחור 12:00 לכל התאריכים עם שעה חסרה, או לערוך בנפרד.","משימות למחר:\n1. לקנות חלב\n2. לסדר את המטבח"],
 ["בלי צלצולים","רק רוצה רשימת משימות? כתוב בלי צלצולים בכותרת.","משימות בלי צלצולים:\n1. לקרוא ספר\n2. לשטוף כלים"],
 ["תאלתר","במשימה אחת, תן לי להציע קטגוריה ועדיפות במקום לשאול אותך.","תזכיר לי מחר ב-15:00 לקרוא ספר על מערכים תאלתר"],
 ["מידע חי על המשימות","אפשר לשאול כמה משימות פתוחות או בוצעו. התשובה מתוך הרשימה שלך.","כמה משימות פתוחות וכמה משימות סגורות יש לנו כרגע?"],
 ["המשימה הבאה","אפשר לדעת מה המשימה הקרובה ביותר בלי לחפש בציר הזמן.","מה המשימה הבאה?"],
 ["פירוט מראש","הוסף 'פירוט:' כדי שלא תצטרך להסביר שוב.","תזכיר לי מחר ב-11:00 להתקשר לאבי; פירוט: לתאם את הפגישה"],
 ["תזכורת בעוד חודש","המועד היחסי מחושב לפי היום שבו כתבת את הבקשה.","תזכיר לי בעוד חודש בשעה 12:00 לחדש מנוי"],
 ["אישור אחד","טיוטה אינה תזכורת פעילה. אשר פעם אחת כדי לשמור את כל הפריטים.",""],
 ["בטל בלי חשש","כל עוד לא אישרת, אפשר לבטל את הטיוטה בלי למחוק משימות קיימות.",""],
 ["עריכה מהירה","לחץ על עריכה לצד פריט בטיוטה מרובה כדי לשנות רק אותו.",""],
 ["מצב מיידי","אפשר לכבות את AI במתג למעלה. הפקודות המובנות ממשיכות לעבוד ללא אינטרנט.",""],
 ["שתי משימות באותה שעה","כל שורה היא משימה נפרדת, גם כשהמועד זהה.","משימות למחר:\n1. 13:30 - להחזיר ספר\n2. 13:30 - לבדוק מיילים"],
 ["הרחבה","אפשר לפתוח את פירוט המשימה מתוך הכרטיס. SOS הוא סימון נוסף, לא תחליף למועד.",""]
];
let lastTip=-1,tipScope="",draftEditIndex=-1,draftEditScope="";
function advanceTip(){lastTip=(lastTip+1)%tipExamples.length;persist("minddrop.tipIndex",lastTip)}
function renderTip(){
 const tip=$("chatTip");
 if(scope!==tipScope){tipScope=scope;const saved=Number(safe("minddrop.tipIndex",-1));lastTip=Number.isInteger(saved)&&saved>=0&&saved<tipExamples.length?saved:-1;advanceTip();}
 tip.classList.toggle("hidden",!!pending||!!aiRequest||safe("minddrop.hideTips",false)||current!=="chat");
 $("tipText").textContent=tipExamples[Math.max(0,lastTip)][1];
}
function showHelp(){
 const box=$("helpExamples");box.replaceChildren();
 for(const [title,desc,example] of tipExamples){const item=node("section","help-example");item.append(node("strong","",title),node("p","subtle",desc));if(example){item.append(node("pre","help-command",example));item.append(button("נסה את הדוגמה","chip",()=>{if($("input").value.trim()){tell("יש לך טקסט בשורת הכתיבה. הדוגמה לא תחליף אותו.");return}$("input").value=example;$("chatHelpDialog").close();resizeInput();$("input").focus()}))}box.append(item)}
 $("hideTips").textContent=safe("minddrop.hideTips",false)?"הצג טיפים מתחלפים בשיחה":"הסתר טיפים מתחלפים בשיחה";
 $("chatHelpDialog").showModal();$("chatHelpDialog").scrollTop=0;
}
function sosBadge(){const b=node("span","sos-badge","SOS");b.setAttribute("aria-label","משימת SOS");return b}
function openDraftEditor(i){
 if(aiRequest||!pending)return;const e=pending.items[i];if(!e)return;
 const t=e.task||e.pending||{};draftEditIndex=i;draftEditScope=scope;
 $("draftTitle").value=t.title||"";$("draftDetails").value=t.details||"";options($("draftCategory"),cats);options($("draftPriority"),priorities);
 $("draftCategory").value=e.meta?.category||t.category||"other";$("draftPriority").value=e.meta?.priority||t.priority||"important";
 let at=t.dueAt||t.exactAt||null;if(!at&&t.date&&t.time){const d=new Date(t.date);d.setHours(t.time.h,t.time.min,0,0);at=+d}
 $("draftDue").value=inputDate(at);$("draftRemind").checked=pending.requireAlarm||(e.task?!!t.remind:!t.noAlarm);$("draftRemind").disabled=!!pending.requireAlarm;$("draftSos").checked=!!(e.sos||t.sos);
 $("draftEditError").textContent="";$("draftEditDialog").showModal();
}
$("chatHelp").onclick=showHelp;$("tipOpen").onclick=showHelp;$("closeChatHelp").onclick=()=>$("chatHelpDialog").close();
$("nextTip").onclick=()=>{advanceTip();renderTip()};
$("hideTips").onclick=()=>{persist("minddrop.hideTips",!safe("minddrop.hideTips",false));$("hideTips").textContent=safe("minddrop.hideTips",false)?"הצג טיפים מתחלפים בשיחה":"הסתר טיפים מתחלפים בשיחה";renderTip()};
$("closeDraftEdit").onclick=()=>$("draftEditDialog").close();
$("draftEditForm").onsubmit=e=>{e.preventDefault();if(!pending||scope!==draftEditScope||aiRequest){$("draftEditDialog").close();return}try{const old=pending.items[draftEditIndex]?.task;let due=$("draftDue").value?+new Date($("draftDue").value):null;if(old&&$("draftDue").value===inputDate(old.dueAt))due=old.dueAt;
 const r=MindConversation.editBatch(pending,draftEditIndex,{title:$("draftTitle").value,details:$("draftDetails").value,category:$("draftCategory").value,priority:$("draftPriority").value,dueAt:due,remind:$("draftRemind").checked,sos:$("draftSos").checked});$("draftEditDialog").close();processResult(r);
 }catch(err){$("draftEditError").textContent=err.message}};
function plannedDate(e){if(e.task)return formatted(e.task.dueAt);const p=e.pending||{};if(p.exactAt)return formatted(p.exactAt);if(p.date&&p.time){const d=new Date(p.date);d.setHours(p.time.h,p.time.min,0,0);return formatted(d.getTime())}if(p.noAlarm)return "ללא צלצול";if(p.date)return new Date(p.date).toLocaleDateString("he-IL",{weekday:"long",day:"numeric",month:"numeric",year:"numeric"})+" · חסרה שעה";if(p.time)return "חסר תאריך · "+String(p.time.h).padStart(2,"0")+":"+String(p.time.min).padStart(2,"0");return "חסר מועד"}
function renderDraft(wrap){
 if(!pending)return;
 const s=MindConversation.migrate(pending);if(!s)return;
 const batch=MindConversation.isBatch(s);const panel=node("section","draft-panel");if(batch)panel.classList.add("batch-panel");panel.setAttribute("aria-label","סיכום טיוטה");panel.dataset.phase=s.phase;panel.append(node("div","draft-label","טיוטה · עדיין לא נשמרה"),node("strong","draft-heading",s.items.length+" "+(s.items.length===1?"משימה":"משימות")+(s.expected!==null&&s.expected!==s.items.length?" מתוך "+s.expected:"")));
 const list=node("div","draft-list");
 for(const [idx,e] of s.items.entries()){
  const t=e.task||e.pending||{},row=node("div","draft-row"),top=node("div","draft-top");
  top.append(node("span","draft-num",String(idx+1)),node("strong","",t.title||e.raw||"חסרה כותרת"),button("עריכה","draft-edit",()=>((batch||s.requireAlarm)&&!s.collecting&&s.phase!=="count")?openDraftEditor(idx):send("ערוך משימה "+(idx+1))));
  if(e.sos||t.sos){row.classList.add("sos-task");top.insertBefore(sosBadge(),top.lastChild)}
  row.append(top,node("div","draft-time",plannedDate(e)+(e.task&&!e.task.remind?" · בלי צלצול":"")));
  const labels=node("div","draft-tags");labels.append(node("span","",e.meta?.category?catText(e.meta.category):s.phase==="captureChoice"?catText(t.category):"קטגוריה?"),node("span","",e.meta?.priority?priorities[e.meta.priority]||"לא קריטי":s.phase==="captureChoice"?priorities[t.priority]:"עדיפות?"));row.append(labels);
  if(t.details&&(!batch||t.details!==t.title))row.append(node("p","draft-detail",t.details));else if(batch&&t.details)row.append(node("span","draft-time","פירוט: כמו בכותרת"));else row.append(node("div","draft-missing","חסר פירוט"));
  if(e.dateOnly)row.append(node("div","draft-time","שעה אוטומטית · צלצול פעיל לאחר אישור"));
  if(e.rolled)row.append(node("div","draft-time","השעה היום כבר חלפה; מוצע המועד הבא (מחר)"));
  if(e.modelDate)row.append(node("div","draft-time","מועד שהובן מהטקסט באמצעות AI - בדוק לפני שמירה"));
  if(e.tentative)row.append(node("div","draft-time","12:00 כברירת מחדל"));
  if(e.past)row.append(node("p","draft-missing","המועד המקורי כבר עבר: "+e.raw));
  else if(e.pending?.needsDate||e.pending?.needsTime)row.append(node("p","draft-missing","יש להשלים או לתקן את המועד"));
  list.append(row)
 }
 if(s.phase==="captureChoice")panel.append(node("p","subtle","בשמירה מהירה: אחר, חשוב אבל לא דחוף, וצלצול לכל משימה. במיון והתאמה אפשר לבחור את הפרטים."),list);
 else if(batch&&!s.collecting&&s.phase!=="count"){panel.append(node("p","subtle","קטגוריות, עדיפויות ופירוט מוצעים אוטומטית. אפשר לערוך לפני השמירה."),list);}else if(s.phase==="review")panel.append(list);else{const preview=node("details","draft-preview");preview.append(node("summary","","הצגת פרטי הטיוטה"),list);panel.append(preview)}
 const actions=node("div","draft-actions");
 if(s.phase==="captureChoice"){
  actions.append(button("⚡ שמירה מהירה","primary",()=>send("שמירה מהירה")));
  actions.append(button("מיון והתאמה","chip capture-classify",()=>send("מיון והתאמה")));
 }else if(s.phase==="review")actions.append(button(s.items.length===1?"אישור ושמירה":"אישור ושמירת "+s.items.length+" משימות","primary",()=>send("אישור ושמירה")));
 else if(s.phase==="batch"){
  const canNoon=s.items.some(e=>e.pending?.date&&e.pending.needsTime&&!e.past&&!e.invalid),canNoAlarm=s.items.some(e=>e.pending?.title&&!e.pending.needsTitle&&!e.invalid);
  if(canNoon)actions.append(button("קבע שעות חסרות ל-12:00","chip",()=>send("קבע שעות חסרות ל-12:00")));
  if(canNoAlarm&&!s.requireAlarm)actions.append(button("בלי צלצולים לחסרות","chip",()=>send("בלי צלצולים לחסרות")));
  panel.append(node("p","draft-question","אפשר לערוך רק את המשימות שחסרות להן שעות, או לבחור פעולה משותפת כאן."));
 }
 else if(s.phase==="count")actions.append(button("אשר מספר משימות","primary",()=>send("אשר מספר משימות")));
 else if(s.collecting)actions.append(button("סיימתי לשלוח","chip",()=>send("סיימתי")));
 else if(s.phase==="classify"){
  const i=MindConversation.metadataIndex(s),e=s.items[i];
  if(e){const question=node("div","classify-question");question.append(node("strong","",e.task.title),node("small","",s.items.length>1?"משימה "+(i+1)+" מתוך "+s.items.length:"רק עוד כמה פרטים"));panel.append(question);
   const all=s.items.length>1;
   if(!e.meta?.category){const group=node("div","classify-group");group.append(node("span","classify-label","קטגוריה"));const choices=node("div","classify-choices");
    for(const [key,c]of Object.entries(cats)){const b=button(catText(key),"classify-choice",()=>send(c.name));b.setAttribute("aria-label",c.name);choices.append(b)}
    group.append(choices);if(all){const a=node("div","classify-all");a.append(node("label","","קטגוריה לכל המשימות"));const select=node("select","");select.setAttribute("aria-label","קטגוריה לכל המשימות");select.append(new Option("בחר קטגוריה",""));for(const [k,c]of Object.entries(cats))select.append(new Option(c.name,c.name));select.onchange=()=>{if(select.value)send("לכולן: "+select.value)};a.append(select);group.append(a)}panel.append(group);}
   if(!e.meta?.priority){const group=node("div","classify-group");group.append(node("span","classify-label","עדיפות"));const choices=node("div","classify-choices");for(const [k,label]of Object.entries(priorities))choices.append(button(label,"classify-choice priority-"+k,()=>send(label)));group.append(choices);
    if(all){const a=node("div","classify-all");a.append(node("label","","עדיפות לכל המשימות"));const select=node("select","");select.setAttribute("aria-label","עדיפות לכל המשימות");select.append(new Option("בחר עדיפות",""));for(const label of Object.values(priorities))select.append(new Option(label,label));select.onchange=()=>{if(select.value)send("לכולן: "+select.value)};a.append(select);group.append(a)}panel.append(group);}
  }
  actions.append(button(s.items.length>1?"תאלתר לכולן":"תאלתר","chip improvise",()=>send(s.items.length>1?"תאלתר לכולן":"תאלתר")));
 }
 else if(s.phase==="clarify"){
  const active=s.items[MindConversation.firstIncomplete(s)],p=active?.pending;
  if(active?.question)panel.append(node("p","draft-question",active.question));
  if(p?.needsTime&&p.date)actions.append(button("לא משנה, 12:00","chip",()=>send("לא משנה")));
  if(p?.needsDetails)actions.append(button(s.items.length>1?"השתמש בכותרות כפירוט":"אין פירוט נוסף","chip",()=>send(s.items.length>1?"השתמש בכותרות כפירוט":"אין פירוט נוסף")));
  if(!s.requireAlarm&&(p?.needsDate||p?.needsTime))actions.append(button("שמור כמשימה ללא צלצול","chip",()=>send("בלי תזכורת")));
 }
 if(batch&&!s.collecting&&["batch","review"].includes(s.phase)){
  const common=node("details","batch-common");common.append(node("summary","","סיווג משותף (לא חובה)"));
  for(const [label,opts] of [["קטגוריה לכל המשימות",cats],["עדיפות לכל המשימות",priorities]]){
   const select=node("select");select.setAttribute("aria-label",label);select.append(new Option(label,""));for(const [k,c] of Object.entries(opts))select.append(new Option(typeof c==="string"?c:c.emoji+" "+c.name,typeof c==="string"?c:c.name));select.onchange=()=>{if(select.value)send("לכולן: "+select.value)};common.append(select);
  }
  panel.append(common);
 }
 actions.append(button("ביטול טיוטה","chip",()=>send("בטל")));panel.append(actions);wrap.append(panel)
}
function inputDate(at){if(!at)return "";const d=new Date(at);return MindParser.dateKey(d)+"T"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}
function addMessage(m){messages.push({...m,at:m.at||Date.now()});if(messages.length>120)messages=messages.slice(-120);persist("minddrop.chat",messages);renderChat(true)}

let selectedChat=null,copyPress=null;
function clearCopySelection(){if(copyPress){clearTimeout(copyPress.timer);copyPress=null}if(selectedChat)selectedChat.b.classList.remove("copy-selected");selectedChat=null;$("copyBar").classList.add("hidden")}
function chooseChat(b,text){clearCopySelection();selectedChat={b,text};b.classList.add("copy-selected");$("copyBar").classList.remove("hidden")}
function wireCopy(b,m){const t=m.taskId?tasks.find(v=>v.id===m.taskId):null;const text=t?[t.title,t.details,formatted(t.dueAt),catText(t.category),priorities[t.priority]].filter(Boolean).join("\n"):m.text||"";if(!text)return;
 b.tabIndex=0;b.addEventListener("contextmenu",e=>{if(e.target.closest("button,input,select,textarea,summary,a"))return;e.preventDefault();chooseChat(b,text)});
 b.addEventListener("keydown",e=>{if(e.shiftKey&&e.key==="F10"){e.preventDefault();chooseChat(b,text)}});
 b.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest("button,input,select,textarea,summary,a"))return;if(copyPress)clearTimeout(copyPress.timer);copyPress={x:e.clientX,y:e.clientY,timer:setTimeout(()=>chooseChat(b,text),520)}});
 b.addEventListener("pointermove",e=>{if(copyPress&&Math.hypot(e.clientX-copyPress.x,e.clientY-copyPress.y)>10){clearTimeout(copyPress.timer);copyPress=null}});
 for(const event of ["pointerup","pointercancel","pointerleave"])b.addEventListener(event,()=>{if(copyPress){clearTimeout(copyPress.timer);copyPress=null}});
}
$("copyClose").onclick=clearCopySelection;
$("copyMessage").onclick=async()=>{if(!selectedChat)return;const text=selectedChat.text;try{if(native?.copyChatMessage)native.copyChatMessage(text);else await navigator.clipboard.writeText(text);clearCopySelection();tell("ההודעה הועתקה")}catch{tell("לא ניתן להעתיק את ההודעה")}};

function renderChat(force=false){if(selectedChat)clearCopySelection();const wrap=$("messages"),scroll=$("scroll"),nearBottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<70,oldScroll=scroll.scrollTop;wrap.replaceChildren();let previousDay="";for(const m of messages){if(m.at){const d=new Date(m.at),key=MindParser.dateKey(d);if(key!==previousDay){previousDay=key;wrap.append(node("div","message-day",key===MindParser.dateKey(new Date())?"היום":d.toLocaleDateString("he-IL",{day:"numeric",month:"long",year:"numeric"})))}}const b=node("div","bubble "+(m.role==="user"?"user":"bot"));if(m.taskId){const t=tasks.find(x=>x.id===m.taskId);if(t){b.classList.add("task");if(t.sos){b.classList.add("sos-task");b.append(sosBadge())}const state=t.status==="done"?"בוצע":t.alarmState==="scheduled"?"התזכורת נקבעה":t.remind?statusNames[t.alarmState]||"הצלצול לא תוזמן":"המשימה נשמרה";b.append(node("div","status "+(t.remind&&["failed","permission","missed"].includes(t.alarmState)?"warn":""),state),node("span","task-title",t.title),node("div","time",formatted(t.dueAt)));if(m.tentative)b.append(node("div","time","בחרתי 12:00 כברירת מחדל"));b.append(detailBlock(t));const footer=node("div","task-card-footer");footer.append(node("span","category-tag",catText(t.category)),completeButton(t,"chat-complete"),button("עריכה","chip",()=>edit(t.id)));b.append(footer);if(t.alarmState==="permission")b.append(button("הפעל הרשאות","chip",showSetup))}else continue}else{b.classList.add("plain");b.append(node("span","message-text",m.text||""))}if(m.at){const stamp=node("span","message-stamp",new Date(m.at).toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false}));if(m.role==="user"){const sent=node("span","sent-mark","✓✓");sent.setAttribute("aria-label","נשלח");stamp.append(sent)}b.append(stamp)}wireCopy(b,m);wrap.append(b)}
 if(aiRequest){const typing=node("div","bubble bot typing");typing.setAttribute("aria-label","MindDrop מקלידה");typing.append(node("i"),node("i"),node("i"),node("span","","מקלידה…"));if(aiRequest.model&&aiPreference==="deep")typing.append(button("מצב מהיר","chip",()=>fallbackAi("ממשיכה במצב מהיר.")));wrap.append(typing)}
 else renderDraft(wrap);
 renderTip();
 $("welcome").classList.toggle("hidden",messages.length>0); $("chatDay").classList.add("hidden");if(force||nearBottom)requestAnimationFrame(scrollBottom);else scroll.scrollTop=oldScroll;
}
function scrollBottom(){const scroll=$("scroll");if(scroll)scroll.scrollTop=scroll.scrollHeight}
function resizeInput(){const el=$("input");el.style.height="auto";el.style.height=Math.min(el.scrollHeight,window.innerHeight<530?67:88)+"px";requestAnimationFrame(scrollBottom)}
function finishRequest(req,run){
 if(aiRequest!==req||req.scope!==scope||req.finishing)return;
 req.finishing=true;clearTimeout(req.timer);
 req.timer=setTimeout(()=>{if(aiRequest!==req||req.scope!==scope)return;aiRequest=null;pollAi();renderAi();try{run()}catch(e){addMessage({role:"bot",text:"לא הצלחתי לעבד את ההודעה. אפשר לנסות שוב."})}},Math.max(0,req.minDelay-(performance.now()-req.started)));
}
function send(text){text=(text||"").trim();if(!text)return;if(aiRequest){tell("רגע, אני עדיין מעבדת את ההודעה הקודמת.");return}
 const original=text,correction=MindParser.correctWeekdays(text);if(correction.ambiguous.length){addMessage({role:"user",text:original});addMessage({role:"bot",text:"לאיזה יום התכוונת? "+correction.ambiguous[0].candidates.join(" או ")+". כתוב שוב עם היום הנכון."});return}text=correction.text;
 const at=new Date(),req={id:String(Date.now())+"-"+(++aiSequence),scope,text,at,pending:pending?JSON.parse(JSON.stringify(pending)):null,started:performance.now(),minDelay:aiEnabled?500:0,model:false};
 aiRequest=req;advanceTip();addMessage({role:"user",text:original});if(correction.edits.length)addMessage({role:"bot",text:"תיקנתי את שם היום: "+correction.edits.map(x=>x.join(" ← ")).join(", ")});renderAi();
 try{
  const normalized=MindParser.normalize(text).replace(/[.!?]+$/,"").trim();
  const stated=normalized.match(/^(?:היי[, ]+)?(?:קוראים לי|שמי)\s+([א-תA-Za-z][א-תA-Za-z'״׳ -]{0,47})$/);
  const asking=/^(?:היי[, ]+)?(?:את[ה]? (?:זוכר(?:ת)?|יודע(?:ת)?) )?(?:איך קוראים לי|מה השם שלי|מה שמי)$/.test(normalized);
  if(stated||asking){finishRequest(req,()=>{if(stated){persist("minddrop.name",stated[1]);addMessage({role:"bot",text:"נעים להכיר, "+stated[1]+"! אזכור את השם בחשבון הזה במכשיר."})}else{const name=safe("minddrop.name","");addMessage({role:"bot",text:name?"קוראים לך "+name+".":"עוד לא סיפרת לי איך קוראים לך. אפשר לכתוב ׳קוראים לי ...׳."})}});return}
  const prior=messages.slice(0,-1).reverse().find(m=>m.role==="bot");
  const query=/[\r\n]/.test(text)?null:MindTaskQuery.recognize(text,req.pending?null:prior?.taskQuery);
  if(query){finishRequest(req,()=>processResult({kind:"query",pending:req.pending,query}));return}
  if(!req.pending){
   const structured=MindQuickSave.recognizeSchedule(text,at);
   if(structured){req.minDelay=0;finishRequest(req,()=>processResult({kind:"structuredBatch",batch:structured,pending:null}));return}
   const capture=MindQuickSave.recognize(text,at);
   if(capture&&!(capture.recoverable&&aiEnabled&&aiState.status==="ready"&&!aiState.busy&&native?.aiAsk)){req.minDelay=0;finishRequest(req,()=>processResult(capture.errors
    ?{kind:"reply",pending:null,text:"לא נשמרו משימות. יש לתקן את הפרטים הבאים:\n"+capture.errors.join("\n")}
    :MindConversation.capture(capture.items,at)));return}
   if(capture?.recoverable)req.captureError=capture.errors.join("\n");
  }
  req.basic=MindConversation.advance(text,at,req.pending);
  if(aiEnabled&&aiState.status==="ready"&&!aiState.busy&&native?.aiAsk&&(req.captureError||MindAi.routeModel(text,req.pending,req.basic,aiPreference))){
   req.model=true;renderChat(true);req.timer=setTimeout(()=>fallbackAi(aiPreference==="deep"?"העיבוד מתארך. נעבור למצב מהיר.":"בוא נדייק רגע את הבקשה, כדי שלא תצטרך להמתין."),aiPreference==="deep"?120000:2200);
   native.aiAsk(req.id,MindAi.envelope(text,req.pending,messages,at),scope);return;
  }
  finishRequest(req,()=>processResult(req.basic));
 }catch(e){finishRequest(req,()=>addMessage({role:"bot",text:"לא הצלחתי לעבד את ההודעה. אפשר לנסות שוב."}))}
}
function basicForRequest(req,message){
 if(message)addMessage({role:"bot",text:message});
 if(req.captureError){addMessage({role:"bot",text:"לא הצלחתי לזהות את המועד בוודאות. לא נשמר דבר. "+req.captureError});return}
 const fallback=req.basic||MindConversation.advance(req.text,req.at,req.pending);
 if(fallback.kind==="commit")addMessage({role:"bot",text:"כדי לשמור, אשר במפורש את הטיוטה."});
 else if(req.model&&fallback.pending&&!req.pending&&/(?:ואחר כך|ולאחר מכן|וגם|בנוסף|ול[א-ת]{3,})/.test(req.text))addMessage({role:"bot",text:"אם יש כאן כמה משימות, כתוב אותן בשורות נפרדות או ממוספרות. כך אוכל לתזמן כל אחת בלי לנחש."});
 else processResult(fallback);
}
function fallbackAi(message){const req=aiRequest;if(!req)return;finishRequest(req,()=>basicForRequest(req,message))}
window.localAiResult=(id,encoded)=>{
 const req=aiRequest;if(!req||req.id!==id||req.scope!==scope||req.finishing)return;
 finishRequest(req,()=>{try{
  const data=JSON.parse(encoded);if(data.error)throw Error(data.error);
  const r=MindAi.apply(data.text,req.text,req.pending,req.at,true);
  if(r.kind==="commit"||(req.captureError&&r.pending?.phase!=="captureChoice"))throw Error("Model may not save or guess unresolved date");
  processResult(r);
 }catch(e){basicForRequest(req,"לא קיבלתי תשובה תקינה מהמודל. נמשיך במצב מהיר.")}});
};
function processResult(parsed){try{
 pending=parsed.pending??null;persist("minddrop.pending",pending);
 if(parsed.kind==="query"){
  if(getCloud().scope!==scope)throw Error("החשבון השתנה. שאל שוב.");
  const live=native?JSON.parse(native.tasks()):safe("minddrop.preview",[]);
  if(!Array.isArray(live)||getCloud().scope!==scope)throw Error("לא ניתן לקרוא את רשימת המשימות כרגע.");
  addMessage({role:"bot",text:MindTaskQuery.answer(parsed.query,live,new Date()),taskQuery:parsed.query.unsupported?MindTaskQuery.validate({action:"count"}):MindTaskQuery.validate(parsed.query)});return;
 }
 if(parsed.kind==="reply"){addMessage({role:"bot",text:parsed.text});return}
 if(parsed.kind==="structuredBatch"){
  const batch=parsed.batch,errors=[...(batch.errors||[])],items=batch.items||[];
  let saved=0,scheduled=0,muted=0,duplicates=0;
  if(getCloud().scope!==scope)throw Error("החשבון השתנה. נסה שוב.");
  const live=native?JSON.parse(native.tasks()):safe("minddrop.preview",[]);
  if(!Array.isArray(live))throw Error("לא ניתן לקרוא משימות קיימות.");
  const key=t=>JSON.stringify([String(t.title||"").trim(),String(t.details||"").trim(),Number(t.dueAt),!!t.remind]);
  const seen=new Set(live.filter(t=>t.status!=="done").map(key));
  for(const entry of items){
   const t=entry.task,k=key(t);
   if(seen.has(k)){duplicates++;continue}
   if(t.dueAt<=Date.now()){errors.push(t.title+" - המועד כבר עבר");continue}
   try{
    const result=save(t);seen.add(k);saved++;
    if(result.alarmState==="scheduled")scheduled++;
    else if(result.alarmState==="muted")muted++;
    else errors.push(result.title+" - נשמרה אך "+(statusNames[result.alarmState]||"הצלצול לא תוזמן"));
   }catch(e){errors.push("לא נשמרה "+t.title+" - "+e.message)}
  }
  renderOverview();renderTimeline();
  const dates=[...new Set(items.map(e=>MindParser.formatDate(new Date(e.task.dueAt))))];
  let summary="נשמרו "+saved+" מתוך "+(batch.total??items.length)+" משימות. "+scheduled+" צלצולים תוזמנו.";
  if(dates.length)summary+=" "+dates.join(", ")+".";
  if(duplicates)summary+=" "+duplicates+" כבר קיימות ולא שוכפלו.";
  if(muted)summary+=" "+muted+" מושהות במצב שקט.";
  if(errors.length)summary+="\n"+errors.join("\n")+"\nאפשר לשלוח שוב רק את הפריטים שדורשים תיקון.";
  addMessage({role:"bot",text:summary});return;
 }
 if(parsed.kind==="commit"){
  const quick=!!parsed.fastCapture,requireAlarm=!!parsed.pending?.requireAlarm;
  if(requireAlarm&&parsed.items.some(e=>!e.task.remind||!e.task.dueAt||e.task.dueAt<=Date.now())){
   if(quick){addMessage({role:"bot",text:"אחד המועדים חלף לפני השמירה. ערוך אותו ובחר שוב שמירה מהירה."});return}
   processResult(MindConversation.review(parsed.pending,new Date(),"אחד המועדים חלף לפני השמירה. "));return;
  }
  if(!quick&&parsed.items.some(e=>e.task.remind&&e.task.dueAt<=Date.now())){processResult(MindConversation.review(parsed.pending,new Date(),"אחד המועדים חלף לפני השמירה. "));return}
  const total=parsed.items.length;let saved=0,scheduled=0,withoutAlarm=0,muted=0;const problems=[],confirmed=[];
  // Save each authorized task separately. Persist progress so retrying cannot repeat earlier successes.
  for(const entry of parsed.items){
   const t=entry.task;
   try{
    // Every captured alarm must still be in the future when it reaches the native bridge.
    if(requireAlarm&&(!t.remind||t.dueAt<=Date.now()))throw Error("המועד עבר. יש לבחור מועד עתידי.");
    const result=save(t);saved++;if(quick)confirmed.push(result.title+" - "+formatted(result.dueAt));
    if(!result.remind)withoutAlarm++;else if(result.alarmState==="scheduled")scheduled++;else if(result.alarmState==="muted")muted++;else problems.push(result.title+" - "+(statusNames[result.alarmState]||"הצלצול לא תוזמן"));
    pending.items.shift();pending.expected=pending.items.length;persist("minddrop.pending",pending.items.length?pending:null);
    if(!quick)addMessage({role:"bot",taskId:result.id,tentative:entry.tentative});
   }catch(e){problems.push("לא נשמרה המשימה ״"+t.title+"״: "+e.message);break}
  }
  if(saved===total)pending=null;
  persist("minddrop.pending",pending);
  renderOverview();renderTimeline();
  let summary=(quick?"שמירה מהירה: ":"")+"נשמרו "+saved+" מתוך "+total+" משימות. "+scheduled+" צלצולים תוזמנו."+(withoutAlarm?" "+withoutAlarm+" משימות ללא צלצול.":"");
  if(muted)summary+=" "+muted+" צלצולים מושהים במצב שקט.";
  if(confirmed.length)summary+="\n"+confirmed.join("\n");
  if(problems.length)summary+="\n"+problems.join("\n");
  if(saved<total)summary+="\nהמשימות שלא נשמרו נשארו בטיוטה. אפשר לערוך, לאשר שוב או לבטל.";
  addMessage({role:"bot",text:summary});
 }
 }catch(e){addMessage({role:"bot",text:"לא ניתן להשלים את הפעולה: "+e.message})}}
let palette="purple";try{palette=localStorage.getItem("minddrop.palette")==="green"?"green":"purple"}catch{}
function applyPalette(){document.documentElement.dataset.palette=palette;const logo=document.querySelector(".brand-mark img");if(logo)logo.src=palette==="green"?"brand-mark-green.svg":"brand-mark.svg";document.querySelectorAll("[data-palette]").forEach(b=>{b.classList.toggle("selected",b.dataset.palette===palette);b.setAttribute("aria-pressed",String(b.dataset.palette===palette))})}
function applyTheme(){applyPalette();const dark=theme==="dark"||(theme==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";document.querySelectorAll("[data-theme]").forEach(b=>{if(b.tagName==="BUTTON"){b.classList.toggle("selected",b.dataset.theme===theme);b.setAttribute("aria-pressed",String(b.dataset.theme===theme))}});try{native?.setTheme(dark)}catch{}}
function options(el,items,all){el.replaceChildren();if(all)el.append(new Option(all,"all"));for(const [key,label] of Object.entries(items))el.append(new Option(typeof label==="string"?label:label.emoji+" "+label.name,key))}
function visibleMode(t){let m=mode;if(m==="auto")m=new Date().getDay()===6?"shabbat":"all";return m==="all"||(m==="work"?t.category==="work":m==="home"?t.category==="home"||t.category==="personal":m==="shabbat"?t.category!=="work":true)}
function showTimeline(cat="all",priority="all"){completed=false;$("toggleCompleted").textContent="פתוחות";$("toggleCompleted").setAttribute("aria-pressed","false");$("filterCategory").value=cat;$("filterPriority").value=priority;changeScreen("timeline")}
const cleanIcons={spark:'<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2ZM20 3v4m-2-2h4M4 17v4m-2-2h4"/>',done:'<path d="m5 12 4 4L19 6"/>',deleted:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6M14 10v6"/>',rescheduled:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',skipped:'<path d="M20 12H4m7-7-7 7 7 7"/>'};
function cleanSymbol(kind,cls=""){const n=node("span",cls);n.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+cleanIcons[kind]+'</svg>';return n}
function reviewable(all){return MindCleanup.ordered(tasks.filter(visibleMode),all)}
function cleanupStart(all=false,resume=false){
 if(!resume||!cleanupSession)cleanupSession=MindCleanup.start(tasks.filter(visibleMode),all);
 changeScreen("cleanup");$("cleanup").scrollTop=0;
}
function cleanupEntry(){
 const review=reviewable(false),all=reviewable(true),unfinished=cleanupSession&&MindCleanup.next(cleanupSession,tasks),summary=cleanupSession?MindCleanup.counts(cleanupSession,tasks):null;
 const box=node("section","cleanup-entry"),head=node("div","cleanup-entry-top"),copy=node("div","cleanup-entry-copy");
 copy.append(node("strong","","בוא ננקה קצת את הראש"),node("p","",unfinished?"כבר עברנו על "+summary.reviewed+" מתוך "+summary.total+" משימות. נמשיך מאיפה שעצרנו?":review.length?review.length+" משימות מחכות להחלטה קטנה. אחת בכל פעם, בלי לחץ.":all.length?"הכל בשליטה. אפשר לעבור על המשימות הפתוחות.":"אין משימות לניקוי כרגע. קח רגע לנשום."));
 head.append(cleanSymbol("spark","cleanup-spark"),copy);box.append(head);
 if(unfinished){const p=node("progress");p.max=summary.total;p.value=summary.reviewed;p.setAttribute("aria-label","התקדמות ניקוי ראש");box.append(p)}
 const actions=node("div","cleanup-entry-buttons");
 const start=button(unfinished?"המשך ניקוי ראש":review.length?"התחל ניקוי ראש":"עבור על המשימות","primary",()=>cleanupStart(!review.length,!!unfinished));start.disabled=!unfinished&&!all.length;actions.append(start);
 if(review.length||unfinished)actions.append(button("כל הפתוחות","chip",()=>cleanupStart(true)));
 box.append(actions);return box
}
function cleanupAction(kind,label,cls,fn){const b=button("", "cleanup-action "+cls,fn);b.append(cleanSymbol(kind),node("span","",label));return b}
function cleanupUndoStrip(){
 if(!availableUndo())return null;
 const u=lastUndo,b=node("div","cleanup-undo");b.append(node("span","",(feedbackLabels[u.kind]||"הפעולה נשמרה")+" · "+u.task.title),button("בטל פעולה","",undoAction));return b
}
function renderCleanup(){
 const wrap=$("cleanupBody");wrap.replaceChildren();
 if(!cleanupSession){cleanupSession=MindCleanup.start(tasks.filter(visibleMode),false)}
 const session=cleanupSession,c=MindCleanup.counts(session,tasks),t=MindCleanup.next(session,tasks);
 const hero=node("div","cleanup-hero");hero.append(node("h1","","ניקוי ראש"),node("p","",session.all?"כל מה שפתוח במרחב החיים שלך.":"משימות שעבר זמנן או עדיין לא קיבלו מועד."));wrap.append(hero);
 const meter=node("div","cleanup-meter"),label=node("div","cleanup-meter-label");label.append(node("strong","",c.reviewed+" מתוך "+c.total+" משימות"),node("span","",c.handled+" טופלו"));const p=node("progress");p.max=Math.max(c.total,1);p.value=c.reviewed;p.setAttribute("aria-label","התקדמות");meter.append(label,p);wrap.append(meter);
 const undo=cleanupUndoStrip();if(undo)wrap.append(undo);
 if(!t){
  const final=node("section","cleanup-celebrate");final.append(cleanSymbol("spark","cleanup-spark"),node("h2","",c.handled?"הראש שלך קצת יותר שקט!":c.total?"סיימנו לעבור על המשימות":"הכל נקי בינתיים"),node("p","",c.handled?"טיפלת ב-"+c.handled+" משימות. כל החלטה קטנה מפנה מקום לדברים החשובים.":"אין צורך לסמן משהו רק כדי לסיים. המשימות שדילגת עליהן נשארות ברשימה."));
  const stats=node("div","cleanup-stats");for(const [n,title]of [[c.done,"בוצעו"],[c.deleted,"הוסרו"],[c.rescheduled,"נקבע מועד"]]){const item=node("div","cleanup-stat");item.append(node("b","",String(n)),node("span","",title));stats.append(item)}final.append(stats);
  if(c.skipped||c.unavailable)final.append(node("p","",[(c.skipped?c.skipped+" דולגו":""),(c.unavailable?c.unavailable+" כבר אינן זמינות לבדיקה":"")].filter(Boolean).join(" · ")));
  final.append(button("חזרה לממעוף הציפור","primary",()=>changeScreen("overview")));
  if(reviewable(true).length)final.append(button("סיבוב נוסף","chip",()=>cleanupStart(true)));
  wrap.append(final);return;
 }
 const card=node("article","cleanup-card"),tags=node("div","cleanup-card-label");
 if(t.sos){card.classList.add("sos-task");tags.append(sosBadge())}
 tags.append(node("span","cleanup-tag"+(t.dueAt&&t.dueAt<Date.now()?" overdue":""),t.dueAt?(t.dueAt<Date.now()?"המועד עבר":"מועד עתידי"):"בלי מועד"),node("span","cleanup-tag",catText(t.category)),node("span","cleanup-tag",priorities[t.priority]||"לא קריטי"));
 card.append(tags,node("h2","",t.title));if(t.details)card.append(node("p","cleanup-detail",t.details));
 const meta=node("div","cleanup-meta");meta.append(node("strong","",formatted(t.dueAt)),node("span","",t.remind?statusNames[t.alarmState]||"צלצול הוגדר":"ללא צלצול"));card.append(meta);
 const actions=node("div","cleanup-actions");actions.append(cleanupAction("done","בוצע","done",()=>requestCleanupDone(t.id)),cleanupAction("deleted","מחיקה","delete",()=>requestDelete(t.id,true)),cleanupAction("rescheduled","מועד חדש","date",()=>openCleanupDate(t.id)),cleanupAction("skipped","דלג כרגע","skip",()=>{MindCleanup.decide(session,t.id,"skipped");renderCleanup();$("cleanup").scrollTop=0}));
 card.append(actions);wrap.append(card);const foot=node("div","cleanup-foot");foot.append(node("span","","אין לחץ. אפשר לעצור ולחזור בכל רגע."),button("העבר קטגוריה","chip",()=>openMoveCategory(t.id)),button("עריכה מלאה","chip",()=>edit(t.id)));wrap.append(foot);
}
function openCleanupDate(id){
 const t=tasks.find(x=>x.id===id);if(!t)return;cleanupDueId=id;$("cleanupDateTitle").textContent=t.title;
 const now=new Date();now.setMinutes(now.getMinutes()+60);$("cleanupDue").min=inputDate(Date.now()+60000);$("cleanupDue").value=inputDate(t.dueAt>Date.now()?t.dueAt:now.getTime());
 $("cleanupRemind").checked=!!t.remind||!t.dueAt;$("cleanupDateError").textContent="";$("cleanupDate").showModal();
}
$("cleanupDateClose").onclick=()=> $("cleanupDate").close();
$("cleanupBack").onclick=()=>changeScreen("overview");
document.querySelectorAll("[data-cleanup-minutes],[data-cleanup-tomorrow]").forEach(b=>b.onclick=()=>{const d=new Date();if(b.dataset.cleanupMinutes)d.setMinutes(d.getMinutes()+Number(b.dataset.cleanupMinutes));else{d.setDate(d.getDate()+Number(b.dataset.cleanupTomorrow));d.setHours(12,0,0,0)}$("cleanupDue").value=inputDate(d.getTime())});
$("cleanupDateForm").onsubmit=e=>{e.preventDefault();
 const t=tasks.find(x=>x.id===cleanupDueId),at=new Date($("cleanupDue").value).getTime();
 if(!t||t.status==="done"){$("cleanupDateError").textContent="המשימה כבר לא פתוחה.";return}
 if(!Number.isFinite(at)||at<=Date.now()){$("cleanupDateError").textContent="צריך לבחור מועד עתידי.";return}
 try{const result=save({...t,dueAt:at,remind:$("cleanupRemind").checked,retry:true,undoable:true});
  const session=cleanupSession;MindCleanup.decide(session,t.id,"rescheduled");rememberUiUndo(t,"rescheduled",[],session);$("cleanupDate").close();refresh();actionFeedback("rescheduled",t.title);
  if(result.remind&&result.alarmState!=="scheduled")tell(statusNames[result.alarmState]||"המועד נשמר, אבל הצלצול לא תוזמן");
 }catch(err){$("cleanupDateError").textContent=err.message}
};
// Bulk category organization deliberately operates on open tasks only, independently of life-mode filters.
let bulkState=null,bulkUndo=null,bulkUndoTimer;
function bulkOpenTasks(cat){return tasks.filter(t=>t.status!=="done"&&t.category===cat).sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.title.localeCompare(b.title,"he"))}
function openBulk(source){
 if(native&&!native.moveTaskCategories){tell("נדרשת גרסה מעודכנת");return}
 if(!readTasks())return;
 const sources=Object.keys(cats),preferred=source&&cats[source]?source:(sources.find(k=>bulkOpenTasks(k).length)||sources[0]);
 bulkState={scope,source:preferred,ids:new Set(),step:0,destination:null};renderBulk();$("bulkDialog").showModal();
}
function bulkClearUndo(){clearTimeout(bulkUndoTimer);bulkUndo=null}
function bulkUndoStrip(){
 if(!bulkUndo||bulkUndo.scope!==scope||Date.now()>=bulkUndo.until)return null;
 const strip=node("div","bulk-undo");const text=node("div");text.append(node("strong","",bulkUndo.count+" משימות הועברו"),node("small","",catText(bulkUndo.source)+" ← "+catText(bulkUndo.destination)));
 strip.append(text,button("בטל העברה","bulk-undo-btn",undoBulk));return strip
}
function undoBulk(){
 const u=bulkUndo;if(!u||u.scope!==scope||Date.now()>=u.until){bulkClearUndo();renderOverview();tell("חלון הביטול הסתיים");return}
 try{
  if(!readTasks())throw Error("לא ניתן לטעון משימות");
  if(native)bridgeResult(native.undoTaskCategories(u.token,scope));
  else{
   if(!cats[u.source]||u.ids.some(id=>!tasks.some(t=>t.id===id&&t.category===u.destination&&t.updatedAt===u.timestamp)))throw Error("אחת המשימות השתנתה. לא בוצע ביטול חלקי.");
   tasks=tasks.map(t=>u.ids.includes(t.id)?{...t,category:u.source,updatedAt:Date.now()}:t);localStorage.setItem(scoped("minddrop.preview"),JSON.stringify(tasks))
  }
  bulkClearUndo();refresh();tell("ההעברה בוטלה. המשימות חזרו ל"+catText(u.source));
 }catch(e){tell(e.message||"לא ניתן לבטל את ההעברה")}
}
function renderBulk(){
 const s=bulkState;if(!s||s.scope!==scope)return;
 const body=$("bulkBody"),footer=$("bulkFooter"),steps=$("bulkSteps");body.replaceChildren();footer.replaceChildren();steps.replaceChildren();$("bulkError").textContent="";
 for(const [i,name]of ["בחירת משימות","קטגוריית יעד","אישור"].entries()){const chip=node("span","bulk-step "+(i===s.step?"active":i<s.step?"passed":""),(i+1)+". "+name);if(i===s.step)chip.setAttribute("aria-current","step");steps.append(chip)}
 const visible=bulkOpenTasks(s.source);
 if(s.step===0){
  s.ids=new Set([...s.ids].filter(id=>visible.some(t=>t.id===id)));
  const label=node("label","bulk-source","מאיזו קטגוריה להעביר?"),select=node("select");select.id="bulkSource";select.setAttribute("aria-label","קטגוריית מקור");
  for(const k of Object.keys(cats)){const o=node("option","",catText(k)+" · "+bulkOpenTasks(k).length);o.value=k;select.append(o)}select.value=s.source;
  select.onchange=()=>{s.source=select.value;s.ids.clear();renderBulk()};label.append(select);body.append(label);
  const bar=node("div","bulk-select-bar"),count=node("strong","",visible.length+" משימות פתוחות"),all=button("","bulk-select-all",()=>{s.ids=s.ids.size===visible.length?new Set():new Set(visible.map(t=>t.id));renderBulkSelection()});all.id="bulkSelectAll";all.disabled=!visible.length;bar.append(count,all);body.append(bar);
  const list=node("div","bulk-list");list.id="bulkList";
  if(!visible.length)list.append(node("div","bulk-empty","הכול מסודר כאן. בחר קטגוריה אחרת."));
  for(const task of visible){
   const row=node("label","bulk-task"),check=node("input");check.type="checkbox";check.checked=s.ids.has(task.id);check.dataset.task=task.id;check.setAttribute("aria-label","בחר "+task.title);
   const title=node("div");title.append(node("strong","",task.title),node("small","",formatted(task.dueAt)+(task.sos?" · SOS":"")));row.append(check,title);check.onchange=()=>{if(check.checked)s.ids.add(task.id);else s.ids.delete(task.id);renderBulkSelection()};list.append(row);
  }
  body.append(list);
  const summary=node("div","bulk-count");summary.id="bulkCount";
  const primary=button("העבר לקטגוריה","primary",()=>{s.step=1;s.destination=null;renderBulk()});primary.id="bulkNext";footer.append(summary,primary);
  function renderBulkSelection(){
   summary.textContent=s.ids.size+" נבחרו";primary.disabled=!s.ids.size||s.ids.size>5000;all.textContent=s.ids.size===visible.length&&visible.length?"בטל בחירה":"בחר הכול";
   all.setAttribute("aria-pressed",String(!!visible.length&&s.ids.size===visible.length));
   for(const input of list.querySelectorAll('input[type=checkbox]')){input.checked=s.ids.has(input.dataset.task);input.closest("label").classList.toggle("selected",input.checked)}
  }
  renderBulkSelection();
 }else if(s.step===1){
  body.append(node("h3","bulk-question","לאן להעביר "+s.ids.size+" משימות?"),node("p","subtle","מקטגוריה "+catText(s.source)));
  const grid=node("div","bulk-destinations");
  for(const [k,c]of Object.entries(cats)){
   if(k===s.source)continue;
   const dest=button("","bulk-destination",()=>{s.destination=k;for(const b of grid.children){b.classList.toggle("selected",b.dataset.category===k);b.setAttribute("aria-pressed",String(b.dataset.category===k))}next.disabled=false});
   dest.dataset.category=k;dest.classList.toggle("selected",s.destination===k);dest.setAttribute("aria-pressed",String(s.destination===k));dest.append(node("span","bulk-emoji",c.emoji),node("strong","",c.name),node("small","",bulkOpenTasks(k).length+" פתוחות"));grid.append(dest)
  }
  body.append(grid);
  const next=button("המשך לאישור","primary",()=>{if(s.destination&&cats[s.destination]){s.step=2;renderBulk()}});next.id="bulkConfirmStep";next.disabled=!s.destination;footer.append(button("חזרה","secondary",()=>{s.step=0;renderBulk()}),next)
 }else{
  body.append(node("div","bulk-success-icon","↔"),node("h3","bulk-confirm-title","להעביר "+s.ids.size+" משימות?"));
  const route=node("div","bulk-route");route.append(node("span","",catText(s.source)),node("span","bulk-arrow","←"),node("span","",catText(s.destination)));body.append(route,node("p","bulk-safe","רק הקטגוריה משתנה. כל המועדים, הצלצולים, העדיפויות והפירוט נשמרים."));
  const confirm=button("אשר העברה","primary",()=>{
   confirm.disabled=true;
   try{
    if(s.scope!==scope||!readTasks()||!cats[s.source]||!cats[s.destination]||s.source===s.destination||[...s.ids].some(id=>!tasks.some(t=>t.id===id&&t.category===s.source&&t.status!=="done")))throw Error("הרשימה השתנתה. סגור ופתח מחדש את המיון.");
    const ids=[...s.ids],timestamp=Date.now();let token=null;
    if(native){const result=bridgeResult(native.moveTaskCategories(JSON.stringify(ids.map(id=>({id,from:s.source}))),s.destination,scope));if(result.moved!==ids.length||!result.token)throw Error("לא ניתן לאמת את תוצאת ההעברה");token=result.token}
    else{const updated=tasks.map(t=>s.ids.has(t.id)?{...t,category:s.destination,updatedAt:timestamp}:t);localStorage.setItem(scoped("minddrop.preview"),JSON.stringify(updated));tasks=updated}
    bulkClearUndo();bulkUndo={scope,source:s.source,destination:s.destination,count:ids.length,ids,token,timestamp,until:Date.now()+300000};
    bulkUndoTimer=setTimeout(()=>{bulkClearUndo();if(current==="overview")renderOverview()},300000);
    $("bulkDialog").close();refresh();tell(ids.length+" משימות הועברו ל"+catText(s.destination));
   }catch(e){$("bulkError").textContent=e.message||"ההעברה נכשלה";confirm.disabled=false}
  });confirm.id="bulkConfirm";footer.append(button("חזרה","secondary",()=>{s.step=1;renderBulk()}),confirm)
 }
}
$("closeBulk").onclick=()=>$("bulkDialog").close();
$("bulkDialog").addEventListener("close",()=>{bulkState=null});
function renderOverview(){const open=tasks.filter(t=>t.status!=="done"),display=open.filter(visibleMode),wrap=$("overviewBody");wrap.replaceChildren();wrap.append(cleanupEntry());const bulkStrip=bulkUndoStrip();if(bulkStrip)wrap.append(bulkStrip);const bulkEntry=button("","bulk-entry",()=>openBulk());bulkEntry.id="openBulk";const bulkLabel=node("div");bulkLabel.append(node("strong","","מיון מרובה"),node("small","","בחר כמה משימות והעבר אותן יחד"));bulkEntry.append(node("span","bulk-entry-icon","↔"),bulkLabel,node("span","bulk-entry-arrow","‹"));wrap.append(bulkEntry);const card=button("", "all-card",()=>showTimeline());const label=node("div");label.append(node("strong","","כל המשימות"),node("small","","מסודרות לפי מועד"));card.append(label,node("b","",String(open.length)));wrap.append(card);
 const categoryHeader=node("div","category-heading");categoryHeader.append(node("h3","section-label","הקטגוריות שלי"),button("＋ ניהול קטגוריות","category-manage",openCategories));wrap.append(categoryHeader);const grid=node("div","grid");for(const [k,c]of Object.entries(cats)){const count=display.filter(t=>t.category===k).length;if((mode==="work"&&k!=="work")||(mode==="home"&&!["home","personal"].includes(k))||((mode==="shabbat"||(mode==="auto"&&new Date().getDay()===6))&&k==="work"))continue;const tile=button("","category-card",()=>showTimeline(k));tile.dataset.category=k;const ico=node("span","tile-icon emoji-icon",c.emoji);ico.setAttribute("aria-hidden","true");tile.append(ico,node("b","",String(count)),node("strong","",c.name));grid.append(tile)}wrap.append(grid);wrap.append(node("h3","section-label","לפי עדיפות"));const pr=node("div","grid priority-grid");for(const[k,name]of Object.entries(priorities)){const tile=button("","category-card",()=>showTimeline("all",k));tile.append(node("div","stripe "+k),node("b","",String(display.filter(t=>t.priority===k).length)),node("strong","",name));pr.append(tile)}wrap.append(pr)}
function groupLabel(t){if(!t.dueAt)return "ללא מועד מוגדר";const d=new Date(t.dueAt),n=new Date(),tom=new Date(n);tom.setDate(tom.getDate()+1);if(t.status!=="done"&&t.dueAt<n.getTime())return "באיחור";if(MindParser.dateKey(d)===MindParser.dateKey(n))return "היום";if(MindParser.dateKey(d)===MindParser.dateKey(tom))return "מחר";return d.toLocaleDateString("he-IL",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
function renderTimeline(){const attention=reviewable(false);$("timelineCleanup").replaceChildren();if(attention.length&&!completed){const c=button("", "cleanup-timeline",()=>cleanupStart(false,!!(cleanupSession&&MindCleanup.next(cleanupSession,tasks))));c.append(node("span","","✦  "+attention.length+" משימות מחכות להחלטה"),node("span","","ניקוי ראש  ›"));$("timelineCleanup").append(c)}const wrap=$("timelineBody");wrap.replaceChildren();const cat=$("filterCategory").value,pri=$("filterPriority").value;const filtered=tasks.filter(t=>(completed?t.status==="done":t.status!=="done")&&(cat==="all"||cat===t.category)&&(pri==="all"||pri===t.priority)).sort((a,b)=>(a.dueAt??Number.MAX_SAFE_INTEGER)-(b.dueAt??Number.MAX_SAFE_INTEGER)||b.createdAt-a.createdAt);if(!filtered.length){wrap.append(node("div","empty","אין כאן משימות כרגע. אפשר להוסיף משימה במסך השיחה."));return}
 const groups=new Map();for(const t of filtered){const key=groupLabel(t);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}for(const [key,arr]of groups){wrap.append(node("h3","group-title",key));const g=node("div","task-group");for(const t of arr){const row=node("article","task-row "+(t.status==="done"?"done":""));const main=button("","task-main",()=>edit(t.id));main.append(node("strong","",t.title));const meta=node("div","meta");meta.append(node("span","",catText(t.category)),node("span","",priorities[t.priority]||""));main.append(meta);if(t.remind||t.alarmState==="cancelled")main.append(node("div","alarm-state "+(["permission","failed","missed"].includes(t.alarmState)?"warn":""),statusNames[t.alarmState]||""));if(t.dueAt)meta.append(node("span","",new Date(t.dueAt).toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit",hour12:false})));const actions=node("div","task-quick-actions");actions.append(completeButton(t),button("↔ העבר","quick-move",()=>openMoveCategory(t.id)));if(t.sos){row.classList.add("sos-task");main.prepend(sosBadge())}row.append(node("div","stripe "+t.priority),main,actions);g.append(row)}wrap.append(g)}}
function changeScreen(name){current=name;document.body.dataset.screen=name;document.querySelectorAll(".screen").forEach(e=>e.classList.toggle("active",e.id===name));document.querySelectorAll("nav button").forEach(e=>{const selected=e.dataset.screen===(name==="cleanup"?"overview":name);e.classList.toggle("selected",selected);e.setAttribute("aria-current",selected?"page":"false")});if(name==="timeline")renderTimeline();if(name==="overview")renderOverview();if(name==="cleanup")renderCleanup();if(name==="chat")renderChat(true)}

function renderRepeat(){const p=$("repeatPreset").value;$("repeatCustom").classList.toggle("hidden",p!=="custom");$("repeatOptions").classList.toggle("hidden",p==="none")}
function loadRepeat(t){const r=t.repeat||null;const preset=r?r.unit+":"+r.every:"none";$("repeatPreset").value=[...$("repeatPreset").options].some(o=>o.value===preset)?preset:"custom";$("repeatEvery").value=r?.every||2;$("repeatUnit").value=r?.unit||"day";$("repeatUntil").value=r?.until?MindParser.dateKey(new Date(r.until)):"";$("repeatSeries").checked=true;$("repeatEditChoice").classList.toggle("hidden",!r);renderRepeat()}
function readRepeat(due,old){const p=$("repeatPreset").value;if(old.repeat&&!$("repeatSeries").checked)return old.repeat;if(p==="none")return null;if(!due||!$("editRemind").checked)throw Error("לתזכורת חוזרת נדרש תאריך וצלצול פעיל.");const [unit,raw]=p==="custom"?[$("repeatUnit").value,$("repeatEvery").value]:p.split(":");const every=Number(raw);if(!Number.isInteger(every)||every<1||every>365)throw Error("בחר מרווח בין 1 ל-365.");const until=$("repeatUntil").value?new Date($("repeatUntil").value+"T23:59:59").getTime():0;if(until&&until<due)throw Error("תאריך הסיום חייב להיות אחרי תחילת החזרה.");if(old.repeat&&!$("repeatSeries").checked)return old.repeat;return {unit,every,until}}
$("repeatPreset").onchange=renderRepeat;
function edit(id){const t=tasks.find(t=>t.id===id);if(!t)return;editId=id;$("editTitle").value=t.title;$("editDetails").value=t.details||"";$("editCategory").value=t.category;$("editPriority").value=t.priority;$("editSos").checked=!!t.sos;$("editDue").value=inputDate(t.dueAt);$("editRemind").checked=!!t.remind;loadRepeat(t);$("editInfo").textContent=t.remind?statusNames[t.alarmState]||"":"";$("retry").disabled=!t.remind||!t.dueAt||t.dueAt<=Date.now()||t.status==="done";$("markDone").querySelector("span").textContent=t.status==="done"?"פתח מחדש":"סמן כבוצע";$("editor").showModal()}
function saveEditor(retry=false,complete=false){const old=tasks.find(x=>x.id===editId);if(!old)return;let due=$("editDue").value?new Date($("editDue").value).getTime():null;
 // datetime-local has minute precision. Preserve the original seconds if the user didn't change the displayed time.
 if($("editDue").value===inputDate(old.dueAt))due=old.dueAt;
 if(old.details&&!$("editDetails").value.trim()){$("editInfo").textContent="יש להשאיר פירוט למשימה.";return}
 if($("editRemind").checked&&!due){$("editInfo").textContent="בחר מועד לצלצול.";return}
 try{const repeat=readRepeat(due,old);const t=save({...old,repeat,repeatSeries:$("repeatSeries").checked,title:$("editTitle").value.trim(),details:$("editDetails").value.trim(),category:$("editCategory").value,priority:$("editPriority").value,sos:$("editSos").checked,dueAt:due,remind:complete&&old.status!=="done"?false:$("editRemind").checked,status:complete?(old.status==="done"?"open":"done"):old.status,retry});$("editor").close();refresh();tell(t.remind?statusNames[t.alarmState]||"נשמר":"המשימה נשמרה")}catch(e){$("editInfo").textContent=e.message}}
function renderAlarmDiagnostics(){
 const list=$("alarmDiagnosticEvents");list.replaceChildren();
 if(!native?.alarmDiagnostics){list.append(node("p","subtle fine","אבחון זמין בגרסה המעודכנת באנדרואיד."));return}
 try{
  const events=JSON.parse(native.alarmDiagnostics()),labels={scheduled:"תוזמן",received:"Android הפעיל את הצלצול",recovered:"ניסיון שחזור",sound_started:"הצליל התחיל",overlay_shown:"חלון צף נוסף למסך",in_app_card_shown:"כרטיס בתוך האפליקציה הוצג",alarm_screen_shown:"מסך צלצול הוצג",alarm_screen_failed:"פתיחת מסך צלצול נכשלה",delay_editor_opened:"מסך דחייה מותאמת נפתח",delay_editor_failed:"מסך דחייה מותאמת לא נפתח",delay_submit_failed:"הדחייה לא נשמרה",alarm_control_failed:"פעולת התראה נכשלה",audio_silenced:"מנגנון בטיחות / השתקה עצר את הצליל",overlay_unavailable:"חלון צף לא זמין",sound_failed:"הצליל נכשל",service_failed:"הפעלת רקע נכשלה",fallback_notification:"נשלחה התראת גיבוי",notification_failed:"התראת גיבוי נכשלה",retry_failed:"תזמון גיבוי נכשל",schedule_failed:"תזמון נכשל",permission:"הרשאה חסרה",snoozed:"נדחה",snooze_failed:"הדחייה נכשלה",done:"בוצע",cancel:"בוטל"};
  if(!events.length)list.append(node("p","subtle fine","עדיין אין אירועים. נסה את בדיקת הצלצול."));
  for(const e of events.slice(0,15)){const r=node("div","alarm-event");r.append(node("strong","",labels[e.event]||e.event),node("span","",new Date(e.at).toLocaleString("he-IL",{day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})));if(e.due&&["received","recovered","sound_started"].includes(e.event))r.append(node("small","", "איחור: "+Math.max(0,Math.round((e.at-e.due)/1000))+" שניות"));if(e.error)r.append(node("small","",e.error));list.append(r)}
 }catch{list.append(node("p","subtle fine","לא ניתן לקרוא את יומן האבחון."))}
}
// The local alarm presentation is independent of the chat, its model, and cloud sync.
let globalMuted=false,quietBusy=false,quietTimer=null;
let alarmMode="normal";
const modeText={normal:"רגיל",silent:"שקט",paused:"מושהה"};
function renderQuiet(){
 try{globalMuted=native?.globalMute?!!native.globalMute():!!permissions.muted;alarmMode=native?.notificationMode?native.notificationMode():(globalMuted?"silent":"normal")}catch{}
 if(!Object.prototype.hasOwnProperty.call(modeText,alarmMode))alarmMode="normal";
 const bar=$("quietBar"),label=$("quietLabel");bar.dataset.mode=alarmMode;label.hidden=alarmMode==="normal";label.textContent=alarmMode==="normal"?"":modeText[alarmMode];
 $("quietIcon").replaceChildren(document.querySelector('[data-alarm-mode="'+alarmMode+'"] svg').cloneNode(true));
 $("quietToggle").setAttribute("aria-label","מצב התראות: "+modeText[alarmMode]);$("quietToggle").setAttribute("aria-checked",String(globalMuted));
 $("quietToggle").disabled=quietBusy||(!native?.setNotificationMode&&!native?.setGlobalMute);
 for(const b of document.querySelectorAll("[data-alarm-mode]")){b.setAttribute("aria-pressed",String(b.dataset.alarmMode===alarmMode));b.disabled=quietBusy||(b.dataset.alarmMode==="paused"&&!native?.setNotificationMode)}
 $("quietSettings").value=alarmMode;$("quietSettings").disabled=$("quietToggle").disabled;
 $("quietSettingsInfo").textContent="רגיל: צליל, רטט וחלון צף. שקט: חלונות צפים ללא צליל או רטט. מושהה: אין התראות משימות; המשימות נשמרות. בשקט ובהשהיה יופיעו בדיקות מצב שקטות לאחר שעה, שעתיים ושלוש שעות.";
 if($("setup").open)renderTone();
}
function closeQuietMenu(){$("quietMenu").classList.add("hidden");$("quietToggle").setAttribute("aria-expanded","false")}
function setAlarmMode(value){
 closeQuietMenu();if(quietBusy||value===alarmMode)return;
 if(!native?.setNotificationMode&&(!native?.setGlobalMute||value==="paused"))return;
 quietBusy=true;renderQuiet();quietTimer=setTimeout(()=>{quietBusy=false;refresh();tell("בדוק שמצב ההתראות השתנה.")},3000);
 try{if(native.setNotificationMode)native.setNotificationMode(value);else native.setGlobalMute(value==="silent")}catch{clearTimeout(quietTimer);quietBusy=false;renderQuiet();tell("לא ניתן לשנות מצב התראות.")}
}
function toggleQuiet(){setAlarmMode(globalMuted?"normal":"silent")}
window.globalMuteChanged=ok=>{clearTimeout(quietTimer);quietBusy=false;refresh();tell(!ok?"לא ניתן להשלים את השינוי.":alarmMode==="paused"?"התראות מושהות. המשימות נשמרות בציר הזמן.":alarmMode==="silent"?"התראות שקטות הופעלו.":"ההתראות העתידיות חזרו לפעול.")};
// Sound selection is device-wide and independent of the account and chat.
let tonePreviewActive=false,tonePreviewTimer=null;
function stopTonePreview(){
 clearTimeout(tonePreviewTimer);tonePreviewActive=false;
 try{native?.stopAlarmTonePreview?.()}catch{}
 $("previewTone").textContent="▶ השמע";
}
function renderTone(){
 const supported=!!native?.alarmTone&&!!native?.setAlarmTone&&!!native?.previewAlarmTone;
 let id="classic";try{if(supported)id=native.alarmTone()}catch{}
 $("alarmTone").value=["classic","bells","pulse","rise"].includes(id)?id:"classic";
 $("alarmTone").disabled=!supported;$("previewTone").disabled=!supported||globalMuted;
 if(globalMuted){stopTonePreview();$("toneStatus").textContent="מצב שקט מופעל. אפשר לבחור צליל, אך לא להשמיע אותו."}
 else if(!supported)$("toneStatus").textContent="בחירת הצליל זמינה באפליקציית אנדרואיד.";
 else if(!$("toneStatus").textContent||$("toneStatus").textContent.startsWith("מצב שקט מופעל"))$("toneStatus").textContent="הבחירה נשמרת במכשיר.";
}
$("alarmTone").onchange=()=>{
 stopTonePreview();let ok=false;try{ok=!!native?.setAlarmTone?.($("alarmTone").value)}catch{}
 $("toneStatus").textContent=ok?"הצלצול נבחר ונשמר.":"לא ניתן לשמור את בחירת הצלצול.";
 renderTone();
};
$("previewTone").onclick=()=>{
 if(tonePreviewActive){stopTonePreview();$("toneStatus").textContent="ההשמעה נעצרה.";return}
 try{native?.previewAlarmTone?.()}catch{$("toneStatus").textContent="לא ניתן להשמיע את הצליל."}
};
window.alarmTonePreviewResult=ok=>{
 if(!$("setup").open||globalMuted){stopTonePreview();return}
 if(!ok){stopTonePreview();$("toneStatus").textContent="לא ניתן להשמיע כעת. בדוק אם יש תזכורת פעילה או מצב שקט.";return}
 tonePreviewActive=true;$("previewTone").textContent="■ עצור";$("toneStatus").textContent="משמיע דוגמה קצרה…";
 clearTimeout(tonePreviewTimer);tonePreviewTimer=setTimeout(()=>{stopTonePreview();$("toneStatus").textContent="ההשמעה הסתיימה.";},3200);
};
$("setup").addEventListener("close",()=>{stopTonePreview();$("toneStatus").textContent=""});
$("shareInstallerApk").onclick=()=>{try{native?.shareInstallerApk?.()}catch{tell("לא ניתן לשתף קובץ התקנה. אפשר לשתף את is.gd/minddrop")}};
$("shareMindDrop").onclick=()=>{try{native?.shareMindDrop?.()}catch{tell("אפשר לשתף את הכתובת is.gd/minddrop")}};
$("welcomeHelp").onclick=showHelp;
$("settingsHelp").onclick=()=>{$("setup").close();showHelp()};
$("helpStart").onclick=()=>{$("chatHelpDialog").close();if(current==="chat")$("input").focus()};
$("tryExample").onclick=()=>{
 if($("input").value.trim()){tell("נשאיר את הטקסט שכבר כתבת.");return}
 $("input").value="תזכיר לי מחר בעשר להתקשר לאבי";resizeInput();$("input").focus();
};

let alarmNowKey="",alarmNowMode="",alarmNowExpanded=false,alarmNowSignature="";
function renderAlarmPresentation(force=false){
 const box=$("alarmNow");
 if(!native?.alarmPresentation||!box)return;
 let p;try{p=JSON.parse(native.alarmPresentation())}catch{return}
 const card=p.card;
 if(alarmMode==="paused"||!card||!card.id||p.localAttached){box.classList.add("hidden");box.replaceChildren();alarmNowKey="";alarmNowSignature="";return}
 const state=card.visualState||"ringing",handled=state==="done"||state==="snoozed",silent=!handled&&card.audioState==="silent",key=scope+"|"+card.id+"|"+card.dueAt+"|"+state;
 if(key!==alarmNowKey){alarmNowKey=key;alarmNowMode="";alarmNowExpanded=false}
 const signature=JSON.stringify([p.ringing,p.retained,p.queueTitles,card,alarmNowMode,alarmNowExpanded,globalMuted]);
 if(!force&&signature===alarmNowSignature)return;
 alarmNowSignature=signature;
 const act=(action,mins=0)=>{try{native.alarmCardAction(card.id,action,mins,Number(card.dueAt),state,scope)}catch{tell("לא ניתן לבצע את הפעולה. פתח את מסך הצלצול.")}};
 const mode=m=>{alarmNowMode=m;renderAlarmPresentation(true)};
 box.replaceChildren();box.classList.remove("hidden");box.dataset.state=state;box.classList.toggle("sos-task",!!card.sos);
 if(card.sos)box.append(sosBadge());
 box.append(node("div","alarm-now-kicker",handled?"✓ התראה ממתינה להסרה":silent?"● תזכורת ממתינה · הצליל כבוי":"● תזכורת מצלצלת עכשיו"),
 node("strong","alarm-now-title",card.title||"תזכורת"));
 const time=new Date(Number(card.dueAt)).toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit"});
 const desc=handled?(state==="done"?"סומנה כבוצעה":"נדחתה עד "+formatted(Number(card.nextAt))):silent?"הצליל הופסק; המשימה עדיין מחכה לטיפול":"הצלצול ממתין לבחירה שלך";
 box.append(node("div","alarm-now-info",time+" · "+desc));
 if(!handled&&!silent)box.append(button("השתק רק עכשיו","alarm-now-mute",()=>act("mute_all")));
 if(!handled&&native?.setGlobalMute){box.append(button(globalMuted?"החזר צלצולים לעתיד":"מצב שקט מתמשך","alarm-now-quiet",()=>toggleQuiet()),node("small","alarm-now-info",globalMuted?"כל ההתראות ימשיכו להופיע בשקט.":"רק עכשיו: התזכורות הממתינות. מצב שקט: גם התראות עתידיות, עד שתבטל."));}
 const names=Array.isArray(p.queueTitles)?p.queueTitles.slice(1,4):[];if(names.length)box.append(node("small","alarm-now-info","נוספות: "+names.join(" · ")));
 if(p.ringing>1&&!names.length)box.append(node("small","alarm-now-info",(p.ringing-1)+" תזכורות נוספות מחכות בתור"));
 const other=Number(p.retained||0)-(handled?1:0);if(other>0)box.append(node("small","alarm-now-info",other+" כרטיסים נוספים מחכים להסרה"));
 if(card.actionError)box.append(node("p","alarm-now-info",card.actionError));
 if(card.details){box.append(button(alarmNowExpanded?"הסתר פירוט":"הצג פירוט","alarm-now-link",()=>{alarmNowExpanded=!alarmNowExpanded;renderAlarmPresentation(true)}));if(alarmNowExpanded)box.append(node("p","alarm-now-details",card.details))}
 const row=node("div","alarm-now-actions");
 if(handled){row.append(button("הסר מהמסך","alarm-now-neutral",()=>act("dismiss_visual")));box.append(row,node("small","alarm-now-info","יישאר כאן עד שתסיר אותו ידנית."));}
 else if(alarmNowMode==="snooze"){for(const m of [5,10,30,60])row.append(button(m===60?"שעה":m+" דק׳","alarm-now-snooze",()=>act("snooze",m)));const custom=node("div","alarm-now-actions");if(native.openAlarmReschedule)custom.append(button("זמן מותאם","alarm-now-snooze",()=>native.openAlarmReschedule(card.id,Number(card.dueAt),scope)));else if(native.openRinging)custom.append(button("זמן מותאם","alarm-now-snooze",()=>native.openRinging()));custom.append(button("חזרה","alarm-now-neutral",()=>mode("")));box.append(node("div","alarm-now-info","מתי להזכיר שוב?"),row,custom);}
 else if(alarmNowMode==="delete"){row.append(button("מחק התראה","alarm-now-delete",()=>act("cancel")),button("חזרה","alarm-now-neutral",()=>mode("")));box.append(node("div","alarm-now-info","להסיר את הצלצול? המשימה תישאר ברשימה."),row);}
 else{row.append(button("✓ בוצע","alarm-now-done",()=>act("done")),button("דחייה","alarm-now-snooze",()=>mode("snooze")),button("מחק התראה","alarm-now-delete",()=>mode("delete")));box.append(row);if(native.openRinging)box.append(button("פרטים ו-Action Item ↗","alarm-now-link",()=>native.openRinging()))}
}
window.alarmPresentationChanged=()=>{refresh()};
function renderPermissions(){
 const banner=$("permissionBanner");banner.replaceChildren();const ringing=tasks.filter(t=>t.status==="open"&&t.alarmState==="ringing");
 const warnings=[];if(!permissions.exact)warnings.push("תזמון מדויק");if(!permissions.notifications)warnings.push("התראות");if(!permissions.fullScreen)warnings.push("מסך נעול");if(permissions.overlay===false)warnings.push("חלון צף");if(!globalMuted&&permissions.alarmVolume===0)warnings.push("עוצמת שעון מעורר על אפס");
 if(!native){banner.classList.remove("hidden");banner.append(node("span","","מצב הדגמה בלבד. האתר אינו יכול להפעיל שעון מעורר בטלפון."))}
 else if(ringing.length&&native.openRinging&&!native.alarmPresentation){banner.classList.remove("hidden");banner.append(node("span","",ringing[0].title+(ringing.length>1?" · ועוד "+(ringing.length-1):"")+" · מצלצלת כעת"),button("פתח צלצול","",()=>native.openRinging()))}
 else if(warnings.length){banner.classList.remove("hidden");banner.append(node("span","","יש לבדוק: "+warnings.join(" · ")),button("הגדרות צלצול","",showSetup))}
 else banner.classList.add("hidden");
 const box=$("setupStatus");box.replaceChildren();const checks=[["תזמונים מדויקים",permissions.exact],["הצגת התראות",permissions.notifications],["הצגה במסך נעול",permissions.fullScreen]];
 if(typeof permissions.overlay==="boolean")checks.push(["חלון צף מעל אפליקציות",permissions.overlay]);
 $("overlayHelp").classList.toggle("hidden",permissions.overlay!==false||!native?.requestOverlayPermission);
 if(typeof permissions.alarmVolume==="number"&&permissions.alarmVolume>=0)checks.push(["עוצמת שעון מעורר",permissions.alarmVolume>0]);
 for(const [label,ok]of checks){const r=node("div","setup-row");r.append(node("span","",label),node("span",ok?"ok":"no",ok?"תקין":"נדרש טיפול"));box.append(r)}
 $("allow").disabled=!native||(permissions.exact&&permissions.notifications&&permissions.fullScreen&&permissions.overlay!==false);
 $("tryAlarm").disabled=!native||!permissions.exact;
 $("xiaomiHelp").classList.toggle("hidden",!permissions.xiaomi);renderAlarmDiagnostics();
}
function showSetup(){readTasks();renderQuiet();renderPermissions();renderTone();cloud=getCloud();renderCloud();if(!$("setup").open)$("setup").showModal()}
function refresh(){readTasks();renderQuiet();renderPermissions();renderAlarmPresentation();renderOverview();renderTimeline();renderChat();if(current==="cleanup")renderCleanup()}
function renderCloud(){
 const signed=!!cloud.signedIn&&scope!=="guest";
 $("welcomeAccount").classList.toggle("hidden",signed||!native?.accountState);$("shareMindDrop").disabled=!native?.shareMindDrop;$("shareInstallerApk").disabled=!native?.shareInstallerApk;
 $("accountLabel").textContent=signed?cloud.email:"חשבון אישי";
 $("accountText").textContent=signed?cloud.syncStatus||"חשבון מחובר":"התחבר כדי לגבות את המשימות";
 $("openAccount").textContent=signed?"ניהול חשבון":"כניסה לחשבון";
 $("syncNow").classList.toggle("hidden",!signed);$("syncNow").disabled=!!cloud.syncing||!!cloud.busy;
 $("importLocal").classList.toggle("hidden",!signed||!cloud.guestCount);
 $("signedOut").classList.toggle("hidden",signed);$("signedIn").classList.toggle("hidden",!signed);
 $("signedInEmail").textContent=cloud.email||"";$("syncDetail").textContent=cloud.syncStatus||"";
 $("installedVersion").textContent=cloud.version||"3.9.7";
 $("accountNotice").textContent=cloud.notice||"";$("cloudNotice").textContent=cloud.notice||"";
 $("loginButton").disabled=!!cloud.busy||!native?.accountLogin;$("signupButton").disabled=$("loginButton").disabled;$("resendEmail").disabled=!!cloud.busy||!native?.resendConfirmation;
 $("logoutButton").disabled=!!cloud.busy;$("checkUpdates").disabled=!!cloud.busy||!native?.checkUpdates;
 $("downloadUpdate").classList.toggle("hidden",!cloud.update);$("downloadUpdate").disabled=!!cloud.busy;
 $("updateBanner").classList.toggle("hidden",!cloud.update);
 $("updateBannerLabel").textContent=cloud.update?"גרסה "+cloud.update.version_name+" זמינה":"";
 $("updateBanner").disabled=!!cloud.busy;
 $("updateInfo").textContent=cloud.update?"גרסה "+cloud.update.version_name+" זמינה. "+(cloud.update.notes||""):signed?"בדיקה אוטומטית בפתיחה. אפשר גם לבדוק ידנית.":"התחבר לחשבון כדי לקבל עדכונים.";
}
function showImport(){if(!$("importDialog").open){$("importDescription").textContent="יש "+cloud.guestCount+" משימות מקומיות. להעביר אותן לחשבון "+cloud.email+"?";$("importDialog").showModal()}}
window.cloudChanged=()=>{
 const old=cloud,prevScope=scope;cloud=getCloud();scope=cloud.scope||"guest";
 if(prevScope!==scope){
  clearTimeout(aiRequest?.timer);aiRequest=null;renderAi();cleanupSession=null;clearUndo();bulkClearUndo();bulkState=null;$("actionFeedback").classList.add("hidden");
  for(const id of ["editor","deleteConfirm","doneConfirm","categoriesDialog","categoryDeleteConfirm","moveCategoryDialog","bulkDialog","accountDialog","setup","logoutDialog","importDialog","aiSetup","cleanupDate"])if($(id).open)$(id).close();
  categoryKey="";readTasks();messages=safe("minddrop.chat",[]);pending=safe("minddrop.pending",null);theme=safe("minddrop.theme","system");mode=safe("minddrop.mode","auto");aiPreference=safe("minddrop.aiPreference","fast");aiEnabled=safe("minddrop.aiEnabled",true)!==false;renderAi();$("mode").value=mode;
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
document.querySelectorAll("[data-example]").forEach(b=>b.addEventListener("click",()=>{if($("input").value.trim()){tell("נשאיר את הטקסט שכבר כתבת.");return}$("input").value=b.dataset.example;resizeInput();$("input").focus()}));
$("composer").addEventListener("submit",e=>{e.preventDefault();if(aiRequest)return;let t=$("input").value;$("input").value="";resizeInput();send(t)});
$("mic").onclick=()=>{if(native)native.dictate();else tell("הכתבה זמינה באפליקציית אנדרואיד המותקנת.")};
$("input").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();$("composer").requestSubmit()}});
$("input").addEventListener("input",resizeInput);
$("input").addEventListener("focus",()=>requestAnimationFrame(scrollBottom));
function updateViewport(){requestAnimationFrame(()=>{window.scrollTo(0,0);resizeInput();scrollBottom()})}
window.addEventListener("resize",updateViewport);window.visualViewport?.addEventListener("resize",updateViewport);updateViewport();
document.querySelectorAll("button[data-theme]").forEach(b=>b.onclick=()=>{theme=b.dataset.theme;persist("minddrop.theme",theme);applyTheme()});
document.querySelectorAll("button[data-palette]").forEach(b=>b.onclick=()=>{palette=b.dataset.palette;try{localStorage.setItem("minddrop.palette",palette)}catch{}applyPalette()});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applyTheme);
applyTheme();
$("openAccount").onclick=()=>{cloud=getCloud();renderCloud();$("accountDialog").showModal()};$("welcomeAccount").onclick=$("openAccount").onclick;
$("closeAccount").onclick=()=>{$("accountPassword").value="";$("accountDialog").close()};
$("continueLocal").onclick=$("closeAccount").onclick;
function authSubmit(signup){if(!$("accountForm").reportValidity())return;const pwd=$("accountPassword").value;native?.accountLogin($("accountEmail").value,pwd,signup);$("accountPassword").value="";$("accountNotice").textContent=signup?"יוצר חשבון...":"מתחבר..."}
$("accountForm").onsubmit=e=>{e.preventDefault();authSubmit(false)};
$("signupButton").onclick=()=>authSubmit(true);$("resendEmail").onclick=()=>{const email=$("accountEmail");if(email.reportValidity())native?.resendConfirmation?.(email.value)};
$("syncNow").onclick=()=>native?.syncTasks();
$("importLocal").onclick=showImport;$("skipImport").onclick=()=>$("importDialog").close();
$("confirmImport").onclick=()=>{importPending=true;$("importDialog").close();native?.importGuest()};
$("logoutButton").onclick=()=>$("logoutDialog").showModal();$("cancelLogout").onclick=()=>$("logoutDialog").close();
$("confirmLogout").onclick=()=>{$("logoutDialog").close();native?.accountLogout()};
$("updateBanner").onclick=()=>{showSetup();$("updateInfo").scrollIntoView({block:"center"});};$("checkUpdates").onclick=()=>native?.checkUpdates();$("downloadUpdate").onclick=()=>native?.downloadUpdate();
document.querySelectorAll("[data-ai-pref]").forEach(b=>b.onclick=()=>{aiPreference=b.dataset.aiPref;persist("minddrop.aiPreference",aiPreference);renderAi()});
$("quietToggle").onclick=()=>{const hidden=$("quietMenu").classList.toggle("hidden");$("quietToggle").setAttribute("aria-expanded",String(!hidden))};$("quietSettings").onchange=e=>setAlarmMode(e.target.value);document.querySelectorAll("[data-alarm-mode]").forEach(b=>b.onclick=()=>setAlarmMode(b.dataset.alarmMode));document.addEventListener("pointerdown",e=>{if(!$("quietBar").contains(e.target))closeQuietMenu()});document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeQuietMenu();clearCopySelection()}});
$("aiToggle").onclick=()=>{
 aiEnabled=!aiEnabled;persist("minddrop.aiEnabled",aiEnabled);
 if(!aiEnabled&&aiRequest?.model&&!aiRequest.finishing){aiRequest.minDelay=0;fallbackAi("עברתי למצב מיידי, בלי מודל AI.")}
 renderAi();tell(aiEnabled?"AI פעיל":"מצב מיידי - ללא AI");
};
$("aiAction").onclick=aiButton;$("aiSettingsAction").onclick=aiButton;
$("aiLater").onclick=()=>$("aiSetup").close();
$("aiDownloadStart").onclick=()=>{try{aiState=JSON.parse(native.aiDownload());$("aiSetup").close();renderAi();if(aiState.status==="error")tell(aiState.message)}catch{tell("לא ניתן להתחיל את ההורדה.")}};
$("enableOverlay").onclick=()=>native?.requestOverlayPermission?.();$("deviceAlarmSettings").onclick=()=>native?.openDeviceSettings?.();$("settings").onclick=showSetup;$("closeSetup").onclick=()=>$("setup").close();$("allow").onclick=()=>native?.requestSetup();
$("tryAlarm").onclick=()=>{try{const t=save({title:"בדיקת צלצול MindDrop",details:"בדיקה של הצלצול ומסך התזכורת במכשיר.",category:"other",priority:"urgent",dueAt:Date.now()+30000,remind:true,status:"open"});refresh();$("setup").close();tell(t.alarmState==="scheduled"?"נקבע צלצול בעוד 30 שניות. נעל את המסך.":statusNames[t.alarmState]||"הצלצול לא תוזמן")}catch(e){tell(e.message)}};
$("mode").value=mode;$("mode").onchange=()=>{mode=$("mode").value;persist("minddrop.mode",mode);renderOverview()};
options($("filterCategory"),cats,"כל הקטגוריות");options($("filterPriority"),priorities,"כל העדיפויות");options($("editCategory"),cats);options($("editPriority"),priorities);
$("filterCategory").onchange=renderTimeline;$("filterPriority").onchange=renderTimeline;$("toggleCompleted").onclick=()=>{completed=!completed;$("toggleCompleted").textContent=completed?"בוצעו":"פתוחות";$("toggleCompleted").setAttribute("aria-pressed",String(completed));renderTimeline()};
$("editorForm").onsubmit=e=>{e.preventDefault();saveEditor()};$("closeEditor").onclick=()=>$("editor").close();$("retry").onclick=()=>saveEditor(true);$("markDone").onclick=()=>current==="cleanup"&&tasks.find(t=>t.id===editId)?.status!=="done"?requestCleanupDone(editId):doneTask(editId);
function taskDecisionKey(t){return JSON.stringify([t.id,t.title,t.details,t.category,t.status,t.dueAt,t.updatedAt,t.remind])}
function requestCleanupDone(id){
 const t=tasks.find(x=>x.id===id);if(!t||t.status==="done"||$("doneConfirm").open)return;
 doneTarget={id,scope,session:cleanupSession,revision:taskDecisionKey(t)};
 $("doneTaskName").textContent=t.title;$("doneError").textContent="";$("doneConfirm").showModal();$("cancelDone").focus();
}
$("doneConfirm").addEventListener("close",()=>{doneTarget=null});
$("cancelDone").onclick=()=>$("doneConfirm").close();
$("confirmDone").onclick=()=>{
 const d=doneTarget;if(!d||d.scope!==scope||d.session!==cleanupSession||!readTasks())return;
 const t=tasks.find(x=>x.id===d.id);if(!t||taskDecisionKey(t)!==d.revision){$("doneError").textContent="המשימה השתנתה. בטל ופתח את האישור מחדש.";return}
 if(doneTask(d.id,true))$("doneConfirm").close();else $("doneError").textContent="לא ניתן לסמן כבוצעה כרגע. המשימה לא הוסרה.";
};
let pickedEmoji=emojis[0];
function renderEmojiChoices(){const wrap=$("emojiChoices");wrap.replaceChildren();for(const emoji of emojis){const b=button(emoji,"emoji-choice",()=>{pickedEmoji=emoji;renderEmojiChoices()});b.setAttribute("aria-label","בחר "+emoji);b.setAttribute("aria-pressed",String(pickedEmoji===emoji));wrap.append(b)}}
function renderCategoryList(){
 const list=$("categoryList");list.replaceChildren();
 for(const [id,c]of Object.entries(cats)){
  const count=tasks.filter(t=>t.category===id).length,r=node("div","category-list-row"),label=node("div","category-list-label");
  label.append(node("strong","",c.name),node("small","subtle",count+" משימות"+(id==="other"?" · קטגוריה קבועה":"")));
  r.append(node("span","category-large-emoji",c.emoji),label);
  if(id!=="other"){const del=button("מחיקה","category-delete",()=>requestCategoryDelete(id));del.setAttribute("aria-label","מחק קטגוריה "+c.name);r.append(del)}list.append(r);
 }
}
function openCategories(){readTasks();$("categoryError").textContent="";$("categoryName").value="";pickedEmoji=emojis[0];renderEmojiChoices();renderCategoryList();if(!$("categoriesDialog").open)$("categoriesDialog").showModal()}
$("closeCategories").onclick=()=>$("categoriesDialog").close();
$("createCategoryForm").onsubmit=e=>{
 e.preventDefault();const name=$("categoryName").value.trim();$("categoryError").textContent="";
 try{
  if(!name||name.length>32||/[:\p{Cc}\p{Cf}]/u.test(name))throw Error("הזן שם באורך 1-32 תווים, ללא תווים מיוחדים");
  if(Object.values(cats).some(c=>c.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("כבר קיימת קטגוריה בשם הזה");
  if(native?.createCategory)bridgeResult(native.createCategory(name,pickedEmoji,scope));else if(!native){const registry=safe("minddrop.categories",{});registry["custom:"+crypto.randomUUID()+":"+name+":"+pickedEmoji]={name,emoji:pickedEmoji};persist("minddrop.categories",registry)}else throw Error("נדרשת גרסה מעודכנת");
  $("categoryName").value="";refresh();renderCategoryList();tell("נוצרה קטגוריה "+pickedEmoji+" "+name);
 }catch(e){$("categoryError").textContent=e.message}
};
function requestCategoryDelete(id){
 if(id==="other"||!cats[id]||$("categoryDeleteConfirm").open)return;
 const count=tasks.filter(t=>t.category===id).length;categoryDelete={id,count,scope};
 $("categoryDeleteName").textContent=catText(id);$("categoryDeleteDescription").textContent=count?"כל "+count+" המשימות, כולל משימות שבוצעו, יעברו לקטגוריית אחר. אף משימה לא תימחק והצלצולים לא ישתנו.":"הקטגוריה ריקה. היא תוסר מרשימת הקטגוריות.";
 $("categoryDeleteError").textContent="";$("categoryDeleteConfirm").showModal();$("cancelCategoryDelete").focus();
}
$("cancelCategoryDelete").onclick=()=>$("categoryDeleteConfirm").close();
$("categoryDeleteConfirm").addEventListener("close",()=>{categoryDelete=null});
$("confirmCategoryDelete").onclick=()=>{
 const d=categoryDelete;if(!d||d.scope!==scope||!readTasks())return;
 try{
  if(!cats[d.id]||d.id==="other"||tasks.filter(t=>t.category===d.id).length!==d.count)throw Error("הנתונים השתנו. ביטול ופתיחה מחדש של האישור.");
  if(native?.deleteCategory)bridgeResult(native.deleteCategory(d.id,scope,d.count));else if(!native){const registry=safe("minddrop.categories",{});registry[d.id]=null;persist("minddrop.preview",tasks.map(t=>t.category===d.id?{...t,category:"other",updatedAt:Date.now()}:t));persist("minddrop.categories",registry)}else throw Error("נדרשת גרסה מעודכנת");
  $("categoryDeleteConfirm").close();refresh();renderCategoryList();tell(d.count?"הקטגוריה הוסרה. "+d.count+" משימות הועברו לקטגוריית אחר.":"הקטגוריה הוסרה.");
 }catch(e){$("categoryDeleteError").textContent=e.message}
};
function openMoveCategory(id){
 const t=tasks.find(t=>t.id===id);if(!t)return;
 moveTarget={id,scope,category:t.category};$("moveTaskName").textContent=t.title;$("moveFrom").textContent="קטגוריה נוכחית: "+catText(t.category);$("moveCategoryError").textContent="";
 options($("moveCategorySelect"),cats);$("moveCategorySelect").value=t.category;$("confirmMoveCategory").disabled=true;$("moveCategoryDialog").showModal();
}
$("moveCategorySelect").onchange=()=>{$("confirmMoveCategory").disabled=$("moveCategorySelect").value===moveTarget?.category};
$("closeMoveCategory").onclick=()=>$("moveCategoryDialog").close();
$("moveCategoryDialog").addEventListener("close",()=>{moveTarget=null});
$("confirmMoveCategory").onclick=()=>{
 const d=moveTarget,destination=$("moveCategorySelect").value;if(!d||d.scope!==scope||!readTasks())return;
 try{
  const task=tasks.find(t=>t.id===d.id);if(!task||task.category!==d.category||!cats[destination])throw Error("הנתונים השתנו. פתח שוב את חלון ההעברה.");
  if(native?.moveTaskCategory)bridgeResult(native.moveTaskCategory(d.id,destination,scope));else if(!native)persist("minddrop.preview",tasks.map(t=>t.id===d.id?{...t,category:destination,updatedAt:Date.now()}:t));else throw Error("נדרשת גרסה מעודכנת");
  $("moveCategoryDialog").close();refresh();tell("המשימה הועברה ל"+catText(destination));
 }catch(e){$("moveCategoryError").textContent=e.message}
};
let deleteFromCleanup=false;
function requestDelete(id,fromCleanup=false){const t=tasks.find(x=>x.id===id);if(!t)return;deleteTarget=t.id;deleteFromCleanup=fromCleanup;$("repeatDeleteChoice").classList.toggle("hidden",!t.repeat||t.status==="done");$("repeatDeleteMode").value="occurrence";$("deleteTaskName").textContent=t.title;$("deleteError").textContent="";$("deleteConfirm").showModal();$("cancelDelete").focus()}
$("delete").onclick=()=>requestDelete(editId,current==="cleanup");
$("cancelDelete").onclick=()=>$("deleteConfirm").close();
$("deleteConfirm").addEventListener("cancel",e=>{if(deleteRequest)e.preventDefault()});
$("deleteConfirm").addEventListener("close",()=>{deleteTarget=null;$("confirmDelete").disabled=false;$("cancelDelete").disabled=false});
$("confirmDelete").onclick=async()=>{const target=deleteTarget,t=tasks.find(x=>x.id===target);if(!target||!t)return;const who=scope,session=deleteFromCleanup?cleanupSession:null,chat=messages.filter(m=>m.taskId===target);$("confirmDelete").disabled=true;$("cancelDelete").disabled=true;try{
 await remove(target,t.repeat&&t.status!=="done"?$("repeatDeleteMode").value:"series");if(scope!==who)return;messages=messages.filter(m=>m.taskId!==target);persist("minddrop.chat",messages);
 if(session&&session===cleanupSession)MindCleanup.decide(session,target,"deleted");if(!t.repeat)rememberUiUndo(t,"deleted",chat,session);$("deleteConfirm").close();if($("editor").open)$("editor").close();refresh();tell("המשימה נמחקה והצלצול בוטל");actionFeedback("deleted",t.title)
 }catch(e){if(scope!==who)return;$("deleteError").textContent=e.message;$("confirmDelete").disabled=false;$("cancelDelete").disabled=false}};
refresh();renderCloud();pollAi();setInterval(pollAi,1500);setInterval(renderAlarmPresentation,1500);

setInterval(()=>{if(current==="overview")renderOverview();if(current==="timeline")renderTimeline()},60000);
})();
