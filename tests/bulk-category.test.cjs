const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../app/src/main');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('bulk move is scope-checked, validates every task before mutation, and commits once without scheduling alarms',()=>{
 const src=read('java/com/minddrop/reminder/TaskStore.java');
 const apply=src.slice(src.indexOf('private static JSONArray applyCategoryMoves'),src.indexOf('static synchronized JSONObject deleteCategory'));
 assert.match(apply,/requireScope\(c,owner\)/);
 assert.match(apply,/changes.containsKey\(id\)/);
 assert.match(apply,/!available.has\(from\)\|\|!available.has\(to\)/);
 assert.match(apply,/!from.equals\(task.optString\("category"\)\)/);
 assert.match(apply,/undo&&task.optLong\("updatedAt",-1\)!=item.getLong\("expectedUpdatedAt"\)/);
 assert.match(apply,/changes.put\(id,item\);[\s\S]*?for\(Map.Entry[\s\S]*?change\(t,"category"/);
 assert.equal((apply.match(/commit\(c,owner,stored,revisions\)/g)||[]).length,1);
 assert.doesNotMatch(apply,/AlarmScheduler|AlarmService|TaskStore.put\(/);
 assert.deepEqual([...apply.matchAll(/change\(t,"([^"]+)"/g)].map(m=>m[1]),['category','updatedAt']);
 assert.match(apply,/change\(revisions,id,UUID.randomUUID\(\).toString\(\)\)/);
});
test('bulk undo uses a native expiring token and exact scope',()=>{
 const main=read('java/com/minddrop/reminder/MainActivity.java');
 assert.match(main,/bulkUndoToken=UUID.randomUUID\(\).toString\(\)/);
 assert.match(main,/bulkUndoUntil=SystemClock.elapsedRealtime\(\)\+300000L/);
 assert.match(main,/!Objects.equals\(bulkUndoToken,token\)/);
 assert.match(main,/!Objects.equals\(bulkUndoScope,who\)/);
 assert.match(main,/TaskStore.undoTaskCategories\(MainActivity.this,who,bulkUndoPlan\)/);
 assert.match(main,/bulkUndoPlan=null;bulkUndoToken=null/);
 const js=read('assets/app.js');
 assert.match(js,/bulkClearUndo\(\);bulkState=null/);
 assert.match(js,/bulkDialog","accountDialog"/);
});
test('wordmark preserves both d letters and is isolated LTR',()=>{
 const html=read('assets/index.html'),css=read('assets/style.css');
 assert.match(html,/class="brand-wordmark" dir="ltr" aria-label="MindDrop">mind<span class="brand-d">D<\/span>rop/);
 assert.match(css,/\.brand strong\.brand-wordmark\{direction:ltr;unicode-bidi:isolate/);
});
