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
  check(AlarmPolicy.quietAudio(true,due,0),"global mute silences current alarm audio");
  check(AlarmPolicy.quietAudio(true,now+600000,0),"global mute silences future alarm audio");
  check(AlarmPolicy.quietAudio(false,now,now),"cutoff inclusive, no release backlog");
  check(AlarmPolicy.quietAudio(false,now-1,now),"no overdue replay after mute released");
  check(!AlarmPolicy.quietAudio(false,now+1,now),"future alarm may resume");
  check(!AlarmPolicy.quietAudio(false,due,0),"normal alarm behavior before any mute");
  check(AlarmPolicy.acceptableDelivery("scheduled",due,due,false,false,now),"delivery allowed regardless of quiet audio");
  check(AlarmAudioPolicy.SILENT.equals(AlarmPolicy.initialAudio(true)),"new muted occurrence is visual only");
  check(AlarmAudioPolicy.PENDING.equals(AlarmPolicy.initialAudio(false)),"future unmuted occurrence plays");
  check(!AlarmAudioPolicy.mayClaim(due,due,AlarmPolicy.initialAudio(true)),"unmute cannot revive silenced audio");
  check(!AlarmPolicy.acceptableDelivery("muted",due,due,true,false,now),"muted state cannot be retried");
  check(!AlarmPolicy.recover("muted",due,now,false),"muted row cannot be recovered");
  java.util.Calendar date=java.util.Calendar.getInstance();date.clear();date.set(2026,java.util.Calendar.JANUARY,31,12,30,0);long base=date.getTimeInMillis();
  check(AlarmDelay.relative(base,3,1)-base==10800000L,"custom relative hours");
  date.setTimeInMillis(AlarmDelay.relative(base,1,4));check(date.get(java.util.Calendar.MONTH)==java.util.Calendar.FEBRUARY&&date.get(java.util.Calendar.DAY_OF_MONTH)==28&&date.get(java.util.Calendar.HOUR_OF_DAY)==12,"month end is clipped");
  date.setTimeInMillis(AlarmDelay.relative(base,1,5));check(date.get(java.util.Calendar.YEAR)==2027&&date.get(java.util.Calendar.MONTH)==java.util.Calendar.JANUARY&&date.get(java.util.Calendar.DAY_OF_MONTH)==31,"custom year");
  date.setTimeInMillis(AlarmDelay.relative(base,2,3));check(date.get(java.util.Calendar.MONTH)==java.util.Calendar.FEBRUARY&&date.get(java.util.Calendar.DAY_OF_MONTH)==14,"custom weeks");
  for(int n:new int[]{0,-1,10000}){boolean rejected=false;try{AlarmDelay.relative(base,n,1);}catch(IllegalArgumentException e){rejected=true;}check(rejected,"invalid custom delay rejected");}
  date.clear();date.set(2027,java.util.Calendar.JANUARY,31,15,45,0);
  check(AlarmDelay.absolute(base,"31.01.2027","15:45")==date.getTimeInMillis(),"exact future date");
  for(String[] invalid:new String[][]{{"31.02.2027","15:45"},{"31.01.2027","24:00"},{"30.01.2026","15:45"},{"31.01.2027","5:00"},{"31.01.2027","15:45x"},{"","15:45"}}){boolean rejected=false;try{AlarmDelay.absolute(base,invalid[0],invalid[1]);}catch(IllegalArgumentException e){rejected=true;}check(rejected,"strict invalid/past date "+invalid[0]+" "+invalid[1]);}
  long quietStart=1700000000000L,hour=QuietReminderPolicy.HOUR;
  check(QuietReminderPolicy.due(quietStart,quietStart+hour-1)==0,"not early");
  check(QuietReminderPolicy.due(quietStart,quietStart+hour)==1,"hour one");
  check(QuietReminderPolicy.due(quietStart,quietStart+2*hour)==2,"hour two");
  check(QuietReminderPolicy.due(quietStart,quietStart+3*hour)==3,"hour three");
  check(QuietReminderPolicy.due(quietStart,quietStart+100*hour)==3,"no fourth notification");
  check(QuietReminderPolicy.due(quietStart,quietStart-1)==0,"clock moved backward");
  check(QuietReminderPolicy.next(0)==1&&QuietReminderPolicy.next(1)==2&&QuietReminderPolicy.next(2)==3&&QuietReminderPolicy.next(3)>3,"one scheduled checkpoint per step");
  check(QuietReminderPolicy.at(quietStart,1)==quietStart+hour&&QuietReminderPolicy.at(quietStart,2)==quietStart+2*hour&&QuietReminderPolicy.at(quietStart,3)==quietStart+3*hour,"all relative to mute, not prior delivery");
  check(QuietReminderPolicy.at(quietStart,4)==Long.MAX_VALUE,"no fourth scheduling");
  check(!QuietReminderPolicy.matches(false,"a","a"),"unmuted state blocks stale delivery");
  check(!QuietReminderPolicy.matches(true,"b","a"),"old session blocked");
  check(!QuietReminderPolicy.actionable(true,"a","a",2,1),"old action blocked");
  check(QuietReminderPolicy.actionable(true,"a","a",3,3),"current last action allowed");
  System.out.println("Alarm delivery, floating presentation, bounded playback and global quiet policy: all checks passed");
 }
 private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
}
