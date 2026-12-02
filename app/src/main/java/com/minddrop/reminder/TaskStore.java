package com.minddrop.reminder;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.*;
import java.util.*;
final class TaskStore {
 static final String PREF="minddrop_tasks_v1";
 private static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
 static synchronized JSONArray all(Context c){try{return new JSONArray(prefs(c).getString("tasks","[]"));}catch(JSONException e){return new JSONArray();}}
 static synchronized JSONObject get(Context c,String id){JSONArray a=all(c);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&id.equals(t.optString("id")))return t;}return null;}
 static synchronized void put(Context c,JSONObject task){JSONArray a=all(c),out=new JSONArray();boolean found=false;for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null)continue;if(task.optString("id").equals(t.optString("id"))){out.put(task);found=true;}else out.put(t);}if(!found)out.put(task);if(!prefs(c).edit().putString("tasks",out.toString()).commit())throw new IllegalStateException("שמירת המשימה נכשלה");}
 static synchronized void remove(Context c,String id){JSONArray a=all(c),out=new JSONArray();for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&!id.equals(t.optString("id")))out.put(t);}if(!prefs(c).edit().putString("tasks",out.toString()).commit())throw new IllegalStateException("מחיקת המשימה נכשלה");}
 static JSONObject change(JSONObject t,String key,Object v){try{t.put(key,v==null?JSONObject.NULL:v);return t;}catch(JSONException e){throw new IllegalArgumentException(e);}}
 static synchronized List<JSONObject> ringing(Context c){ArrayList<JSONObject> out=new ArrayList<>();JSONArray a=all(c);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t!=null&&"ringing".equals(t.optString("alarmState"))&&"open".equals(t.optString("status")))out.add(t);}out.sort(Comparator.comparingLong(t->t.optLong("dueAt")));return out;}
}
