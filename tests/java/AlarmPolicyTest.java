package com.minddrop.reminder;
public final class AlarmPolicyTest {
 public static void main(String[] a){
  long now=10000000,due=now-10000;
  check(AlarmPolicy.eligible(true,"open",due),"open");
  check(!AlarmPolicy.eligible(false,"open",due),"no reminder");
  check(!AlarmPolicy.eligible(true,"done",due),"done");
  check(AlarmPolicy.acceptableDelivery("scheduled",due,due,false,false,now),"primary");
  check(AlarmPolicy.acceptableDelivery("scheduled",due,due,true,false,now),"backup if primary absent");
  check(!AlarmPolicy.acceptableDelivery("scheduled",due,due+10000,false,false,now),"stale old alarm");
  check(!AlarmPolicy.acceptableDelivery("scheduled",now+30000,now+30000,false,false,now),"future alarm");
  check(!AlarmPolicy.acceptableDelivery("ringing",due,due,false,false,now),"duplicate primary");
  check(AlarmPolicy.acceptableDelivery("ringing",due,due,true,false,now),"retry after playback death");
  check(!AlarmPolicy.acceptableDelivery("ringing",due,due,true,true,now),"no duplicate playback");
  check(AlarmPolicy.acceptableDelivery("failed",due,due,true,false,now),"failed alarm retry");
  for(String s:new String[]{"stopped","cancelled","missed","none"}){check(!AlarmPolicy.acceptableDelivery(s,due,due,true,false,now),"acknowledged or stale "+s);check(!AlarmPolicy.recover(s,due,now,false),"do not recreate "+s);}
  check(AlarmPolicy.recover("scheduled",now-3600000,now,false),"restore recently overdue");
  check(!AlarmPolicy.recover("scheduled",now-AlarmPolicy.RECENT-1,now,false),"old overdue tasks not revived");
  check(AlarmPolicy.recover("ringing",now-AlarmPolicy.RECENT-1,now,false),"never silently discard unacknowledged ringing");
  check(!AlarmPolicy.recover("ringing",due,now,true),"active service already playing");
  check(!AlarmPolicy.recover("scheduled",now-1000,now,false),"let primary deliver");
  check(AlarmPolicy.showOverlay("ringing",true,true,false,true),"ringing unlocked");
  check(AlarmPolicy.showOverlay("done",false,true,false,true),"handled card stays after done");
  check(AlarmPolicy.showOverlay("snoozed",false,true,false,true),"handled card stays after snooze");
  check(!AlarmPolicy.showOverlay("ringing",true,false,false,true),"missing overlay permission");
  check(!AlarmPolicy.showOverlay("ringing",true,true,true,true),"locked device uses native alarm");
  check(!AlarmPolicy.showOverlay("done",false,true,false,false),"screen off");
  check(!AlarmPolicy.showOverlay("cancelled",false,true,false,true),"explicit dismissal");
  check(!AlarmPolicy.showOverlay("ringing",false,true,false,true),"non-reminder");
  check(AlarmAudioPolicy.mayClaim(due,due,"pending"),"fresh alarm may play once");
  check(!AlarmAudioPolicy.mayClaim(due,due,"playing"),"process restart cannot replay a claimed alarm");
  check(!AlarmAudioPolicy.mayClaim(due,due,"silent"),"muted or timed out cannot replay");
  check(!AlarmAudioPolicy.mayClaim(due,due-1,"pending"),"stale due timestamp cannot claim current sound");
  check(!AlarmAudioPolicy.mayClaim(due,-1,""),"legacy unacknowledged rows recover silently");
  check(!AlarmAudioPolicy.expired(11999,false),"brief invisible alarm");
  check(AlarmAudioPolicy.expired(12000,false),"invisible safety cutoff");
  check(!AlarmAudioPolicy.expired(119999,true),"visible alarm still sounds");
  check(AlarmAudioPolicy.expired(120000,true),"hard cutoff even if UI claims visibility");
  check(AlarmAudioPolicy.expired(120000,false),"hard cutoff without controls");
  check(AlarmPolicy.quietBlocks(true,due,0),"global mute denies current alarms");
  check(AlarmPolicy.quietBlocks(true,now+600000,0),"global mute denies future scheduling");
  check(AlarmPolicy.quietBlocks(false,now,now),"cutoff inclusive, no release backlog");
  check(AlarmPolicy.quietBlocks(false,now-1,now),"no overdue replay after mute released");
  check(!AlarmPolicy.quietBlocks(false,now+1,now),"future alarm may resume");
  check(!AlarmPolicy.quietBlocks(false,due,0),"normal alarm behavior before any mute");
  check(!AlarmPolicy.acceptableDelivery("muted",due,due,true,false,now),"muted state cannot be retried");
  check(!AlarmPolicy.recover("muted",due,now,false),"muted row cannot be recovered");
  System.out.println("Alarm delivery, floating presentation, bounded playback and global quiet policy: all checks passed");
 }
 private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
}
