const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../app/src/main');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('alarm tone resources are finite local uncompressed PCM wave clips',()=>{
 const samples=['bells','pulse','rise'].map(t=>fs.readFileSync(path.join(root,'res/raw/alarm_'+t+'.wav')));
 for(const b of samples){
  assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');
  assert.equal(b.readUInt16LE(20),1);
  const seconds=b.readUInt32LE(40)/b.readUInt32LE(28);assert.ok(seconds>1&&seconds<3);
 }
 assert.notDeepEqual(samples[0],samples[1]);assert.notDeepEqual(samples[1],samples[2]);
});
test('alarm audio uses one selected local tone and preserves the safety watchdog',()=>{
 const tone=read('java/com/minddrop/reminder/AlarmTone.java'),service=read('java/com/minddrop/reminder/AlarmService.java'),mute=read('java/com/minddrop/reminder/AlarmMute.java'),main=read('java/com/minddrop/reminder/MainActivity.java');
 assert.match(tone,/AlarmMute.isMuted\(c\)\|\|!TaskStore.ringing\(c\).isEmpty\(\)/);
 assert.match(tone,/setLooping\(false\)/);assert.match(tone,/handler.postDelayed\(timeout,3000\)/);
 assert.match(service,/AlarmTone.stopPreview\(\);[\s\S]*?player=AlarmTone.alarmPlayer\(this\)/);
 assert.match(service,/AlarmAudioPolicy.expired/);assert.match(mute,/AlarmTone.stopPreview\(\)/);
 assert.match(main,/onPause\(\)\{foreground=false;AlarmTone.stopPreview\(\)/);
});
