package com.minddrop.reminder;
import android.content.*;
/** Device-wide emergency quiet mode: persists across app restarts and account changes. */
final class AlarmMute {
 private static final String PREF="minddrop_global_quiet";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
 static boolean isMuted(Context c){return prefs(c).getBoolean("enabled",false);}
 static boolean isPaused(Context c){return isMuted(c)&&prefs(c).getBoolean("paused",false);}
 static String mode(Context c){return isPaused(c)?"paused":isMuted(c)?"silent":"normal";}
 static void skipElapsed(Context c,long now){org.json.JSONArray a=TaskStore.all(c);for(int i=0;i<a.length();i++){org.json.JSONObject t=a.optJSONObject(i);if(t==null||!AlarmPolicy.eligible(t.optBoolean("remind"),t.optString("status"),t.optLong("dueAt"))||t.optLong("dueAt")>now||!AlarmPolicy.unacknowledged(t.optString("alarmState")))continue;AlarmScheduler.cancel(c,t.optString("id"));TaskStore.change(t,"alarmState","missed");TaskStore.change(t,"audioDue",t.optLong("dueAt"));TaskStore.change(t,"audioState",AlarmAudioPolicy.SILENT);TaskStore.put(c,t);}}
 static boolean setMode(Context c,String mode){synchronized(TaskStore.class){
  if(!java.util.Arrays.asList("normal","silent","paused").contains(mode))return false;
  String prior=mode(c);if(prior.equals(mode))return true;
  boolean muted=!"normal".equals(mode),pause="paused".equals(mode);long now=System.currentTimeMillis();
  if("paused".equals(prior)||pause)skipElapsed(c,now);
  SharedPreferences.Editor e=prefs(c).edit().putBoolean("paused",pause).putBoolean("enabled",muted);
  if(muted)QuietReminder.begin(e,now);else{e.putLong("resumeCutoff",now);QuietReminder.clear(e);}
  if(!e.commit())return false;
  if(muted){AlarmTone.stopPreview();AlarmService.silenceForMute(c);TaskFeedback.stopAll();}
  try{AlarmScheduler.reconcilePermissions(c);}finally{QuietReminder.reconcile(c);AlarmService.refreshPresentation(c);}
  return true;
 }}
 static boolean suppressSound(Context c,long due){return AlarmPolicy.quietAudio(isMuted(c),due,prefs(c).getLong("resumeCutoff",0));}
 // Called on the main looper by the UI and explicit alarm actions.
 static boolean set(Context c,boolean muted){if(isPaused(c))return setMode(c,muted?"silent":"normal");synchronized(TaskStore.class){
  boolean previous=isMuted(c);
  if(previous!=muted){
   SharedPreferences.Editor e=prefs(c).edit().putBoolean("enabled",muted);
   if(muted)QuietReminder.begin(e,System.currentTimeMillis());
   else {e.putLong("resumeCutoff",System.currentTimeMillis());QuietReminder.clear(e);}
   if(!e.commit())return false;
  }
  if(muted){
   AlarmTone.stopPreview();
   AlarmService.silenceForMute(c);
   TaskFeedback.stopAll();
  }
  try{AlarmScheduler.reconcilePermissions(c);}finally{QuietReminder.reconcile(c);AlarmService.refreshPresentation(c);}
  return true;
 }}
}
