package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import org.json.*;
import java.util.*;
public class AlarmService extends Service {
 static final String CHANNEL="minddrop_alarm";static final int NOTIFICATION_ID=6021;
 private MediaPlayer player;private Vibrator vibrator;private String currentId;private NotificationManager nm;
 @Override public void onCreate(){super.onCreate();nm=getSystemService(NotificationManager.class);NotificationChannel ch=new NotificationChannel(CHANNEL,"צלצולי תזכורת",NotificationManager.IMPORTANCE_HIGH);ch.setDescription("התראות שעון מעורר של MindDrop");ch.setSound(null,null);ch.enableVibration(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);nm.createNotificationChannel(ch);}
 @Override public int onStartCommand(Intent i,int flags,int startId){
  String action=i==null?"ring":i.getAction();String id=i==null?null:i.getStringExtra("id");
  if(action!=null&&!action.equals("ring")&&id!=null){JSONObject t=TaskStore.get(this,id);if(t!=null&&"ringing".equals(t.optString("alarmState"))){if("snooze".equals(action)||"reschedule".equals(action)){int mins=Math.max(1,Math.min(60,i.getIntExtra("minutes",10)));long at="reschedule".equals(action)?i.getLongExtra("at",0):System.currentTimeMillis()+mins*60000L;if(at>System.currentTimeMillis()){TaskStore.change(t,"dueAt",at);TaskStore.change(t,"updatedAt",System.currentTimeMillis());AlarmScheduler.schedule(this,t);}}else{TaskStore.change(t,"alarmState","done".equals(action)?"stopped":"cancel".equals(action)?"cancelled":"stopped");if("cancel".equals(action)||"done".equals(action))TaskStore.change(t,"remind",false);if("done".equals(action))TaskStore.change(t,"status","done");TaskStore.change(t,"updatedAt",System.currentTimeMillis());TaskStore.put(this,t);if("done".equals(action))TaskFeedback.play(this,"done");}}}
  List<JSONObject> queue=TaskStore.ringing(this);
  if(queue.isEmpty()){stopSound();stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();return START_NOT_STICKY;}
  JSONObject next=queue.get(0);String nextId=next.optString("id");boolean changed=!nextId.equals(currentId);currentId=nextId;
  Notification notification=notification(next,queue.size());startForeground(NOTIFICATION_ID,notification);
  if(changed||player==null){stopSound();startSound();}
  return START_STICKY;
 }
 private PendingIntent control(String id,String action,int minutes){Intent i=new Intent(this,AlarmService.class).setAction(action).setData(Uri.parse("minddrop://control/"+id+"/"+action)).putExtra("id",id).putExtra("minutes",minutes);return PendingIntent.getService(this,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 private Notification notification(JSONObject t,int count){String id=t.optString("id");Intent screen=new Intent(this,AlarmActivity.class).setData(Uri.parse("minddrop://ring/"+id)).putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(this,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Intent actions=new Intent(screen).setData(Uri.parse("minddrop://actions/"+id)).putExtra("showActions",true);PendingIntent actionIntent=PendingIntent.getActivity(this,0,actions,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  String summary=count>1?"MindDrop · עוד "+(count-1)+" התראות ממתינות":"MindDrop · הגיע הזמן!";
  String details=t.optString("details","").trim();
  Notification.Builder b=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(t.optString("title")).setContentText(summary).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setContentIntent(pi).setFullScreenIntent(pi,true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"דחה 10 דק׳",control(id,"snooze",10)).build()).addAction(new Notification.Action.Builder(null,"בוצע כבר!",control(id,"done",0)).build()).addAction(new Notification.Action.Builder(null,"Action Item",actionIntent).build());
  if(!details.isEmpty())b.setStyle(new Notification.BigTextStyle().setBigContentTitle(t.optString("title")).bigText(details).setSummaryText(summary));
  return b.build();
 }
 private void startSound(){try{
   Uri sound=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);if(sound==null)sound=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
   player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());player.setDataSource(this,sound);player.setLooping(true);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.prepare();player.start();
  }catch(Exception e){if(player!=null){try{player.release();}catch(Exception ignored){}player=null;}try{android.content.res.AssetFileDescriptor fd=getResources().openRawResourceFd(R.raw.alarm_tone);player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());player.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());fd.close();player.setLooping(true);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.prepare();player.start();}catch(Exception ignored){if(player!=null){player.release();player=null;}}}
  try{vibrator=getSystemService(Vibrator.class);if(vibrator!=null&&vibrator.hasVibrator())vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,450,650,450,1500},0),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());}catch(Exception ignored){}
 }
 private void stopSound(){if(player!=null){try{player.stop();}catch(Exception ignored){}player.release();player=null;}if(vibrator!=null){vibrator.cancel();vibrator=null;}}
 @Override public void onDestroy(){stopSound();super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
