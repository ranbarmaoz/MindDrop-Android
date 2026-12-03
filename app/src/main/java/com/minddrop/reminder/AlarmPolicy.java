package com.minddrop.reminder;
/** Pure decisions shared by the receiver, scheduler and JVM regression tests. */
final class AlarmPolicy {
 static final long RECENT=2*60*60*1000L, RETRY=90*1000L, GRACE=5000L;
 // A global quiet period suppresses every delivery. When resumed, no old due time is replayed.
 static boolean quietBlocks(boolean muted,long due,long resumeCutoff){return muted||(due>0&&due<=resumeCutoff);}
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
