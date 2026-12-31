const assert=require('node:assert/strict')
const test=require('node:test')
const {indexEntries,indexMatch}=require('./atlas.js')
const profile={subjects:{XX:{name:'示例',group:'基础',url:'https://example.org',drive:'javascript:void(0)',lessons:[{title:'XX｜L002｜测试',url:'https://example.org/2'}]}}}
const topics=[{id:'a',title:'课题甲',sources:'https://example.org/a',phase:'研究中'}]
const works=[{title:'图解乙',research_id:'a',kind:'图解'}]
test('cross-module lookup, HTTPS and source relationships',()=>{
  const rows=indexEntries(profile,topics,works,[])
  assert.equal(rows.length,4)
  assert.equal(rows[0].urls.size,1)
  assert(indexMatch(rows[1],'课程','示例 l002'))
  assert(!indexMatch(rows[1],'研究','示例'))
  assert(indexMatch(rows[2],'研究','图解乙'))
  assert(indexMatch(rows[3],'作品','课题甲'))
  assert.equal(indexEntries(null,[],works,[]).length,1)
})
test('partial outage preserves other results and stale loads cannot redraw',async()=>{
  const ctx={URL,Option:class{},document:{}}
  require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/atlas.js','utf8'),ctx)
  const labels=[]
  class Node {value='';add(){}setAttribute(){}replaceChildren(){}}
  const ui={root:new Node(),active:()=>true,api:async p=>{
    if(p.includes('experiments'))throw Error()
    return p.includes('tracks')?profile:p.includes('academy_research?')?topics:works
  },add:(p,t,label)=>{if(label)labels.push(label);return new Node()},button(){},link(){}}
  await ctx.mountIndex(ui,true)
  assert(labels.some(x=>x.includes('未读取到 实验')))
  assert(labels.includes('图解乙'))
  const n=labels.length
  await ctx.mountIndex({...ui,active:()=>false},false)
  assert.equal(labels.length,n+1)
})
test('lesson URL handling',()=>{
  const {notionId}=require('./atlas.js')
  const id='a'.repeat(32)
  assert.equal(notionId('https://www.notion.so/title-'+id+'?pvs=4'),id)
  assert.equal(notionId('https://app.notion.com.evil.example/p/'+id),null)
})
test('course aliases keep subject, suffix and original links intact',()=>{
  const lesson={...indexEntries(profile,[],[],[])[1],title:'2025-01-01｜XX｜L002B｜测试'}
  for(const q of [lesson.title,'XX-L002B','xxl002b','ＸＸ－Ｌ００２Ｂ','XX L002B 测试','XX｜L002B','XX‑L002B']){
    assert(indexMatch(lesson,'课程',q),q)
  }
  for(const q of ['XX-L002','YY-L002B','XX-L002C'])assert(!indexMatch(lesson,'全部',q),q)
  assert(!indexMatch(lesson,'研究','XX-L002B'))
  assert(indexMatch(lesson,'全部','示例 测试'))
  assert(lesson.urls.has('https://example.org/2'))
})
