package com.minddrop.reminder;
import android.content.*;
import android.os.Build;
import android.os.PowerManager;
import android.media.AudioManager;
import org.json.*;
/** Device-local diagnostic journal; contains timestamps and event types, never task content. */
final class AlarmDiagnostics {
 static void log(Context c,String event,long due,String error){
  try {
   android.content.SharedPreferences p=c.getSharedPreferences("minddrop_alarm_log_"+TaskStore.scope(c),Context.MODE_PRIVATE);
   JSONArray previous=new JSONArray(p.getString("events","[]")),next=new JSONArray();
   JSONObject e=new JSONObject();e.put("event",event);e.put("at",System.currentTimeMillis());if(due>0)e.put("due",due);
   if(error!=null&&!error.isEmpty())e.put("error",error);
   next.put(e);for(int i=0;i<Math.min(29,previous.length());i++)next.put(previous.get(i));
   p.edit().putString("events",next.toString()).apply();
  }catch(Exception ignored){}
 }
 static String events(Context c){return c.getSharedPreferences("minddrop_alarm_log_"+TaskStore.scope(c),Context.MODE_PRIVATE).getString("events","[]");}
 static int alarmVolume(Context c){AudioManager m=c.getSystemService(AudioManager.class);return m==null?-1:m.getStreamVolume(AudioManager.STREAM_ALARM);}
 static boolean unrestricted(Context c){PowerManager p=c.getSystemService(PowerManager.class);return p!=null&&p.isIgnoringBatteryOptimizations(c.getPackageName());}
 static boolean xiaomi(){return "xiaomi".equalsIgnoreCase(Build.MANUFACTURER)||"redmi".equalsIgnoreCase(Build.MANUFACTURER)||"poco".equalsIgnoreCase(Build.MANUFACTURER);}
}
