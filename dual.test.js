const assert=require('node:assert/strict')
const {verify,current}=require('./dual.js')
const codes=Array.from({length:29},(_,i)=>'X'+String.fromCharCode(65+Math.floor(i/26),65+i%26))
const subjects=Object.fromEntries(codes.map(c=>[c,{url:'https://app.notion.com/',drive:'https://drive.google.com/',lessons:[]}]))
const tracks=['LANGUAGE','KNOWLEDGE'].map((id,i)=>({id,history:[],codes:Array.from({length:i?200:40},(_,n)=>codes[i?10+n%19:n%10])}))
const data={date:'2026-01-01',subjects,tracks}
verify(data)
const [a,b]=tracks
for(let idx=0;idx<40;idx++){
  a.history.push({idx,k:a.id,code:current(a)})
  verify(data)
  assert.equal(current(b),codes[10])
}
assert.equal(current(a),codes[0])
a.history[0].code='ZZ'
assert.throws(()=>verify(data))
a.history=[]
subjects[codes[0]].chat='javascript:void(0)'
assert.throws(()=>verify(data))
const {studySlot}=require('./dual.js')
const track={codes:['AA','BB'],history:[{d:'2026-01-01'}]}
assert.deepEqual(studySlot(track,Date.parse('2026-01-02T03:59:59+09:00')),{day:'2026-01-01',done:true,ordinal:0,code:'AA'})
assert.deepEqual(studySlot(track,Date.parse('2026-01-02T04:00:00+09:00')),{day:'2026-01-02',done:false,ordinal:1,code:'BB'})
assert.equal(studySlot(track,Date.parse('2026-01-05T04:00:00+09:00')).code,'BB')
