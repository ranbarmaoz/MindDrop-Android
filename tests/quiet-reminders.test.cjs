const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../app/src/main');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const java=f=>read('java/com/minddrop/reminder/'+f+'.java');
test('quiet check-ins have exactly three relative hour checkpoints, with no catch-up flood or auto-resume',()=>{
 const policy=java('AlarmPolicy'),q=java('QuietReminder');
 assert.match(policy,/HOUR=3600000L/);
 assert.match(policy,/LAST=3/);
 assert.match(policy,/Math.min\(LAST,\(now-start\)\/HOUR\)/);
 assert.match(q,/due>delivered[\s\S]*?putInt\(DELIVERED,due\)\.commit\(\)[\s\S]*?notifyCheck\(c,session,due\)/);
 assert.match(q,/if\(next>QuietReminderPolicy.LAST\)\{cancelAlarm\(c\);return;\}/);
 assert.match(q,/if\(!AlarmMute.isMuted\(c\)\)\{cancelAlarm\(c\);cancelNotification\(c\);return;\}/);
 assert.match(q,/if\(RESUME.equals\(action\)\)\{AlarmMute.set\(c,false\);\}/);
 assert.match(q,/else if\(KEEP.equals\(action\)\)\{cancelNotification\(c\);reconcile\(c\);\}/);
 assert.equal((q.match(/AlarmMute\.set\(c,false\)/g)||[]).length,1);
 assert.match(q,/QuietReminderPolicy.actionable/);
 assert.match(q,/setExactAndAllowWhileIdle/);assert.match(q,/setAndAllowWhileIdle/);
});
test('quiet check-ins are silent, device-local and independent of task-alarm cleanup',()=>{
 const q=java('QuietReminder'),service=java('AlarmService'),mute=java('AlarmMute'),manifest=read('AndroidManifest.xml');
 assert.match(q,/IMPORTANCE_LOW/);assert.match(q,/setSound\(null,null\)/);assert.match(q,/enableVibration\(false\)/);
 assert.match(q,/areNotificationsEnabled\(\)/);
 assert.doesNotMatch(q,/startForegroundService|setFullScreenIntent|TaskStore\.put\(/);
 assert.match(manifest,/android:name="\.QuietReminderReceiver" android:exported="false"/);
 assert.match(mute,/if\(muted\)QuietReminder.begin/);
 assert.match(mute,/QuietReminder.clear\(e\)/);
 assert.match(mute,/QuietReminder.reconcile\(c\)/);
 assert.match(java('RestoreReceiver'),/QuietReminder.reconcile\(c\)/);
 assert.match(java('MainActivity'),/onResume\(\)[\s\S]*?QuietReminder.reconcile\(this\)/);
 assert.doesNotMatch(service,/manager.cancelAll\(\)/);
 assert.match(manifest,/android:label="mindDrop"/);
 assert.match(read('assets/index.html'),/mind<span class="brand-d">D<\/span>rop/);
});

test('continuous quiet never cancels scheduled, retained or visible reminders',()=>{
 const scheduler=java('AlarmScheduler'),receiver=java('AlarmReceiver'),service=java('AlarmService'),mute=java('AlarmMute'),overlay=java('AlarmOverlay'),activity=java('AlarmActivity'),main=java('MainActivity'),app=read('assets/app.js');
 assert.doesNotMatch(scheduler,/AlarmMute\.blocks|markMuted\(/);
 assert.doesNotMatch(receiver,/AlarmMute\.blocks|markMuted\(/);
 assert.match(receiver,/initialAudio\(AlarmMute.suppressSound\(c,due\)\)/);
 assert.match(receiver,/startForegroundService/);
 assert.match(service,/!AlarmMute.suppressSound\(this,due\)&&AlarmAudioPolicy.mayClaim/);
 assert.match(service,/SILENT_ALARM_CHANNEL,"תזכורות משימות ללא צליל",NotificationManager.IMPORTANCE_HIGH/);
 assert.match(service,/silentAlarm.setSound\(null,null\);silentAlarm.enableVibration\(false\)/);
 assert.match(service,/b.setFullScreenIntent\(pi,true\)/);
 assert.doesNotMatch(mute,/OverlayStore.clear|haltForMute/);
 assert.doesNotMatch(overlay,/if\(AlarmMute.isMuted\(app\)\)\{clear/);
 assert.doesNotMatch(activity,/if\(AlarmMute.isMuted\(this\)\)\{visible=false/);
 assert.doesNotMatch(main,/AlarmMute.isMuted\(MainActivity.this\)\?Collections.emptyList/);
 assert.doesNotMatch(app,/if\(globalMuted\|\|!card/);
 assert.match(app,/השתק רק עכשיו/);assert.match(app,/מצב שקט מתמשך/);
 assert.match(scheduler,/if\("muted".equals\(state\)\)\{if\(due>now\)schedule/);
});
test('action feedback is three seconds even when undo is available',()=>{
 const app=read('assets/app.js');
 assert.match(app,/feedbackTimer=setTimeout\(\(\)=>panel.classList.add\("hidden"\),3000\)/);
});
