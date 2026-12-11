const test=require('node:test'),assert=require('node:assert/strict'),P=require('../app/src/main/assets/parser.js'),Q=require('../app/src/main/assets/quick-save.js');
test('repair explicit weekday context, preserve title and details',()=>{
 for(const [bad,good] of [['ראשן','ראשון'],['שניי','שני'],['שלשי','שלישי'],['רבעי','רביעי'],['חמשי','חמישי'],['ששי','שישי'],['שבתת','שבת']])assert.equal(P.correctWeekdays('ביום '+bad+' בשעה 10').text,'ביום '+good+' בשעה 10');
 assert.equal(P.correctWeekdays('להתקשר לשני הילדים').text,'להתקשר לשני הילדים');
 assert.equal(P.correctWeekdays('ביום שלשי | פירוט: ביום ראשן').text,'ביום שלישי | פירוט: ביום ראשן');
 const r=Q.recognize('תזכיר לי ביום שלשי הבא בשעה 10 להתקשר לאבי',new Date(2026,11,11,8));assert.ok(r?.items?.length);
});
