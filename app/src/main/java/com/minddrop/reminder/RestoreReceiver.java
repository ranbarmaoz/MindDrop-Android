package com.minddrop.reminder;
import android.content.*;
public class RestoreReceiver extends BroadcastReceiver{
 @Override public void onReceive(Context c,Intent i){if("android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(i.getAction()))AlarmScheduler.reconcilePermissions(c);else AlarmScheduler.restore(c);QuietReminder.reconcile(c);}
}
