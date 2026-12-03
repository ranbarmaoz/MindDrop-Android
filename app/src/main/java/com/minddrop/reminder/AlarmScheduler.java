package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
final class AlarmScheduler {
 static boolean exactAllowed(Context c){AlarmManager a=c.getSystemService(AlarmManager.class);return a!=null&&(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms());}
 static boolean notificationsAllowed(Context c){NotificationManager n=c.getSystemService(NotificationManager.class);return n!=null&&n.areNotificationsEnabled()&&(n.getNotificationChannel(AlarmService.CHANNEL)==null||n.getNotificationChannel(AlarmService.CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static PendingIntent trigger(Context c,String id,long at,boolean retry,int flags){
  Intent i=new Intent(c,AlarmReceiver.class).setData(Uri.parse("minddrop://"+(retry?"retry":"alarm")+"/"+TaskStore.scope(c)+"/"+id)).putExtra("id",id).putExtra("at",at).putExtra("retry",retry).putExtra("scope",TaskStore.scope(c));
  return PendingIntent.getBroadcast(c,0,i,flags|PendingIntent.FLAG_IMMUTABLE);
 }
 static void cancel(Context c,String id){
  AlarmManager a=c.getSystemService(AlarmManager.class);
  for(boolean retry:new boolean[]{false,true}){PendingIntent p=trigger(c,id,0,retry,PendingIntent.FLAG_NO_CREATE);if(p!=null){if(a!=null)a.cancel(p);p.cancel();}}
  // Cancel alarms registered by older builds (unscoped URI).
  Intent old=new Intent(c,AlarmReceiver.class).setData(Uri.parse("minddrop://alarm/"+id));
  PendingIntent prior=PendingIntent.getBroadcast(c,0,old,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
  if(prior!=null){if(a!=null)a.cancel(prior);prior.cancel();}
 }
 static boolean retry(Context c,JSONObject t,long when){
  if(AlarmMute.blocks(c,t.optLong("dueAt"))||!exactAllowed(c))return false;
  try{c.getSystemService(AlarmManager.class).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,trigger(c,t.optString("id"),t.optLong("dueAt"),true,PendingIntent.FLAG_UPDATE_CURRENT));return true;}
  catch(Exception e){AlarmDiagnostics.log(c,"retry_failed",t.optLong("dueAt"),e.getClass().getSimpleName());return false;}
 }
 static JSONObject schedule(Context c,JSONObject t){synchronized(TaskStore.class){
  String id=t.optString("id");long at=t.optLong("dueAt",0);cancel(c,id);t.remove("audioDue");t.remove("audioState");t.remove("actionError");
  if(!AlarmPolicy.eligible(t.optBoolean("remind"),t.optString("status"),at)){TaskStore.change(t,"alarmState","none");TaskStore.put(c,t);return t;}
  if(AlarmMute.blocks(c,at)){markMuted(c,t);return t;}
  if(at<=System.currentTimeMillis()){TaskStore.change(t,"alarmState","missed");TaskStore.put(c,t);return t;}
  if(!exactAllowed(c)){TaskStore.change(t,"alarmState","permission");TaskStore.put(c,t);AlarmDiagnostics.log(c,"permission",at,"exact");return t;}
  try {
   Intent show=new Intent(c,MainActivity.class).setData(Uri.parse("minddrop://task/"+id));
   PendingIntent showIntent=PendingIntent.getActivity(c,0,show,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   PendingIntent wake=trigger(c,id,at,false,PendingIntent.FLAG_UPDATE_CURRENT);
   // Notification denial must not silently disable an explicitly chosen sound alarm.
   TaskStore.change(t,"alarmState","scheduled");TaskStore.put(c,t);
   c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at,showIntent),wake);
   AlarmDiagnostics.log(c,"scheduled",at,notificationsAllowed(c)?"":"notifications_disabled");
   retry(c,t,at+AlarmPolicy.RETRY);
  }catch(Exception e){cancel(c,id);TaskStore.change(t,"alarmState","failed");TaskStore.put(c,t);AlarmDiagnostics.log(c,"schedule_failed",at,e.getClass().getSimpleName());}
  return t;
 }}
 static void markMuted(Context c,JSONObject t){cancel(c,t.optString("id"));TaskStore.change(t,"alarmState","muted");TaskStore.change(t,"audioDue",t.optLong("dueAt"));TaskStore.change(t,"audioState",AlarmAudioPolicy.SILENT);TaskStore.put(c,t);}
 static void reconcilePermissions(Context c){reconcile(c,false);}
 static void restore(Context c){reconcile(c,true);}
 private static void reconcile(Context c,boolean restore){synchronized(TaskStore.class){
  boolean exact=exactAllowed(c);long now=System.currentTimeMillis();JSONArray a=TaskStore.all(c);
  for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null)continue;long due=t.optLong("dueAt");String state=t.optString("alarmState");
   if(!AlarmPolicy.eligible(t.optBoolean("remind"),t.optString("status"),due)||(!AlarmPolicy.unacknowledged(state)&&!"muted".equals(state)))continue;
   if(AlarmMute.blocks(c,due)){if(!"muted".equals(state))markMuted(c,t);else cancel(c,t.optString("id"));continue;}
   if("muted".equals(state)){if(due>now)schedule(c,t);continue;}
   if(due>now){
    if(!exact){if("scheduled".equals(state)){cancel(c,t.optString("id"));TaskStore.change(t,"alarmState","permission");TaskStore.put(c,t);}continue;}
    boolean missing=trigger(c,t.optString("id"),due,false,PendingIntent.FLAG_NO_CREATE)==null;
    if(restore||missing||!"scheduled".equals(state))schedule(c,t);
   }else if(exact&&AlarmPolicy.recover(state,due,now,!restore&&AlarmService.active())){
    // Do not launch a media service from a boot broadcast; an exact backup alarm starts it legally.
    if("permission".equals(state)){TaskStore.change(t,"alarmState","failed");TaskStore.put(c,t);}
    retry(c,t,now+AlarmPolicy.GRACE);
   }else if(!"ringing".equals(state)&&now-due>AlarmPolicy.RECENT){
    cancel(c,t.optString("id"));TaskStore.change(t,"alarmState","missed");TaskStore.put(c,t);
   }
  }
 }}
}
