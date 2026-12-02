package com.minddrop.reminder;
import android.content.*;
import org.json.JSONObject;
public class AlarmReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  String id=i.getStringExtra("id");if(id==null)return;JSONObject t=TaskStore.get(c,id);
  if(t==null||!t.optBoolean("remind")||!"open".equals(t.optString("status"))||!"scheduled".equals(t.optString("alarmState"))||t.optLong("dueAt")!=i.getLongExtra("at",-1))return;
  TaskStore.change(t,"alarmState","ringing");TaskStore.put(c,t);
  try{c.startForegroundService(new Intent(c,AlarmService.class).putExtra("id",id).setAction("ring"));}catch(Exception e){TaskStore.change(t,"alarmState","failed");TaskStore.put(c,t);}
 }
}
