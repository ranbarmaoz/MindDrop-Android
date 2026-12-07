package com.minddrop.reminder;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class QuietReminderReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  try{QuietReminder.receive(c,i);}catch(RuntimeException ignored){}
 }
}
