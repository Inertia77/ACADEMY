const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const test=require('node:test')
test('login, read, submit feedback and clear account view',async()=>{
  const fields=[{value:'a@example.org'},{value:'demo'},{}]
  const controls={login:{elements:fields,reset(){}},status:{},session:{},sync:{},logout:{}}
  const paths=[]
  let view,feedback
  const context={crypto:require('node:crypto'),
    document:{getElementById:id=>controls[id]},window:{addEventListener(){}},
    setTimeout:()=>0,clearTimeout(){},AbortSignal,Option:class{},
    fetch:async(url,options)=>{
      const path=new URL(url).pathname
      paths.push(path)
      if(paths.length>1)assert.equal(options.headers.Authorization,'Bearer test')
      const body=[{access_token:'test',refresh_token:'fixture',expires_in:60},{tracks:[]},[]][paths.length-1]
      return {ok:true,status:body?200:201,json:async()=>body}
    }
  }
  vm.runInNewContext(fs.readFileSync(__dirname+'/cloud.js','utf8'),context)
  context.connectAcademy((d,f)=>{view=d;feedback=f},d=>assert(d.tracks))
  const event={preventDefault(){}}
  await controls.login.onsubmit(event)
  assert(view)
  const nodes={}
  feedback({},'QA',(_,tag)=>nodes[tag]={add(){},replaceChildren(){},reset(){}})
  nodes.input.value='QA'
  nodes.select.value='学习反馈'
  nodes.textarea.value='test'
  await nodes.form.onsubmit(event)
  assert.equal(paths.at(-1),'/rest/v1/academy_evidence')
  assert.equal(nodes.button.disabled,false)
  controls.logout.onclick()
  assert.equal(view,null)
})
