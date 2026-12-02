package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
final class AlarmScheduler {
 static boolean exactAllowed(Context c){AlarmManager a=c.getSystemService(AlarmManager.class);return a!=null&&(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms());}
 static boolean notificationsAllowed(Context c){NotificationManager n=c.getSystemService(NotificationManager.class);return n!=null&&n.areNotificationsEnabled()&&(n.getNotificationChannel(AlarmService.CHANNEL)==null||n.getNotificationChannel(AlarmService.CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static PendingIntent trigger(Context c,String id,long at,int flags){Intent i=new Intent(c,AlarmReceiver.class).setData(Uri.parse("minddrop://alarm/"+id)).putExtra("id",id).putExtra("at",at);return PendingIntent.getBroadcast(c,0,i,flags|PendingIntent.FLAG_IMMUTABLE);}
 static void cancel(Context c,String id){PendingIntent p=trigger(c,id,0,PendingIntent.FLAG_NO_CREATE);if(p!=null){c.getSystemService(AlarmManager.class).cancel(p);p.cancel();}}
 static JSONObject schedule(Context c,JSONObject t){
  String id=t.optString("id");long at=t.optLong("dueAt",0);cancel(c,id);
  if(!"open".equals(t.optString("status"))||!t.optBoolean("remind")||at<=0){TaskStore.change(t,"alarmState","none");TaskStore.put(c,t);return t;}
  if(at<=System.currentTimeMillis()){TaskStore.change(t,"alarmState","missed");TaskStore.put(c,t);return t;}
  if(!exactAllowed(c)||!notificationsAllowed(c)){TaskStore.change(t,"alarmState","permission");TaskStore.put(c,t);return t;}
  try {
   Intent show=new Intent(c,MainActivity.class).setData(Uri.parse("minddrop://task/"+id));
   PendingIntent showIntent=PendingIntent.getActivity(c,0,show,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   PendingIntent wake=trigger(c,id,at,PendingIntent.FLAG_UPDATE_CURRENT);
   // Persist intended time before registering; receivers check exact identity and timestamp.
   TaskStore.change(t,"alarmState","scheduled");TaskStore.put(c,t);
   c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at,showIntent),wake);
  }catch(Exception e){TaskStore.change(t,"alarmState","failed");TaskStore.put(c,t);}
  return t;
 }
 static void reconcilePermissions(Context c){boolean allowed=exactAllowed(c)&&notificationsAllowed(c);JSONArray a=TaskStore.all(c);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null||!t.optBoolean("remind")||!"open".equals(t.optString("status")))continue;String state=t.optString("alarmState");if(!allowed&&"scheduled".equals(state)){cancel(c,t.optString("id"));TaskStore.change(t,"alarmState","permission");TaskStore.put(c,t);}else if(allowed&&"permission".equals(state))schedule(c,t);}}
 static void restore(Context c){JSONArray a=TaskStore.all(c);for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(t==null||!t.optBoolean("remind")||!"open".equals(t.optString("status")))continue;String state=t.optString("alarmState");if("scheduled".equals(state)||"permission".equals(state)||"failed".equals(state)){schedule(c,t);}else if("ringing".equals(state)){TaskStore.change(t,"alarmState","missed");TaskStore.put(c,t);}}}
}
