package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import org.json.*;
import java.util.*;
public class AlarmService extends Service {
 static final String CHANNEL="minddrop_alarm_v2";static final int NOTIFICATION_ID=6021, FALLBACK_ID=6022;
 private static volatile boolean running;
 static boolean active(){return running;}
 static void ensureChannel(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);if(n==null)return;
  NotificationChannel ch=new NotificationChannel(CHANNEL,"צלצולים דחופים של MindDrop",NotificationManager.IMPORTANCE_HIGH);
  ch.setDescription("צלצול, רטט ומסך תזכורת עד לבחירת פעולה");
  ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
  ch.enableVibration(true);ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);n.createNotificationChannel(ch);
 }
 static void fallback(Context c,JSONObject task){
  try{ensureChannel(c);String id=task.optString("id");Intent screen=new Intent(c,AlarmActivity.class).setData(Uri.parse("minddrop://fallback/"+id)).putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   PendingIntent pi=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(task.optString("title")).setContentText("התזכורת ממתינה לפעולה · לחץ לפתיחה").setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setContentIntent(pi).setFullScreenIntent(pi,true).build();
   c.getSystemService(NotificationManager.class).notify(FALLBACK_ID,n);
   AlarmDiagnostics.log(c,"fallback_notification",task.optLong("dueAt"),"");
  }catch(Exception e){AlarmDiagnostics.log(c,"notification_failed",task.optLong("dueAt"),e.getClass().getSimpleName());}
 }
 private MediaPlayer player;private Vibrator vibrator;private String currentId;private NotificationManager nm;
 @Override public void onCreate(){super.onCreate();nm=getSystemService(NotificationManager.class);ensureChannel(this);}
 @Override public int onStartCommand(Intent i,int flags,int startId){synchronized(TaskStore.class){
  String action=i==null?"ring":i.getAction();String id=i==null?null:i.getStringExtra("id");
  if(action!=null&&!action.equals("ring")&&id!=null&&(i.getStringExtra("scope")==null||TaskStore.scope(this).equals(i.getStringExtra("scope")))){
   JSONObject t=TaskStore.get(this,id);
   if(t!=null&&"ringing".equals(t.optString("alarmState"))){
    long originalDue=t.optLong("dueAt");
    if("snooze".equals(action)||"reschedule".equals(action)||"stop".equals(action)){
     int mins=Math.max(1,Math.min(60,i.getIntExtra("minutes",5)));long at="reschedule".equals(action)?i.getLongExtra("at",0):System.currentTimeMillis()+mins*60000L;
     if(at>System.currentTimeMillis()){
      JSONObject original;
      try{original=new JSONObject(t.toString());}catch(JSONException e){original=null;}
      TaskStore.change(t,"dueAt",at);TaskStore.change(t,"updatedAt",System.currentTimeMillis());
      AlarmScheduler.schedule(this,t);
      if(!"scheduled".equals(t.optString("alarmState"))&&original!=null){TaskStore.put(this,original);AlarmScheduler.retry(this,original,System.currentTimeMillis()+AlarmPolicy.RETRY);AlarmDiagnostics.log(this,"snooze_failed",originalDue,"");}
      else AlarmDiagnostics.log(this,"snoozed",originalDue,"");
     }
    }else if("cancel".equals(action)||"done".equals(action)){
     AlarmScheduler.cancel(this,id);TaskStore.change(t,"alarmState","done".equals(action)?"stopped":"cancelled");TaskStore.change(t,"remind",false);if("done".equals(action))TaskStore.change(t,"status","done");TaskStore.change(t,"updatedAt",System.currentTimeMillis());TaskStore.put(this,t);AlarmDiagnostics.log(this,action,originalDue,"");if("done".equals(action))TaskFeedback.play(this,"done");
    }
   }
  }
  List<JSONObject> queue=TaskStore.ringing(this);
  if(queue.isEmpty()){running=false;stopSound();nm.cancel(FALLBACK_ID);stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();return START_NOT_STICKY;}
  JSONObject next=queue.get(0);String nextId=next.optString("id");boolean changed=!nextId.equals(currentId);currentId=nextId;
  try{
   Notification notification=notification(next,queue.size());startForeground(NOTIFICATION_ID,notification);nm.cancel(FALLBACK_ID);
   if(changed||player==null){stopSound();startSound();AlarmDiagnostics.log(this,player!=null?"sound_started":"sound_failed",next.optLong("dueAt"),AlarmDiagnostics.alarmVolume(this)==0?"alarm_volume_zero":"");}
   running=player!=null;
   if(!running){fallback(this,next);AlarmScheduler.retry(this,next,System.currentTimeMillis()+AlarmPolicy.RETRY);}
  }catch(Exception e){running=false;AlarmDiagnostics.log(this,"service_failed",next.optLong("dueAt"),e.getClass().getSimpleName());fallback(this,next);AlarmScheduler.retry(this,next,System.currentTimeMillis()+AlarmPolicy.RETRY);stopSelf();return START_NOT_STICKY;}
  return START_STICKY;
 }}
 private PendingIntent control(String id,String action,int minutes){Intent i=new Intent(this,AlarmService.class).setAction(action).setData(Uri.parse("minddrop://control/"+id+"/"+action)).putExtra("id",id).putExtra("scope",TaskStore.scope(this)).putExtra("minutes",minutes);return PendingIntent.getService(this,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 private Notification notification(JSONObject t,int count){String id=t.optString("id");Intent screen=new Intent(this,AlarmActivity.class).setData(Uri.parse("minddrop://ring/"+id)).putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(this,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Intent actions=new Intent(screen).setData(Uri.parse("minddrop://actions/"+id)).putExtra("showActions",true);PendingIntent actionIntent=PendingIntent.getActivity(this,0,actions,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  String summary=count>1?"MindDrop · עוד "+(count-1)+" התראות ממתינות":"MindDrop · הגיע הזמן!";
  String details=t.optString("details","").trim();
  Notification.Builder b=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(t.optString("title")).setContentText(summary).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setContentIntent(pi).setFullScreenIntent(pi,true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"דחה 10 דק׳",control(id,"snooze",10)).build()).addAction(new Notification.Action.Builder(null,"בוצע כבר!",control(id,"done",0)).build()).addAction(new Notification.Action.Builder(null,"Action Item",actionIntent).build());
  if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
  if(!details.isEmpty())b.setStyle(new Notification.BigTextStyle().setBigContentTitle(t.optString("title")).bigText(details).setSummaryText(summary));
  return b.build();
 }
 private void startSound(){try{
   Uri sound=RingtoneManager.getActualDefaultRingtoneUri(this,RingtoneManager.TYPE_ALARM);if(sound==null)throw new IllegalStateException("No alarm ringtone");
   player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());player.setDataSource(this,sound);player.setLooping(true);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.prepare();player.start();
  }catch(Exception e){if(player!=null){try{player.release();}catch(Exception ignored){}player=null;}try{android.content.res.AssetFileDescriptor fd=getResources().openRawResourceFd(R.raw.alarm_tone);player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());player.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());fd.close();player.setLooping(true);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.prepare();player.start();}catch(Exception ignored){if(player!=null){player.release();player=null;}}}
  try{vibrator=getSystemService(Vibrator.class);if(vibrator!=null&&vibrator.hasVibrator())vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,450,650,450,1500},0),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());}catch(Exception ignored){}
 }
 private void stopSound(){if(player!=null){try{player.stop();}catch(Exception ignored){}player.release();player=null;}if(vibrator!=null){vibrator.cancel();vibrator=null;}}
 @Override public void onDestroy(){running=false;stopSound();super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
