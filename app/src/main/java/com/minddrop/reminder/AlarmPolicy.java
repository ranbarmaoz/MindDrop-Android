package com.minddrop.reminder;
/** Pure decisions shared by the receiver, scheduler and JVM regression tests. */
final class AlarmPolicy {
 static final long RECENT=2*60*60*1000L, RETRY=90*1000L, GRACE=5000L;
 static boolean eligible(boolean remind,String status,long due){return remind&&"open".equals(status)&&due>0;}
 static boolean unacknowledged(String state){return "scheduled".equals(state)||"ringing".equals(state)||"permission".equals(state)||"failed".equals(state);}
 static boolean acceptableDelivery(String state,long due,long expected,boolean retry,boolean active,long now){
  if(due!=expected||due>now+1000)return false;
  if("scheduled".equals(state))return true;
  return retry&&("failed".equals(state)||("ringing".equals(state)&&!active));
 }
 static boolean recover(String state,long due,long now,boolean active){
  if("ringing".equals(state))return !active;
  return unacknowledged(state)&&due<=now-GRACE&&now-due<=RECENT;
 }
}
