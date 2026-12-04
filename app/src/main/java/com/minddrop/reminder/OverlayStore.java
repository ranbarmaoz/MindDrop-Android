package com.minddrop.reminder;
import android.content.*;
import org.json.*;
import java.util.*;
/** Acknowledged cards survive process restarts. All retained cards are local to the active account. */
final class OverlayStore {
 private static SharedPreferences prefs(Context c,String scope){return c.getSharedPreferences("minddrop_visual_"+scope,Context.MODE_PRIVATE);}
 static List<JSONObject> all(Context c){return all(c,TaskStore.scope(c));}
 static List<JSONObject> all(Context c,String scope){
  ArrayList<JSONObject> out=new ArrayList<>();
  try{JSONArray a=new JSONArray(prefs(c,scope).getString("cards","[]"));for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x!=null&&!AlarmMute.blocks(c,x.optLong("dueAt")))out.add(x);}}catch(Exception ignored){}
  return out;
 }
 static void write(Context c,String scope,List<JSONObject> cards){JSONArray a=new JSONArray();for(JSONObject t:cards)a.put(t);prefs(c,scope).edit().putString("cards",a.toString()).apply();}
 static void retain(Context c,JSONObject original,String state,long nextAt){
  String who=TaskStore.scope(c);List<JSONObject> all=all(c,who);String id=original.optString("id");
  all.removeIf(x->id.equals(x.optString("id")));
  JSONObject card=new JSONObject();for(String k:new String[]{"id","title","details","sos","dueAt"})TaskStore.change(card,k,original.opt(k));
  TaskStore.change(card,"visualState",state);TaskStore.change(card,"nextAt",nextAt);
  all.add(0,card);write(c,who,all);
 }
 static void remove(Context c,String id){String who=TaskStore.scope(c);List<JSONObject> a=all(c,who);if(a.removeIf(x->id.equals(x.optString("id"))))write(c,who,a);}
 static boolean contains(Context c,String who,String id,long due,String state){for(JSONObject x:all(c,who))if(id.equals(x.optString("id"))&&x.optLong("dueAt")==due&&state.equals(x.optString("visualState")))return true;return false;}
 static void clear(Context c){write(c,TaskStore.scope(c),new ArrayList<>());}
}
