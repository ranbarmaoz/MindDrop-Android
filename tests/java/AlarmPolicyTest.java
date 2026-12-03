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
  System.out.println("Alarm policy: 24 checks passed");
 }
 private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
}
