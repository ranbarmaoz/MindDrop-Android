package com.minddrop.reminder;
import android.content.*;
import org.json.JSONObject;
public class AlarmReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){synchronized(TaskStore.class){
  String id=i.getStringExtra("id"),who=i.getStringExtra("scope");
  if(id==null||!TaskStore.scope(c).equals(who))return;
  JSONObject t=TaskStore.get(c,id);if(t==null)return;long due=t.optLong("dueAt");boolean retry=i.getBooleanExtra("retry",false);
  if(retry&&"ringing".equals(t.optString("alarmState"))&&due==i.getLongExtra("at",-1)&&AlarmService.active())return;
  boolean first=!"ringing".equals(t.optString("alarmState"));
  if(!AlarmPolicy.eligible(t.optBoolean("remind"),t.optString("status"),due)||!AlarmPolicy.acceptableDelivery(t.optString("alarmState"),due,i.getLongExtra("at",-1),retry,AlarmService.active(),System.currentTimeMillis()))return;
  if(AlarmMute.isPaused(c)){AlarmMute.skipElapsed(c,System.currentTimeMillis());AlarmService.changed(c);return;}
  AlarmDiagnostics.log(c,retry?"recovered":"received",due,"");
  if(first){TaskStore.change(t,"audioDue",due);TaskStore.change(t,"audioState",AlarmPolicy.initialAudio(AlarmMute.suppressSound(c,due)));}
  TaskStore.change(t,"alarmState","ringing");TaskStore.put(c,t);AlarmService.changed(c);
  // Keep a backup pending if the process dies before foreground playback starts.
  AlarmScheduler.retry(c,t,System.currentTimeMillis()+AlarmPolicy.RETRY);
  try{c.startForegroundService(new Intent(c,AlarmService.class).putExtra("id",id).setAction("ring"));}
  catch(Exception e){AlarmDiagnostics.log(c,"service_failed",due,e.getClass().getSimpleName());AlarmService.fallback(c,t);}
 }}
}
