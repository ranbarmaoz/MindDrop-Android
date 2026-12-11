package com.minddrop.reminder;
import android.content.*;
import org.json.*;
import java.util.*;
final class TaskStore {
 static final String PREF="minddrop_tasks_v1";
 private static SharedPreferences prefs(Context c,String scope){return c.getSharedPreferences(scope.equals("guest")?PREF:"minddrop_tasks_"+scope,Context.MODE_PRIVATE);}
 static synchronized String scope(Context c){return c.getSharedPreferences("minddrop_profile",Context.MODE_PRIVATE).getString("scope","guest");}
 static synchronized JSONArray all(Context c){return all(c,scope(c));}
 static synchronized JSONArray all(Context c,String scope){try{return new JSONArray(prefs(c,scope).getString("tasks","[]"));}catch(JSONException e){throw new IllegalStateException("לא ניתן לקרוא את המשימות",e);}}
 static synchronized JSONObject get(Context c,String id){return get(c,scope(c),id);}
 static synchronized JSONObject get(Context c,String scope,String id){JSONArray a=all(c,scope);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&id.equals(t.optString("id")))return t;}return null;}
 private static JSONObject dirty(Context c,String scope){try{return new JSONObject(prefs(c,scope).getString("dirty","{}"));}catch(JSONException e){throw new IllegalStateException(e);}}
 static JSONObject payload(JSONObject t){JSONObject p=new JSONObject();for(String k:new String[]{"id","title","category","priority","sos","dueAt","remind","status","createdAt","updatedAt"})change(p,k,t.opt(k));if(t.has("details")&&!t.optString("details","").trim().isEmpty())change(p,"details",t.optString("details"));if(t.optJSONObject("repeat")!=null)change(p,"repeat",t.optJSONObject("repeat"));return p;}
 private static boolean same(JSONObject a,JSONObject b){return a!=null&&payload(a).toString().equals(payload(b).toString());}
 static synchronized void put(Context c,JSONObject task){put(c,task,true);}
 static synchronized void putSynced(Context c,JSONObject task){put(c,task,false);}
 private static void put(Context c,JSONObject task,boolean local){String scope=scope(c);String category=task.optString("category","other");if(!activeCategory(c,category)){change(task,"category","other");local=true;}JSONArray a=all(c,scope),out=new JSONArray();JSONObject old=null;for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null)continue;if(task.optString("id").equals(t.optString("id"))){out.put(task);old=t;}else out.put(t);}if(old==null)out.put(task);JSONObject dirty=dirty(c,scope);if(local&&!scope.equals("guest")&&!same(old,task))change(dirty,task.optString("id"),UUID.randomUUID().toString());String id=task.optString("category");if(id.startsWith("custom:")){JSONObject registry=categorySettings(c,scope);change(registry,id,"active");if(!prefs(c,scope).edit().putString("categories",registry.toString()).putString("tasks",out.toString()).putString("dirty",dirty.toString()).commit())throw new IllegalStateException("שמירת המשימות נכשלה");}else commit(c,scope,out,dirty);}
 static synchronized void remove(Context c,String id){remove(c,id,true);}
 static synchronized void removeSynced(Context c,String id){remove(c,id,false);}
 private static void remove(Context c,String id,boolean local){String scope=scope(c);JSONArray a=all(c,scope),out=new JSONArray();for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&!id.equals(t.optString("id")))out.put(t);}JSONObject dirty=dirty(c,scope);if(local&&!scope.equals("guest"))change(dirty,id,UUID.randomUUID().toString());commit(c,scope,out,dirty);}
 private static void commit(Context c,String scope,JSONArray a,JSONObject dirty){if(!prefs(c,scope).edit().putString("tasks",a.toString()).putString("dirty",dirty.toString()).commit())throw new IllegalStateException("שמירת המשימות נכשלה");}
 // Category registry is scoped with the tasks. All category removal and task reassignment
 // occur in a single durable commit, without calling the alarm scheduler.
 private static JSONObject categorySettings(Context c,String scope){try{return new JSONObject(prefs(c,scope).getString("categories","{}"));}catch(JSONException e){throw new IllegalStateException("לא ניתן לקרוא קטגוריות",e);}}
 static synchronized boolean activeCategory(Context c,String id){return CategoryPolicy.definition(id)!=null&&("other".equals(id)||!"deleted".equals(categorySettings(c,scope(c)).optString(id)));}
 static synchronized JSONObject categories(Context c){
  String owner=scope(c);JSONObject registry=categorySettings(c,owner),out=new JSONObject();
  for(String id:CategoryPolicy.KEYS)if(activeCategory(c,id))change(out,id,CategoryPolicy.definition(id));
  Iterator<String> it=registry.keys();while(it.hasNext()){String id=it.next();if(activeCategory(c,id))change(out,id,CategoryPolicy.definition(id));}
  JSONArray tasks=all(c,owner);for(int i=0;i<tasks.length();i++){JSONObject task=tasks.optJSONObject(i);if(task==null)continue;String id=task.optString("category");if(activeCategory(c,id))change(out,id,CategoryPolicy.definition(id));}
  return out;
 }
 private static void requireScope(Context c,String owner){if(!scope(c).equals(owner))throw new IllegalArgumentException("החשבון השתנה, נסה שוב");}
 static synchronized JSONObject createCategory(Context c,String owner,String name,String emoji){
  requireScope(c,owner);name=name.trim();String id=CategoryPolicy.create(name,emoji);JSONObject existing=categories(c);Iterator<String> keys=existing.keys();while(keys.hasNext()){JSONObject d=existing.optJSONObject(keys.next());if(d!=null&&name.equalsIgnoreCase(d.optString("name")))throw new IllegalArgumentException("כבר קיימת קטגוריה בשם הזה");}
  JSONObject registry=categorySettings(c,owner);change(registry,id,"active");
  if(!prefs(c,owner).edit().putString("categories",registry.toString()).commit())throw new IllegalStateException("לא ניתן לשמור את הקטגוריה");return categories(c);
 }
 static synchronized JSONObject moveTaskCategory(Context c,String owner,String taskId,String category){
  requireScope(c,owner);if(!categories(c).has(category))throw new IllegalArgumentException("הקטגוריה אינה קיימת");
  JSONObject task=get(c,taskId);if(task==null)throw new IllegalArgumentException("המשימה לא נמצאה");
  if(!category.equals(task.optString("category"))){change(task,"category",category);change(task,"updatedAt",System.currentTimeMillis());put(c,task);}
  return task;
 }
 // All selected tasks are validated against the reviewed category before one durable commit.
 // Only category and its sync revision change; no alarm scheduler, status or due-date edits.
 static synchronized JSONArray moveTaskCategories(Context c,String owner,JSONArray selected,String destination)throws JSONException{
  requireScope(c,owner);
  JSONArray plan=new JSONArray();
  for(int i=0;i<selected.length();i++){
   JSONObject item=selected.getJSONObject(i);
   plan.put(new JSONObject().put("id",item.getString("id")).put("from",item.getString("from")).put("to",destination));
  }
  return applyCategoryMoves(c,owner,plan,false);
 }
 static synchronized JSONArray undoTaskCategories(Context c,String owner,JSONArray inverse)throws JSONException{
  return applyCategoryMoves(c,owner,inverse,true);
 }
 private static JSONArray applyCategoryMoves(Context c,String owner,JSONArray plan,boolean undo)throws JSONException{
  requireScope(c,owner);
  if(plan.length()==0||plan.length()>5000)throw new IllegalArgumentException("יש לבחור בין משימה אחת ל-5000 משימות");
  JSONObject available=categories(c), revisions=dirty(c,owner);
  JSONArray stored=all(c,owner), inverse=new JSONArray();
  Map<String,JSONObject> byId=new HashMap<>(), changes=new LinkedHashMap<>();
  for(int i=0;i<stored.length();i++){JSONObject t=stored.optJSONObject(i);if(t!=null)byId.put(t.optString("id"),t);}
  for(int i=0;i<plan.length();i++){
   JSONObject item=plan.getJSONObject(i);String id=item.getString("id"),from=item.getString("from"),to=item.getString("to");
   JSONObject task=byId.get(id);
   if(id.isEmpty()||changes.containsKey(id)||from.equals(to)||!available.has(from)||!available.has(to)||task==null||!from.equals(task.optString("category"))||(!undo&&"done".equals(task.optString("status")))||(undo&&task.optLong("updatedAt",-1)!=item.getLong("expectedUpdatedAt")))
    throw new IllegalArgumentException("אחת המשימות או הקטגוריות השתנתה. לא בוצעה העברה חלקית.");
   changes.put(id,item);
  }
  long now=System.currentTimeMillis();
  for(Map.Entry<String,JSONObject> entry:changes.entrySet()){
   String id=entry.getKey();JSONObject t=byId.get(id), item=entry.getValue();
   long timestamp=Math.max(now,t.optLong("updatedAt",0)+1);
   change(t,"category",item.getString("to"));change(t,"updatedAt",timestamp);
   if(!"guest".equals(owner))change(revisions,id,UUID.randomUUID().toString());
   inverse.put(new JSONObject().put("id",id).put("from",item.getString("to")).put("to",item.getString("from")).put("expectedUpdatedAt",timestamp));
  }
  commit(c,owner,stored,revisions);
  return inverse;
 }
 static synchronized JSONObject deleteCategory(Context c,String owner,String category,int expectedCount){
  requireScope(c,owner);if("other".equals(category)||!categories(c).has(category))throw new IllegalArgumentException("לא ניתן למחוק את הקטגוריה");
  JSONObject registry=categorySettings(c,owner),revisions=dirty(c,owner);JSONArray tasks=all(c,owner);int count=0;
  for(int i=0;i<tasks.length();i++){JSONObject t=tasks.optJSONObject(i);if(t!=null&&category.equals(t.optString("category")))count++;}
  if(count!=expectedCount)throw new IllegalArgumentException("מספר המשימות השתנה. יש לפתוח את האישור מחדש.");
  for(int i=0;i<tasks.length();i++){JSONObject t=tasks.optJSONObject(i);if(t==null||!category.equals(t.optString("category")))continue;change(t,"category","other");change(t,"updatedAt",System.currentTimeMillis());if(!"guest".equals(owner))change(revisions,t.optString("id"),UUID.randomUUID().toString());}
  change(registry,category,"deleted");
  if(!prefs(c,owner).edit().putString("categories",registry.toString()).putString("tasks",tasks.toString()).putString("dirty",revisions.toString()).commit())throw new IllegalStateException("לא ניתן למחוק את הקטגוריה");
  JSONObject result=new JSONObject();change(result,"moved",count);return result;
 }
 static synchronized JSONArray pending(Context c,String uid){JSONObject d=dirty(c,uid);JSONArray out=new JSONArray();Iterator<String> it=d.keys();while(it.hasNext()){String id=it.next();JSONObject t=get(c,uid,id),row=new JSONObject();change(row,"user_id",uid);change(row,"task_id",id);change(row,"deleted",t==null);change(row,"payload",t==null?null:payload(t));change(row,"local_revision",d.optString(id));out.put(row);}return out;}
 static synchronized void ack(Context c,String uid,JSONArray sent){JSONObject d=dirty(c,uid);for(int i=0;i<sent.length();i++){JSONObject r=sent.optJSONObject(i);if(r!=null&&r.optString("local_revision").equals(d.optString(r.optString("task_id"))))d.remove(r.optString("task_id"));}commit(c,uid,all(c,uid),d);}
 static synchronized boolean isDirty(Context c,String id){return dirty(c,scope(c)).has(id);}
 static synchronized int guestCount(Context c){return all(c,"guest").length();}
 // All scope changes run on the main looper with alarm receivers and the alarm service.
 static synchronized void switchScope(Context c,String uid){
  if(!uid.equals("guest"))UUID.fromString(uid);
  String old=scope(c);if(old.equals(uid))return;
  JSONArray a=all(c,old);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null)continue;AlarmScheduler.cancel(c,t.optString("id"));}
  c.stopService(new Intent(c,AlarmService.class));android.app.NotificationManager nm=c.getSystemService(android.app.NotificationManager.class);if(nm!=null){nm.cancel(AlarmService.NOTIFICATION_ID);nm.cancel(AlarmService.FALLBACK_ID);}
  if(!c.getSharedPreferences("minddrop_profile",Context.MODE_PRIVATE).edit().putString("scope",uid).commit())throw new IllegalStateException("לא ניתן לעבור חשבון");
  AlarmScheduler.restore(c);
 }
 static synchronized void importGuest(Context c){
  if(scope(c).equals("guest"))throw new IllegalStateException("נדרש חשבון אישי");
  JSONArray a=all(c,"guest");for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null)continue;String id=t.optString("id");JSONObject old=get(c,id);if(old==null){put(c,t,true);String state=t.optString("alarmState");if("scheduled".equals(state)||"permission".equals(state)||"failed".equals(state)||"muted".equals(state))AlarmScheduler.schedule(c,t);}}
  commit(c,"guest",new JSONArray(),new JSONObject());
 }
 static JSONObject change(JSONObject t,String key,Object v){try{t.put(key,v==null?JSONObject.NULL:v);return t;}catch(JSONException e){throw new IllegalArgumentException(e);}}
 static synchronized List<JSONObject> ringing(Context c){ArrayList<JSONObject> out=new ArrayList<>();JSONArray a=all(c);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&"ringing".equals(t.optString("alarmState"))&&"open".equals(t.optString("status"))&&t.optBoolean("remind"))out.add(t);}out.sort(Comparator.<JSONObject>comparingInt(t->AlarmAudioPolicy.PLAYING.equals(audioState(t))?0:AlarmAudioPolicy.PENDING.equals(audioState(t))?1:2).thenComparingLong(t->t.optLong("dueAt")));return out;}
 static String audioState(JSONObject t){return AlarmAudioPolicy.state(t.optLong("dueAt"),t.optLong("audioDue",-1),t.optString("audioState"));}
 static void copyAlarmRuntime(JSONObject from,JSONObject to){for(String k:new String[]{"alarmState","audioDue","audioState","actionError"})if(from.has(k))change(to,k,from.opt(k));}
}

