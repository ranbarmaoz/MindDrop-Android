package com.minddrop.reminder;
/** Pure decisions shared by the receiver, scheduler and JVM regression tests. */
final class AlarmPolicy {
 static final long RECENT=2*60*60*1000L, RETRY=90*1000L, GRACE=5000L;
 // Quiet mode only suppresses SOUND. Delivery and visual acknowledgement are independent.
 static boolean quietAudio(boolean muted,long due,long resumeCutoff){return muted||(due>0&&due<=resumeCutoff);}
 static String initialAudio(boolean quiet){return quiet?AlarmAudioPolicy.SILENT:AlarmAudioPolicy.PENDING;}
 static boolean eligible(boolean remind,String status,long due){return remind&&"open".equals(status)&&due>0;}
 static boolean unacknowledged(String state){return "scheduled".equals(state)||"ringing".equals(state)||"permission".equals(state)||"failed".equals(state);}
 static boolean acceptableDelivery(String state,long due,long expected,boolean retry,boolean active,long now){
  if(due!=expected||due>now+1000)return false;
  if("scheduled".equals(state))return true;
  return retry&&("failed".equals(state)||("ringing".equals(state)&&!active));
 }
 // No countdown: only actual reminder state, user permission, and safe system visibility matter.
 static boolean retainedVisual(String state){return "done".equals(state)||"snoozed".equals(state);}
 static boolean showOverlay(String state,boolean remind,boolean permission,boolean locked,boolean interactive){
  return (("ringing".equals(state)&&remind)||retainedVisual(state))&&permission&&!locked&&interactive;
 }
 static boolean recover(String state,long due,long now,boolean active){
  if("ringing".equals(state))return !active;
  return unacknowledged(state)&&due<=now-GRACE&&now-due<=RECENT;
 }
}

/** Custom snooze duration: calendar days/months/years preserve the local clock time. */
final class AlarmDelay {
 static long relative(long now,int number,int unit){
  if(number<1||number>9999||unit<0||unit>5)throw new IllegalArgumentException("Invalid delay");
  java.util.Calendar at=java.util.Calendar.getInstance();at.setTimeInMillis(now);
  switch(unit){
   case 0: at.add(java.util.Calendar.MINUTE,number);break;
   case 1: at.add(java.util.Calendar.HOUR_OF_DAY,number);break;
   case 2: at.add(java.util.Calendar.DAY_OF_MONTH,number);break;
   case 3: at.add(java.util.Calendar.DAY_OF_MONTH,number*7);break;
   case 4: at.add(java.util.Calendar.MONTH,number);break;
   case 5: at.add(java.util.Calendar.YEAR,number);break;
   default: throw new IllegalArgumentException("Invalid unit");
  }
  long result=at.getTimeInMillis();if(result<=now)throw new IllegalArgumentException("Not future");return result;
 }
 // Exact date/time is deliberately parsed strictly, not rolled to another date.
 static long absolute(long now,String day,String time){
  String input=day.trim()+" "+time.trim();
  if(!input.matches("[0-9]{2}\\.[0-9]{2}\\.[0-9]{4} [0-9]{2}:[0-9]{2}"))throw new IllegalArgumentException("Invalid date/time format");
  java.text.SimpleDateFormat fmt=new java.text.SimpleDateFormat("dd.MM.yyyy HH:mm",java.util.Locale.US);fmt.setLenient(false);
  java.text.ParsePosition pos=new java.text.ParsePosition(0);java.util.Date date=fmt.parse(input,pos);
  if(date==null||pos.getIndex()!=input.length()||date.getTime()<=now)throw new IllegalArgumentException("Not a future date");
  return date.getTime();
 }
 private AlarmDelay(){}
}


/** Pure relative checkpoint policy: at most three per quiet session. */
final class QuietReminderPolicy {
 static final long HOUR=3600000L;
 static final int LAST=3;
 private QuietReminderPolicy(){}
 static int due(long start,long now){
  if(start<=0||now<start)return 0;
  return (int)Math.min(LAST,(now-start)/HOUR);
 }
 static int next(int delivered){return Math.max(0,Math.min(LAST,delivered))+1;}
 static long at(long start,int step){return step>=1&&step<=LAST?start+step*HOUR:Long.MAX_VALUE;}
 static boolean matches(boolean muted,String current,String incoming){
  return muted&&current!=null&&!current.isEmpty()&&current.equals(incoming);
 }
 static boolean actionable(boolean muted,String current,String incoming,int delivered,int step){
  return matches(muted,current,incoming)&&step>=1&&step<=LAST&&step==delivered;
 }
}
