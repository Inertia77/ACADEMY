'use strict'
function indexEntries(profile,research,works,experiments){
  const rows=[]
  function put(type,title,parent,body='',links=[]){
    const urls=new Map()
    for(const [label,raw] of links){
      try{
        const url=new URL(raw)
        if(url.protocol==='https:'&&!url.username&&!url.password)urls.set(url.href,label)
      }catch{}
    }
    rows.push({type,title,parent,body,urls})
  }
  for(const [code,s] of Object.entries(profile?.subjects||{})){
    const parent=s.group+' · '+code+' '+s.name
    put('学科',s.name+' · '+code,parent,s.note,[['知识档案',s.url],['专业大纲',s.drive],['授课 Chat',s.chat]])
    for(const l of s.lessons)put('课程',l.title,parent,'',[['打开课程',l.url]])
  }
  function resources(text){
    return text.split('\n').map(line=>[line.trim(),line.trim()])
  }
  for(const r of research){
    const children=works.filter(w=>w.research_id===r.id)
    put('研究',r.title,r.phase,[r.question,r.next_step,r.sources,r.findings,...children.map(x=>'关联作品　'+x.title)].filter(Boolean).join('\n'),
      [['研究 Chat',r.chat],...resources(r.sources+'\n'+r.findings)])
  }
  for(const w of works){
    const source=research.find(r=>r.id===w.research_id)
    put('作品',w.title,[w.kind,w.phase,source?.title].filter(Boolean).join(' · '),
      [w.brief,w.next_step,w.resources,w.outcome].filter(Boolean).join('\n'),resources(w.resources+'\n'+w.outcome))
  }
  for(const x of experiments)put('实验',x.title,x.phase,[x.checkpoint,x.next_step].filter(Boolean).join('\n'))
  return rows
}
function searchText(value){
  return value.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g,'-')
}
function indexMatch(row,type,q){
  if(type!=='全部'&&row.type!==type)return false
  const query=searchText(q).trim()
  if(!query)return true
  const text=searchText([row.title,row.parent,row.body,...row.urls.keys()].join(' '))
  if(row.type==='课程'){
    const id=searchText(row.title).match(/(?:^|\|)\s*([a-z]{2,6})\s*[| -]\s*(l\d{3,5}[a-z]?)(?![a-z0-9])/)
    if(id){
      const key=id[1]+id[2]
      const terms=query.replace(/(^|\s)([a-z]{2,6})(?:\s*[|-]\s*|\s*)(l\d{3,5}[a-z]?)(?=\s|$)/g,'$1$2$3').split(/\s+/)
      return terms.every(word=>/^[a-z]{2,6}l\d{3,5}[a-z]?$/.test(word)?word===key:text.includes(word))
    }
  }
  return query.split(/\s+/).every(word=>text.includes(word))
}
if(typeof module!=='undefined')module.exports={indexEntries,indexMatch,notionId}
async function mountIndex(ui,map){
  const {root,api,add,button,link,active}=ui
  root.replaceChildren()
  add(root,'p','正在读取个人目录…')
  const results=await Promise.allSettled([
    api('/rest/v1/rpc/academy_tracks',{}),
    api('/rest/v1/academy_research?select=id,title,phase,question,next_step,chat,sources,findings&order=title'),
    api('/rest/v1/academy_works?select=id,title,phase,kind,research_id,brief,next_step,resources,outcome&order=title'),
    api('/rest/v1/academy_experiments?select=title,phase,checkpoint,next_step&order=title')
  ])
  if(!active())return
  root.replaceChildren()
  const missing=[]
  const [profile,topics,works,labs]=results.map((r,i)=>{
    if(r.status==='fulfilled'&&r.value)return r.value
    missing.push(['双轨学习','研究','作品','实验'][i])
    return i?[]:null
  })
  if(missing.length){
    add(root,'p','未读取到 '+missing.join('、')+'，以下仅展示已载入内容。')
    button(root,'重试',()=>mountIndex(ui,map))
  }
  const rows=indexEntries(profile,topics,works,labs)
  const subjects=rows.filter(r=>r.type==='学科')
  const lessons=rows.filter(r=>r.type==='课程')
  const groupNames=new Set(Object.values(profile?.subjects||{}).map(s=>s.group))
  const bar=add(root,'div')
  bar.className='bar'
  add(bar,'strong',map?'ATLAS　 /　 '+groupNames.size+' 个学科群':'LIBRARY　 /　 '+rows.length+' 条记录')
  button(bar,'刷新索引',()=>mountIndex(ui,map))
  add(root,'p',subjects.length+' 门学科 · '+lessons.length+' 课 · '+topics.length+' 项研究 · '+works.length+' 件作品 · '+labs.length+' 项实验')
  add(root,'small','基础快照（含后续补录）　'+(profile?.archiveDate||'暂无')+'　·　仅检索已收录内容')
  if(!map&&profile)lessonEntry(ui,profile)
  const input=add(root,'input')
  input.type='search'
  input.placeholder='输入学科、课号、课题或关键词'
  input.setAttribute('aria-label','搜索个人目录')
  const select=add(root,'select')
  select.setAttribute('aria-label','资料类型')
  select.hidden=map
  for(const type of ['全部','学科','课程','研究','作品','实验'])select.add(new Option(type,type))
  const list=add(root,'div')
  list.className='indexList'
  function branch(parent,title,open=false){
    const box=add(parent,'details')
    box.className='branch'
    box.open=open
    add(box,'summary',title)
    return box
  }
  function show(parent,row,open=false){
    const box=branch(parent,row.title,open)
    add(box,'small',row.type+'　'+row.parent)
    for(const [url,label] of row.urls)link(box,url,label+' ↗')
    if(row.body)add(box,'p',row.body)
    return box
  }
  function render(){
    list.replaceChildren()
    const q=input.value.trim()
    const matches=rows.filter(r=>indexMatch(r,map?'全部':select.value,q))
    add(list,'small',matches.length?'匹配 '+matches.length+' 条':'没有匹配项，试试其他关键词。')
    if(!map){for(const r of matches)show(list,r,!!q&&matches.length===1&&r.type==='课程');return}
    for(const group of groupNames){
      const nodes=subjects.filter(s=>s.parent.startsWith(group+' · ')&&(matches.includes(s)||matches.some(l=>l.type==='课程'&&l.parent===s.parent)))
      if(!nodes.length)continue
      const b=branch(list,group+'　'+nodes.length+' 门',!!q)
      for(const s of nodes){
        const children=lessons.filter(l=>l.parent===s.parent&&(!q||matches.includes(l)))
        const box=show(b,s,!!q)
        for(const child of children)for(const url of child.urls.keys())link(box,url,child.title+' ↗')
      }
    }
    const found=topics.filter(t=>matches.some(r=>r.type==='研究'&&r.title===t.title)||works.some(w=>w.research_id===t.id&&matches.some(r=>r.type==='作品'&&r.title===w.title)))
    if(found.length){
      const b=branch(list,'开放研究与关联作品',!!q)
      for(const t of found){
        const box=show(b,rows.find(r=>r.type==='研究'&&r.title===t.title),!!q)
        for(const w of works.filter(x=>x.research_id===t.id))show(box,rows.find(r=>r.type==='作品'&&r.title===w.title))
      }
    }
    for(const r of matches){
      if(r.type==='实验'||(r.type==='作品'&&!topics.some(t=>works.some(w=>w.title===r.title&&w.research_id===t.id))))show(list,r)
    }
  }
  input.oninput=select.onchange=render
  render()
}

