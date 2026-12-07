package com.minddrop.reminder;
import android.content.*;
/** Device-wide emergency quiet mode: persists across app restarts and account changes. */
final class AlarmMute {
 private static final String PREF="minddrop_global_quiet";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
 static boolean isMuted(Context c){return prefs(c).getBoolean("enabled",false);}
 static boolean blocks(Context c,long due){return AlarmPolicy.quietBlocks(isMuted(c),due,prefs(c).getLong("resumeCutoff",0));}
 // Called on the main looper by the UI and explicit alarm actions.
 static boolean set(Context c,boolean muted){synchronized(TaskStore.class){
  boolean previous=isMuted(c);
  if(previous!=muted){
   SharedPreferences.Editor e=prefs(c).edit().putBoolean("enabled",muted);
   if(muted)QuietReminder.begin(e,System.currentTimeMillis());
   else {e.putLong("resumeCutoff",System.currentTimeMillis());QuietReminder.clear(e);}
   if(!e.commit())return false;
  }
  if(muted){
   AlarmTone.stopPreview();
   AlarmService.haltForMute(c);
   TaskFeedback.stopAll();
   OverlayStore.clear(c);
  }
  try{AlarmScheduler.reconcilePermissions(c);}finally{QuietReminder.reconcile(c);AlarmService.changed(c);}
  return true;
 }}
}
