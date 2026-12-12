package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.provider.Settings;
import android.media.*;
import android.net.Uri;
import android.os.*;
import org.json.*;
import java.util.*;
public class AlarmService extends Service {
 static final String CHANNEL="minddrop_alarm_v3", VISUAL_CHANNEL="minddrop_visual_v1", SILENT_ALARM_CHANNEL="minddrop_silent_alarm_v1", PRESENTATION_CHANGED="com.minddrop.reminder.PRESENTATION_CHANGED";static final int NOTIFICATION_ID=6021, FALLBACK_ID=6022;
 private static volatile boolean running,presenting,handling;
 private static AlarmService instance;
 // Do not remove the foreground notification, task state, or floating cards.
 static void silenceForMute(Context c){
  AlarmService service=instance;
  if(service!=null){service.stopSound();running=false;service.sessionStarted=-1;service.watchdog.removeCallbacks(service.safetyCheck);}
  for(JSONObject t:TaskStore.ringing(c)){
   if(AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(t)))continue;
   TaskStore.change(t,"audioDue",t.optLong("dueAt"));TaskStore.change(t,"audioState",AlarmAudioPolicy.SILENT);TaskStore.put(c,t);
  }
 }
 static boolean active(){return handling;}
 static void refreshPresentation(Context c){
  changed(c);
  if(presenting||instance!=null||!TaskStore.ringing(c).isEmpty()||(!AlarmMute.isPaused(c)&&!OverlayStore.all(c).isEmpty())){
   try{c.startForegroundService(new Intent(c,AlarmService.class).setAction("refresh"));}catch(Exception ignored){}
  }
 }
 static void changed(Context c){try{c.sendBroadcast(new Intent(PRESENTATION_CHANGED).setPackage(c.getPackageName()));}catch(Exception ignored){}}
 static void resumePresentation(Context c){
  if(presenting||AlarmMute.isPaused(c))return;
  if(TaskStore.ringing(c).isEmpty()&&(OverlayStore.all(c).isEmpty()||!Settings.canDrawOverlays(c)))return;
  try{c.startForegroundService(new Intent(c,AlarmService.class).setAction("presentation"));}catch(Exception ignored){}
 }
 static void ensureChannel(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);if(n==null)return;
  if(n.getNotificationChannel("minddrop_alarm_v2")!=null){n.cancel(NOTIFICATION_ID);n.cancel(FALLBACK_ID);n.deleteNotificationChannel("minddrop_alarm_v2");}
  NotificationChannel ch=new NotificationChannel(CHANNEL,"צלצולים דחופים של MindDrop",NotificationManager.IMPORTANCE_HIGH);
  ch.setDescription("צלצול, רטט ומסך תזכורת עד לבחירת פעולה");
  // The notification is visual only: there is exactly one bounded audio/vibration owner.
  ch.setSound(null,null);ch.enableVibration(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);n.createNotificationChannel(ch);
  NotificationChannel silentAlarm=new NotificationChannel(SILENT_ALARM_CHANNEL,"תזכורות משימות ללא צליל",NotificationManager.IMPORTANCE_HIGH);silentAlarm.setDescription("חלון תזכורת מלא ללא צליל או רטט");silentAlarm.setSound(null,null);silentAlarm.enableVibration(false);silentAlarm.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);n.createNotificationChannel(silentAlarm);
  NotificationChannel quiet=new NotificationChannel(VISUAL_CHANNEL,"התראות שטופלו וממתינות להסרה",NotificationManager.IMPORTANCE_LOW);quiet.setSound(null,null);quiet.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);n.createNotificationChannel(quiet);
 }
 static void fallback(Context c,JSONObject task){if(AlarmMute.isPaused(c))return;
  try{ensureChannel(c);String id=task.optString("id");Intent screen=new Intent(c,AlarmActivity.class).setData(Uri.parse("minddrop://fallback/"+id)).putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   PendingIntent pi=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   Notification.Builder builder=new Notification.Builder(c,AlarmMute.suppressSound(c,task.optLong("dueAt"))?SILENT_ALARM_CHANNEL:CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle((task.optBoolean("sos")?"SOS · ":"")+task.optString("title")).setContentText("התזכורת ממתינה לפעולה · לחץ לפתיחה או תזמון מותאם").setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setContentIntent(pi).setFullScreenIntent(pi,true);
   builder.addAction(new Notification.Action.Builder(null,"דחה 10 דק׳",control(c,task,"snooze",10)).build());
   builder.addAction(new Notification.Action.Builder(null,"בוצע",control(c,task,"done",0)).build());
   builder.addAction(new Notification.Action.Builder(null,AlarmMute.isMuted(c)?"החזר צלצולים לעתיד":"מצב שקט מתמשך",control(c,task,AlarmMute.isMuted(c)?"resume_sound":"quiet_mode",0)).build());
   String details=task.optString("details","");if(!details.isEmpty())builder.setStyle(new Notification.BigTextStyle().bigText(details));
   Notification n=builder.build();
   c.getSystemService(NotificationManager.class).notify(FALLBACK_ID,n);
   AlarmDiagnostics.log(c,"fallback_notification",task.optLong("dueAt"),"");
  }catch(Exception e){AlarmDiagnostics.log(c,"notification_failed",task.optLong("dueAt"),e.getClass().getSimpleName());}
 }
 private MediaPlayer player;private Vibrator vibrator;private String currentId;private long currentDue,sessionStarted=-1;private NotificationManager nm;private AlarmOverlay overlay;
 private final Handler watchdog=new Handler(Looper.getMainLooper());
 private final Runnable safetyCheck=new Runnable(){public void run(){synchronized(TaskStore.class){
  if(AlarmMute.isMuted(AlarmService.this)){silenceForMute(AlarmService.this);changed(AlarmService.this);return;}
  if(!running)return;
  boolean visible=AlarmOverlay.isAttached()||MainActivity.alarmCardVisible()||AlarmActivity.isVisible();
  if(AlarmAudioPolicy.expired(SystemClock.elapsedRealtime()-sessionStarted,visible)){
   stopSound();running=false;sessionStarted=-1;
   try{silenceQueue(visible?"hard_limit":"no_controls");handle(null);}catch(Exception e){AlarmDiagnostics.log(AlarmService.this,"safety_error",currentDue,e.getClass().getSimpleName());}
   return;
  }
  watchdog.postDelayed(this,500);
 }}};
 private void silenceQueue(String reason){
  stopSound();running=false;sessionStarted=-1;watchdog.removeCallbacks(safetyCheck);
  for(JSONObject t:TaskStore.ringing(this)){
   TaskStore.change(t,"audioDue",t.optLong("dueAt"));TaskStore.change(t,"audioState",AlarmAudioPolicy.SILENT);TaskStore.put(this,t);AlarmScheduler.cancel(this,t.optString("id"));AlarmDiagnostics.log(this,"audio_silenced",t.optLong("dueAt"),reason);
  }
 }
 @Override public void onCreate(){super.onCreate();instance=this;nm=getSystemService(NotificationManager.class);ensureChannel(this);overlay=new AlarmOverlay(this);}
 @Override public int onStartCommand(Intent i,int flags,int startId){synchronized(TaskStore.class){
  try{return handle(i);}catch(Exception e){
   stopSound();running=false;sessionStarted=-1;handling=false;presenting=false;watchdog.removeCallbacks(safetyCheck);
   AlarmDiagnostics.log(this,"service_failed",currentDue,e.getClass().getSimpleName());
   try{silenceQueue("service_error");}catch(Exception ignored){}
   changed(this);stopSelf();return START_NOT_STICKY;
  }
 }}
 private int handle(Intent i){
  String action=i==null?"ring":i.getAction();String id=i==null?null:i.getStringExtra("id");
  if(("quiet_mode".equals(action)||"resume_sound".equals(action))&&TaskStore.scope(this).equals(i.getStringExtra("scope"))){
   JSONObject t=id==null?null:TaskStore.get(this,id);
   if(t!=null&&"ringing".equals(t.optString("alarmState"))&&i.getLongExtra("expectedDue",-1)==t.optLong("dueAt")){AlarmMute.set(this,"quiet_mode".equals(action));}
  }
  if("mute_all".equals(action)&&TaskStore.scope(this).equals(i.getStringExtra("scope"))){
   JSONObject t=id==null?null:TaskStore.get(this,id);
   if(t!=null&&"ringing".equals(t.optString("alarmState"))&&i.getLongExtra("expectedDue",-1)==t.optLong("dueAt"))silenceQueue("user");
  }else if("dismiss_visual".equals(action)&&id!=null&&TaskStore.scope(this).equals(i.getStringExtra("scope"))){
   if(OverlayStore.contains(this,TaskStore.scope(this),id,i.getLongExtra("expectedDue",-1),i.getStringExtra("visualState")==null?"":i.getStringExtra("visualState")))OverlayStore.remove(this,id);
  }else if("dismiss_all_visuals".equals(action)&&TaskStore.scope(this).equals(i.getStringExtra("scope"))){OverlayStore.clear(this);}
  else if(action!=null&&!action.equals("ring")&&id!=null&&(i.getStringExtra("scope")==null||TaskStore.scope(this).equals(i.getStringExtra("scope")))){
   JSONObject t=TaskStore.get(this,id);
   if(t!=null&&"ringing".equals(t.optString("alarmState"))&&(!i.hasExtra("expectedDue")||i.getLongExtra("expectedDue",-1)==t.optLong("dueAt"))){
    long originalDue=t.optLong("dueAt");
    if("snooze".equals(action)||"reschedule".equals(action)||"stop".equals(action)){
     int mins=Math.max(1,Math.min(60,i.getIntExtra("minutes",5)));long at="reschedule".equals(action)?i.getLongExtra("at",0):System.currentTimeMillis()+mins*60000L;
     if(at>System.currentTimeMillis()){
      JSONObject original;
      try{original=new JSONObject(t.toString());}catch(JSONException e){original=null;}
      TaskStore.change(t,"dueAt",at);TaskStore.change(t,"updatedAt",System.currentTimeMillis());
      AlarmScheduler.schedule(this,t);
      if(!"scheduled".equals(t.optString("alarmState"))&&original!=null){TaskStore.change(original,"audioDue",originalDue);TaskStore.change(original,"audioState",AlarmAudioPolicy.SILENT);TaskStore.change(original,"actionError","לא ניתן היה לתזמן את הדחייה. הצליל הופסק; אפשר לנסות שוב.");TaskStore.put(this,original);AlarmScheduler.cancel(this,id);AlarmDiagnostics.log(this,"snooze_failed",originalDue,"");}
      else {if(original!=null)OverlayStore.retain(this,original,"snoozed",at);AlarmDiagnostics.log(this,"snoozed",originalDue,"");}
     }
    }else if("cancel".equals(action)||"done".equals(action)){
     if("done".equals(action)){RecurringTask.advance(this,t);OverlayStore.retain(this,t,"done",0);}else {RecurringTask.advance(this,t);OverlayStore.remove(this,id);}
     AlarmScheduler.cancel(this,id);TaskStore.change(t,"alarmState","done".equals(action)?"stopped":"cancelled");TaskStore.change(t,"remind",false);if("done".equals(action))TaskStore.change(t,"status","done");TaskStore.change(t,"updatedAt",System.currentTimeMillis());TaskStore.put(this,t);AlarmDiagnostics.log(this,action,originalDue,"");if("done".equals(action))TaskFeedback.play(this,"done");
    }
   }
  }
  if(AlarmMute.isPaused(this)){stopSound();running=false;handling=false;presenting=false;watchdog.removeCallbacks(safetyCheck);overlay.clear();nm.cancel(FALLBACK_ID);stopForeground(STOP_FOREGROUND_REMOVE);nm.cancel(NOTIFICATION_ID);changed(this);stopSelf();return START_NOT_STICKY;}
  // A muted or previously silenced occurrence must never regain sound on refresh/resume.
  if(AlarmMute.isMuted(this))silenceForMute(this);
  List<JSONObject> queue=TaskStore.ringing(this);
  // An interrupted process is allowed to restore the CARD, never replay an already claimed sound.
  boolean orphaned=false;
  for(JSONObject t:queue)if(AlarmAudioPolicy.PLAYING.equals(TaskStore.audioState(t))&&!(running&&t.optString("id").equals(currentId)&&t.optLong("dueAt")==currentDue))orphaned=true;
  if(orphaned){silenceQueue("interrupted_playback");queue=TaskStore.ringing(this);}
  handling=!queue.isEmpty();
  if(queue.isEmpty()){
   running=false;stopSound();sessionStarted=-1;watchdog.removeCallbacks(safetyCheck);currentId=null;currentDue=0;nm.cancel(FALLBACK_ID);
   List<JSONObject> kept=OverlayStore.all(this);
   if(!kept.isEmpty()&&Settings.canDrawOverlays(this)){
    JSONObject card=kept.get(0);
    try{promote(quietNotification(card,kept.size()),false);presenting=true;overlay.update(card,0,kept.size());changed(this);return START_STICKY;}
    catch(Exception e){AlarmDiagnostics.log(this,"overlay_unavailable",card.optLong("dueAt"),e.getClass().getSimpleName());}
   }
   overlay.clear();presenting=false;stopForeground(STOP_FOREGROUND_REMOVE);
   if(!kept.isEmpty()){try{nm.notify(NOTIFICATION_ID,quietNotification(kept.get(0),kept.size()));}catch(Exception ignored){}}
   else nm.cancel(NOTIFICATION_ID);
   changed(this);stopSelf();return START_NOT_STICKY;
  }
  JSONObject next=queue.get(0);String nextId=next.optString("id");long due=next.optLong("dueAt");
  boolean same=running&&nextId.equals(currentId)&&due==currentDue&&AlarmAudioPolicy.PLAYING.equals(TaskStore.audioState(next));
  boolean canClaim=!AlarmMute.suppressSound(this,due)&&AlarmAudioPolicy.mayClaim(due,next.optLong("audioDue",-1),next.optString("audioState"));
  boolean audible=same||canClaim;
  if(!same)stopSound();
  if(!audible){running=false;sessionStarted=-1;watchdog.removeCallbacks(safetyCheck);
   // Normalize legacy ringing rows and prevent obsolete backups from resurrecting sound.
   if(!AlarmAudioPolicy.SILENT.equals(next.optString("audioState"))||next.optLong("audioDue",-1)!=due){
    TaskStore.change(next,"audioDue",due);TaskStore.change(next,"audioState",AlarmAudioPolicy.SILENT);TaskStore.put(this,next);
   }
   AlarmScheduler.cancel(this,nextId);
  }
  currentId=nextId;currentDue=due;OverlayStore.remove(this,nextId);
  try{
   promote(notification(next,queue.size(),audible),audible);presenting=true;nm.cancel(FALLBACK_ID);
   if(canClaim){
    // Durable claim BEFORE sound starts. Restart is silent even if a crash occurs during setup.
    TaskStore.change(next,"audioState",AlarmAudioPolicy.PLAYING);TaskStore.put(this,next);
   }
   overlay.update(next,queue.size(),OverlayStore.all(this).size());changed(this);
   if(canClaim){
    if(sessionStarted<0)sessionStarted=SystemClock.elapsedRealtime();
    startSound();running=player!=null;AlarmDiagnostics.log(this,running?"sound_started":"sound_failed",due,AlarmDiagnostics.alarmVolume(this)==0?"alarm_volume_zero":"");
    if(!running){silenceQueue("player_failed");return handle(null);}
   }
   if(running){watchdog.removeCallbacks(safetyCheck);watchdog.postDelayed(safetyCheck,500);}
  }catch(Exception e){stopSound();running=false;presenting=false;handling=false;AlarmDiagnostics.log(this,"service_failed",due,e.getClass().getSimpleName());try{silenceQueue("presentation_failed");}catch(Exception ignored){}fallback(this,next);changed(this);stopSelf();return START_NOT_STICKY;}
  return START_STICKY;
 }
 private void promote(Notification n,boolean audible){
  if(Build.VERSION.SDK_INT>=34)startForeground(NOTIFICATION_ID,n,audible?ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK:ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
  else if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION_ID,n,audible?ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK:0);
  else startForeground(NOTIFICATION_ID,n);
 }
 private Notification quietNotification(JSONObject card,int count){
  String id=card.optString("id"),who=TaskStore.scope(this);
  Intent dismiss=new Intent(this,AlarmService.class).setAction("dismiss_visual").setData(Uri.parse("minddrop://visual/"+who+"/"+id)).putExtra("id",id).putExtra("scope",who).putExtra("expectedDue",card.optLong("dueAt")).putExtra("visualState",card.optString("visualState"));
  PendingIntent remove=PendingIntent.getService(this,0,dismiss,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).setData(Uri.parse("minddrop://visual/open")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  return new Notification.Builder(this,VISUAL_CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle((card.optBoolean("sos")?"SOS · ":"")+card.optString("title")).setContentText("MindDrop · "+count+" התראות מחכות להסרה").setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"הסר מהמסך",remove).build()).build();
 }
 private static PendingIntent control(Context c,JSONObject t,String action,int minutes){String id=t.optString("id");long due=t.optLong("dueAt");Intent i=new Intent(c,AlarmService.class).setAction(action).setData(Uri.parse("minddrop://control/"+id+"/"+due+"/"+action)).putExtra("id",id).putExtra("scope",TaskStore.scope(c)).putExtra("expectedDue",due).putExtra("minutes",minutes);return PendingIntent.getService(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 private Notification notification(JSONObject t,int count,boolean audible){String id=t.optString("id");Intent screen=new Intent(this,AlarmActivity.class).setData(Uri.parse("minddrop://ring/"+id)).putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(this,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Intent actions=new Intent(screen).setData(Uri.parse("minddrop://actions/"+id)).putExtra("showActions",true);PendingIntent actionIntent=PendingIntent.getActivity(this,0,actions,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  String summary=(audible?"MindDrop · הגיע הזמן!":"MindDrop · הצליל כבוי, ממתין לפעולה")+(count>1?" · עוד "+(count-1)+" בתור":"");
  String details=t.optString("details","").trim();
  Notification.Builder b=new Notification.Builder(this,audible?CHANNEL:SILENT_ALARM_CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle((t.optBoolean("sos")?"SOS · ":"")+t.optString("title")).setContentText(summary).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(true).setContentIntent(pi).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"דחה 10 דק׳",control(this,t,"snooze",10)).build()).addAction(new Notification.Action.Builder(null,"בוצע כבר!",control(this,t,"done",0)).build()).addAction(new Notification.Action.Builder(null,AlarmMute.isMuted(this)?"החזר צלצולים לעתיד":"מצב שקט מתמשך",control(this,t,AlarmMute.isMuted(this)?"resume_sound":"quiet_mode",0)).build());
  b.setFullScreenIntent(pi,true); // Full-screen presentation is independent of sound.
  if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
  if(!details.isEmpty())b.setStyle(new Notification.BigTextStyle().setBigContentTitle((t.optBoolean("sos")?"SOS · ":"")+t.optString("title")).bigText(details).setSummaryText(summary));
  return b.build();
 }
 // A short, finite local clip is deliberately NOT looped by Android's audio engine.
 // Each repetition requires a live application callback. Even a frozen app cannot ring forever.
 private void startSound(){
  if(AlarmMute.isMuted(this))return;
  AlarmTone.stopPreview();
  try{
   player=AlarmTone.alarmPlayer(this);
   player.setLooping(false);player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
   player.setOnCompletionListener(p->{synchronized(TaskStore.class){
    if(p!=player||!running)return;
    if(AlarmMute.isMuted(this)){silenceForMute(this);changed(this);return;}
    boolean visible=AlarmOverlay.isAttached()||MainActivity.alarmCardVisible()||AlarmActivity.isVisible();
    if(AlarmAudioPolicy.expired(SystemClock.elapsedRealtime()-sessionStarted,visible)){
     try{silenceQueue(visible?"hard_limit":"no_controls");handle(null);}catch(Exception e){stopSound();running=false;changed(this);}return;
    }
    try{p.start();pulse();}catch(Exception e){try{silenceQueue("player_failed");handle(null);}catch(Exception ignored){stopSound();running=false;changed(this);}}
   }});
   player.setOnErrorListener((p,what,extra)->{synchronized(TaskStore.class){if(p==player)try{silenceQueue("player_error");handle(null);}catch(Exception e){stopSound();running=false;changed(this);}}return true;});
   player.prepare();player.start();pulse();
  }catch(Exception e){stopSound();}
 }
 private void pulse(){
  if(AlarmMute.isMuted(this))return;
  try{vibrator=getSystemService(Vibrator.class);if(vibrator!=null&&vibrator.hasVibrator())vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,450,650,450,850},-1),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());}catch(Exception ignored){}
 }
 private void stopSound(){if(player!=null){MediaPlayer old=player;player=null;try{old.stop();}catch(Exception ignored){}try{old.release();}catch(Exception ignored){}}if(vibrator!=null){try{vibrator.cancel();}catch(Exception ignored){}vibrator=null;}}
 @Override public void onDestroy(){if(instance==this)instance=null;watchdog.removeCallbacks(safetyCheck);if(overlay!=null)overlay.destroy();running=false;presenting=false;handling=false;stopSound();super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