function notionId(raw){
  try{
    const u=new URL(raw)
    if(!['https://app.notion.com','https://www.notion.so','https://notion.so'].includes(u.origin)||u.username||u.password)return null
    return u.pathname.replaceAll('-','').match(/([a-f0-9]{32})\/?$/i)?.[1].toLowerCase()||null
  }catch{return null}
}
function lessonEntry(ui,profile){
  const {root,api,add,active}=ui
  const area=add(root,'details')
  add(area,'summary','补录 Notion 新课')
  const form=add(area,'form')
  form.method='dialog'
  const field=(label,tag='input')=>add(add(form,'label',label),tag)
  const subject=field('学科','select')
  for(const [code,s] of Object.entries(profile.subjects))subject.add(new Option(code+' · '+s.name,code))
  const date=field('课程日期')
  date.type='date'
  date.value=date.max=profile.date
  const code=field('课次（如 L009 或 L002B）')
  code.pattern='L[0-9]{3,5}[A-Z]?'
  const title=field('课名')
  title.maxLength=160
  const page=field('Notion 课程页面链接')
  page.type='url'
  for(const input of [date,code,title,page])input.required=true
  add(form,'p','请先在 Notion 归档。补录只追加索引，不能验证页面内容，也不会改变学习进度。')
  const save=add(form,'button','追加课程索引')
  const message=add(form,'p')
  message.setAttribute('role','status')
  form.onsubmit=async e=>{
    e.preventDefault()
    if(save.disabled||!active())return
    const id=notionId(page.value)
    if(!id||!title.value.trim()){message.textContent='请核对课名及 Notion 页面链接。';return}
    const name=[date.value,subject.value,code.value,title.value.trim()].join('｜')
    save.disabled=true
    try{
      const added=await api('/rest/v1/rpc/academy_append_lesson',{p_code:subject.value,p_title:name,p_page:id})
      if(!active())return
      if(!added){message.textContent='页面或课次已收录，保留原记录。';return}
      const check=await api('/rest/v1/rpc/academy_tracks',{})
      if(!check.subjects[subject.value].lessons.some(l=>l.title===name&&notionId(l.url)===id))throw Error()
      message.textContent='已回读确认。点击刷新索引查看，双轨首页请刷新进度。'
      form.reset()
    }catch{message.textContent='未确认写入，请刷新核对。仅支持追加最新课程。'}
    finally{save.disabled=false}
  }
}
