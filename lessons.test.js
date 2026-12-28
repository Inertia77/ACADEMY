const assert=require('node:assert/strict')
const {day,due,change,valid}=require('./lessons.js')
const legacy={lesson:'demo',track:'学科',finished:true}
assert(valid([legacy]))
assert(!valid([{...legacy,events:[null]}]))
assert.equal(due(legacy),null)
const t=Date.parse('2026-12-31T14:59:59Z')
assert.equal(day(t+1000),'2027-01-01')
assert.equal(due(change(legacy,'开始复习',t)),'2027-01-01')
let r=change(legacy,'完成',t)
let time=t
for(const days of [1,3,7,14,30,30]){
  time+=days*86400000
  assert.equal(due(r),day(time))
  r=change(r,'复习',time)
}
r=change(r,'恢复',time)
assert.equal(due(r),null)
assert.equal(due(change(r,'完成',time)),day(time+86400000))
assert.equal(r.events.length,8)
assert.equal(legacy.events,undefined)
