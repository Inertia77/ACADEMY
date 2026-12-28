const assert=require('node:assert/strict')
const {workWrite,workMatches}=require('./atelier.js')
const row={id:'demo',revision:3,phase:'制作中',title:'Demo',kind:'图解'}
assert(workMatches(row,'在手项目','demo'))
assert(!workMatches({...row,phase:'已完成'},'在手项目',''))
assert(workMatches({...row,phase:'已归档'},'已归档','图解'))
assert(!workMatches(row,'全部','other'))
assert.equal(workWrite({},row)[2],'POST')
assert.deepEqual(workWrite(row,{phase:'已归档'}),['/rest/v1/academy_works?id=eq.demo&revision=eq.3',{phase:'已归档'},'PATCH',true])
