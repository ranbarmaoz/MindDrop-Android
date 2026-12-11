package com.minddrop.reminder;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import java.util.UUID;

/** Device-local, silent status check-ins. Never creates a task or starts an alarm service. */
final class QuietReminder {
 static final String CHANNEL="minddrop_quiet_check_v1";
 static final String CHECK="com.minddrop.reminder.QUIET_CHECK",RESUME="com.minddrop.reminder.QUIET_RESUME",KEEP="com.minddrop.reminder.QUIET_KEEP";
 private static final int ALARM_REQUEST=6030,NOTIFICATION_ID=6031;
 private static final String SESSION="quietSession",START="quietStartedAt",DELIVERED="quietDelivered";
 private QuietReminder(){}
 static void begin(SharedPreferences.Editor e,long now){
  e.putString(SESSION,UUID.randomUUID().toString()).putLong(START,now).putInt(DELIVERED,0);
 }
 static void clear(SharedPreferences.Editor e){e.remove(SESSION).remove(START).remove(DELIVERED);}
 private static PendingIntent alarm(Context c,String session,int flags){
  Intent i=new Intent(c,QuietReminderReceiver.class).setAction(CHECK).putExtra("session",session);
  return PendingIntent.getBroadcast(c,ALARM_REQUEST,i,flags|PendingIntent.FLAG_IMMUTABLE);
 }
 private static void cancelAlarm(Context c){
  PendingIntent p=alarm(c,"",PendingIntent.FLAG_NO_CREATE);
  if(p!=null){AlarmManager a=c.getSystemService(AlarmManager.class);if(a!=null)a.cancel(p);p.cancel();}
 }
 private static void cancelNotification(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);if(n!=null)n.cancel(NOTIFICATION_ID);
 }
 private static void ensureChannel(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);
  if(n==null||n.getNotificationChannel(CHANNEL)!=null)return;
  NotificationChannel channel=new NotificationChannel(CHANNEL,"תזכורות מצב שקט",NotificationManager.IMPORTANCE_LOW);
  channel.setDescription("בדיקה שקטה לאחר שעה, שעתיים ושלוש שעות של השתקה");
  channel.setSound(null,null);channel.enableVibration(false);channel.enableLights(false);channel.setShowBadge(false);
  n.createNotificationChannel(channel);
 }
 static boolean notificationsAllowed(Context c){
  try{
   ensureChannel(c);NotificationManager n=c.getSystemService(NotificationManager.class);
   if(n==null||!n.areNotificationsEnabled())return false;
   NotificationChannel ch=n.getNotificationChannel(CHANNEL);
   return ch!=null&&ch.getImportance()!=NotificationManager.IMPORTANCE_NONE;
  }catch(RuntimeException e){return false;}
 }
 private static PendingIntent action(Context c,String action,String session,int step){
  Intent i=new Intent(c,QuietReminderReceiver.class).setAction(action)
    .setData(new Uri.Builder().scheme("minddrop").authority("quiet").appendPath(session).appendPath(String.valueOf(step)).appendPath(action).build())
    .putExtra("session",session).putExtra("step",step);
  return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
 }
 private static void notifyCheck(Context c,String session,int step){
  if(!notificationsAllowed(c))return;
  String elapsed=step==1?"שעה":step==2?"שעתיים":"שלוש שעות";
  String message=(AlarmMute.isPaused(c)?"השהיית התראות פעילה כבר ":"מצב שקט פעיל כבר ")+elapsed+". האם להשאיר את המצב הנוכחי?";
  if(step==3)message+=" זו התזכורת האחרונה.";
  Intent open=new Intent(c,MainActivity.class).setAction(Intent.ACTION_MAIN)
    .setData(Uri.parse("minddrop://quiet/settings")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent content=PendingIntent.getActivity(c,ALARM_REQUEST,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification n=new Notification.Builder(c,CHANNEL)
    .setSmallIcon(android.R.drawable.ic_lock_silent_mode)
    .setContentTitle("mindDrop עדיין מושתקת")
    .setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message))
    .setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE)
    .setOnlyAlertOnce(true).setAutoCancel(true).setContentIntent(content)
    .addAction(new Notification.Action.Builder(null,"החזר צלצולים",action(c,RESUME,session,step)).build())
    .addAction(new Notification.Action.Builder(null,"השאר מושתק",action(c,KEEP,session,step)).build()).build();
  c.getSystemService(NotificationManager.class).notify(NOTIFICATION_ID,n);
 }
 static void reconcile(Context c){synchronized(TaskStore.class){
  try{
   if(!AlarmMute.isMuted(c)){cancelAlarm(c);cancelNotification(c);return;}
   SharedPreferences p=AlarmMute.prefs(c);long now=System.currentTimeMillis();
   String session=p.getString(SESSION,"");long start=p.getLong(START,0);
   // Existing muted installs start a fresh check-in series at upgrade/first launch.
   if(session.isEmpty()||start<=0){
    SharedPreferences.Editor e=p.edit();begin(e,now);if(!e.commit())return;
    session=p.getString(SESSION,"");start=p.getLong(START,now);
   }
   int delivered=Math.max(0,Math.min(QuietReminderPolicy.LAST,p.getInt(DELIVERED,0)));
   int due=QuietReminderPolicy.due(start,now);
   // If Android was offline/asleep past multiple checkpoints, show only the latest.
   if(due>delivered){
    if(!p.edit().putInt(DELIVERED,due).commit())return;
    delivered=due;
    try{notifyCheck(c,session,due);}catch(RuntimeException ignored){}
   }
   int next=QuietReminderPolicy.next(delivered);
   if(next>QuietReminderPolicy.LAST){cancelAlarm(c);return;}
   AlarmManager a=c.getSystemService(AlarmManager.class);if(a==null)return;
   long at=QuietReminderPolicy.at(start,next);
   PendingIntent pending=alarm(c,session,PendingIntent.FLAG_UPDATE_CURRENT);
   // The core alarm permission is reused when available; otherwise allow inexact delivery.
   try{if(Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms()){
    a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pending);return;
   }}catch(SecurityException ignored){}
   a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pending);
  }catch(RuntimeException ignored){/* Do not disturb core mute or alarm state. */}
 }}
 static void receive(Context c,Intent i){synchronized(TaskStore.class){
  SharedPreferences p=AlarmMute.prefs(c);String session=p.getString(SESSION,""),incoming=i.getStringExtra("session");
  if(!QuietReminderPolicy.matches(AlarmMute.isMuted(c),session,incoming))return;
  String action=i.getAction();
  if(CHECK.equals(action)){reconcile(c);return;}
  int step=i.getIntExtra("step",0);
  if(!QuietReminderPolicy.actionable(true,session,incoming,p.getInt(DELIVERED,0),step))return;
  if(RESUME.equals(action)){AlarmMute.set(c,false);}
  else if(KEEP.equals(action)){cancelNotification(c);reconcile(c);}
 }}
}
