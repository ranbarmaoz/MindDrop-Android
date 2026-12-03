package com.minddrop.reminder;
/**
 * Independent, bounded sound budget. A particular due time is claimed BEFORE the
 * player is started; a crash/retry cannot silently claim it a second time.
 */
final class AlarmAudioPolicy {
 static final long HARD_LIMIT=120_000L, INVISIBLE_LIMIT=12_000L;
 static final String PENDING="pending", PLAYING="playing", SILENT="silent";
 static String state(long due,long markedDue,String saved){
  if(due!=markedDue)return SILENT; // Pre-upgrade ringing rows must never resurrect sound.
  return PENDING.equals(saved)||PLAYING.equals(saved)?saved:SILENT;
 }
 static boolean mayClaim(long due,long markedDue,String saved){return PENDING.equals(state(due,markedDue,saved));}
 static boolean expired(long elapsed,boolean visible){return elapsed>=HARD_LIMIT||(!visible&&elapsed>=INVISIBLE_LIMIT);}
 static boolean audible(String state){return PENDING.equals(state)||PLAYING.equals(state);}
}
