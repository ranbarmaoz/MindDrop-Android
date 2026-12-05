// Converts local model output to draft input. This module must never authorize a save.
(function(root){
"use strict";
const P=typeof module!=="undefined"?require("./parser.js"):root.MindParser;
const C=typeof module!=="undefined"?require("./conversation.js"):root.MindConversation;
const Q=typeof module!=="undefined"?require("./task-query.js"):root.MindTaskQuery;
const Fast=typeof module!=="undefined"?require("./quick-save.js"):root.MindQuickSave;
const control=/^(?:כן|אישור|אשר|אשרי|מאשר|מאשרת|אישור ושמירה|אשר הכל|אשר הכול|כן,? שמור(?: הכל| הכול)?|שמור את כולן|בטל|בטלי|ביטול|עזוב|עזבי|בטל הכל|בטל הכול|סיימתי|זה הכל|זה הכול|אלו כל המשימות|אלה כל המשימות|זהו|השתמש(?:י)? בכותרות כפירוט|הכותרות מספיקות|אין פירוט נוסף(?: לכולן| לכל המשימות)?|לא משנה(?:,? 12:00)?|בלי תזכורת|אשר(?:י)? מספר משימות|אשר(?:י)? את המספר|(?:ערוך|ערכי|תקן|תקני|שנה|שני) משימה\s+\d{1,2})$/;
function normalized(t){return P.normalize(t).replace(/[.!?]+$/,"").trim()}
function useModel(text,pending){
 const t=normalized(text),s=C.migrate(pending);
 // Deterministic safety for typed approvals, explicit batches, and numeric calculations.
 if(/^תאלתר(?:י)?(?:\s+לכולן)?[.!?]?$/.test(t)||control.test(t)||/^\d{1,2}[.)]\s+/m.test(text)||/(?:יש לי(?: בשבילך)?|צור(?:י)? לי|תיצור(?:י)? לי|הגדר(?:י)? לי|תקבע(?:י)? לי|תוסיף(?:י)? לי)\s+(?:\d{1,3}|[א-ת]+(?:\s+עשר(?:ה)?)?)\s+(?:תזכורות|משימות)/.test(t))return false;
 if(s?.collecting||["count","edit","review","classify","captureChoice"].includes(s?.phase))return false;
 // A short explicit temporal answer to a question should not be reinterpreted.
 if(s?.phase==="clarify"&&(P.findDate(t,new Date())||P.findTime(t,true))&&t.length<60)return false;
 return true;
}
// Fast path never waits for the local language model on routine turns.
function routeModel(text,pending,basic,preference="fast"){
 if(/(?:^|[\s,;:])SOS(?:[\s,;:.!?]|$)/i.test(text)||C.isBatch(pending)||C.isBatch(basic?.pending)||!useModel(text,pending))return false;
 if(P.greeting(normalized(text)))return false;
 if(preference==="deep")return true;
 if(pending)return false;
 if(basic.pending){
  if(/^האם ״/.test(basic.text||""))return true;
  // A recognized single request is safe to clarify deterministically. A sentence
  // that may contain multiple independent actions is better interpreted by the model.
  return /(?:ואחר כך|ולאחר מכן|שעתיים אחר כך|וגם|בנוסף|ול[א-ת]{3,})/.test(text);
 }
 return true;
}
function envelope(text,pending,messages,now){
 const s=C.migrate(pending);
 const history=(messages||[]).filter(m=>typeof m.text==="string").slice(-9,-1).map(m=>({role:m.role,text:m.text.slice(0,800)}));
 const draft=s?{phase:s.phase,expected:s.expected,items:s.items.slice(0,10).map(e=>{const a=e.task||e.pending||{};return {title:a.title||"",details:(a.details||"").slice(0,240),dueAt:a.dueAt||a.exactAt||null,needsDate:a.needsDate||false,needsTime:a.needsTime||false,needsDetails:a.needsDetails||false,question:e.question||""}})}:null;
 return JSON.stringify({deviceLocalTime:now.toLocaleString("en-GB",{timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,hour12:false}),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,history,draft,categories:C.categories,latestUserMessage:text});
}
function parseModel(raw){
 if(typeof raw!=="string"||raw.length>24000)throw Error("Invalid model response");
 // Accept one fenced JSON object only, not prose plus an executable payload.
 let text=raw.trim(),fence=text.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);if(fence)text=fence[1].trim();
 const p=JSON.parse(text);
 if(!p||typeof p!=="object"||Array.isArray(p))throw Error("Invalid model response");
 if(p.type==="query")return {type:"query",query:Q.validate(p.query)};
 if(p.type==="reply"){
  if(typeof p.message!=="string"||!p.message.trim()||p.message.length>1200)throw Error("Invalid reply");
  return {type:"reply",message:p.message.trim()};
 }
 if(p.type==="clarification"){
  if(typeof p.text!=="string"||!p.text.trim()||p.text.length>2500||control.test(normalized(p.text)))throw Error("Invalid clarification");
  return {type:"clarification",text:p.text.trim()};
 }
 if(p.type==="reminders"){
  if(!Array.isArray(p.items)||p.items.length<1||p.items.length>50)throw Error("Invalid reminders");
  const items=p.items.map(x=>{
   if(!x||typeof x.title!=="string"||!x.title.trim()||x.title.length>1000||typeof x.details!=="string"||x.details.length>2000||typeof x.when!=="string"||x.when.length>160||typeof x.remind!=="boolean")throw Error("Invalid reminder");
   if(/[\r\n]/.test(x.title)||/[\r\n]/.test(x.when)||control.test(normalized(x.title)))throw Error("Invalid reminder title");
   const date=x.date,time=x.time;
   if(date!=null&&(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)))throw Error("Invalid normalized date");
   if(time!=null&&(typeof time!=="string"||!/^\d{2}:\d{2}$/.test(time)))throw Error("Invalid normalized time");
   return {title:x.title.trim(),details:x.details.trim(),when:x.when.trim(),remind:x.remind,...(date?{date}:{}),...(time?{time}:{})};
  });
  return {type:"reminders",items};
 }
 throw Error("Unknown model action");
}
function apply(raw,original,pending,now,preferCapture=false){
 const output=parseModel(raw),s=C.migrate(pending);
 if(output.type==="query")return {kind:"query",pending:s,query:output.query};
 if(output.type==="reply"){if(Q.looksLikeTaskQuestion(original)){const detected=Q.recognize(original);if(detected)return {kind:"query",pending:s,query:detected};return {kind:"reply",pending:s,text:"כדי לענות מתוך המשימות שלך, צריך לדייק: תרצה משימות פתוחות, שבוצעו, או את שני המספרים?"}}return {kind:"reply",pending:s,text:output.message};}
 if(output.type==="clarification"){
  if(s?.phase!=="clarify")throw Error("No task to clarify");
  const r=C.advance(original,now,s);
  if(r.kind==="commit")throw Error("Model cannot confirm");
  return r;
 }
 if(s) return {kind:"reply",pending:s,text:"זיהיתי בקשה נוספת. קודם נסיים או נבטל את הטיוטה הפתוחה, כדי לא לערבב בין המשימות."};
 if(preferCapture&&!/(?:בלי|ללא)\s+(?:תזכורות?|צלצולים?|מועד|שעון מעורר)|רק משימה/.test(original)){
  const proposed=output.items.map(x=>Fast.modelItem(x,original,now));
  // All schedules must have supporting user text or be an explicitly displayed default.
  if(proposed.every(Boolean))return C.capture(proposed,now);
 }
 let items=output.items.map(x=>{
  // Build structured pending fields directly. Only date/time phrases pass through the deterministic parser.
  // A model may not decide to disable an alarm unless the original message explicitly asked for this.
  const noAlarm=x.remind===false&&/(?:בלי|ללא)\s+(?:תזכורת|צלצול|מועד|שעון מעורר)|רק משימה/.test(original);
  const when=x.when&&normalized(original).includes(normalized(x.when))?x.when:"";
  const r=P.parse("תזכיר לי "+(when?when+" ":"")+"משימה"+(noAlarm?" בלי תזכורת":""),now);
  if(r.kind!=="ask")throw Error("Model task cannot be parsed");
  const base={...r.pending,...P.classify(x.title+" "+x.details,!!when),title:x.title,needsTitle:false,details:x.details,needsDetails:!x.details};
  // Recalculate readiness using fields from the verified schedule, not date-like words inside details.
  const result=P.parse("כן",now,base);
  if(result.kind==="task")return {raw:x.title,task:result.task,tentative:result.tentative};
  if(result.kind==="ask")return {raw:x.title,pending:result.pending,question:result.question};
  throw Error("Model task cannot be parsed");
 });
 const state={type:"session",expected:items.length,collecting:false,shared:"",items,editing:null,phase:"collect",countMismatch:false,improvise:C.improvise(original)};
 if(items.length===1||C.allMeta(original))for(const e of items)C.annotate(e,original,items.length>1);

 return C.review(state,now,"זיהיתי "+items.length+" "+(items.length===1?"משימה. ":"משימות נפרדות. "));
}
const api={useModel,routeModel,envelope,parseModel,apply};if(typeof module!=="undefined")module.exports=api;else root.MindAi=api;
})(typeof window!=="undefined"?window:globalThis);
