'use strict'
function verify(profile){
  const {date,tracks,subjects}=profile
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||tracks.length!==2)throw Error()
  const used=new Set()
  const tPaused=i=>tracks[i].paused===true
  tracks.forEach(({id,codes,history},i)=>{
    if(tPaused(i)||id!==['LANGUAGE','KNOWLEDGE'][i]||codes.length!==[40,200][i]||
      !Array.isArray(history)||history.some((h,n)=>h.idx!==n||h.code!==codes[n%codes.length]||h.k!==id))throw Error()
    for(const code of codes){
      if(!/^[A-Z]{2,6}$/.test(code))throw Error()
      used.add(code)
      const s=subjects[code]
      for(const link of [s.url,s.drive,...(s.chat?[s.chat]:[]),...s.lessons.map(l=>l.url)]){
        if(!['https://app.notion.com','https://www.notion.so','https://drive.google.com','https://docs.google.com','https://chatgpt.com'].includes(new URL(link).origin))throw Error()
      }
    }
  })
  if(used.size!==29)throw Error()
  return profile
}
function studySlot(t,now=Date.now()){
  const day=new Date(now+5*3600000).toISOString().slice(0,10)
  const done=t.history.at(-1)?.d===day
  const ordinal=t.history.length-Number(done)
  return {day,done,ordinal,code:t.codes[ordinal%t.codes.length]}
}
function current(t){return t.codes[t.history.length%t.codes.length]}
if(typeof module!=='undefined')module.exports={verify,current,studySlot}
else mountDual()
function mountDual(){
  const root=document.querySelector('#dual')
  function add(parent,tag,label=''){
    const node=document.createElement(tag)
    node.textContent=label
    parent.append(node)
    return node
  }
  function link(parent,label,url){
    const a=add(parent,'a',label)
    a.href=url
    a.target='_blank'
    a.rel='noopener noreferrer'
  }
  function panel(parent){
    const box=add(parent,'div')
    box.className='panel'
    return box
  }
  function draw(data,cloud=null){
    root.replaceChildren()
    if(data){
      add(root,'p',cloud?studySlot(data.tracks[0]).day+' · 每日 04:00 JST 换日。完成后保留当天课程，次日推进。':data.date+' · 只读快照')
      if(cloud)add(root,"p","执行进度来自本次查询。课程索引与教学提示为 "+(data.archiveDate||"暂无")+" 的存档，最新反馈请查知识档案。")
      const grid=add(root,'div');root.prepend(grid)
      grid.className='tracks'
      function subject(box,code){
        const s=data.subjects[code]
        const t=data.tracks.find(track=>track.codes.includes(code))
        const weight=t.codes.filter(c=>c===code).length*100/t.codes.length
        if(box.tagName!=='DETAILS')add(box,'h2',s.name+' · '+code)
        add(box,'small',s.group+'　轮换权重 '+weight+'%')
        const last=s.lessons.at(-1)
        if(last)link(box,'最近归档 · '+last.title,last.url)
        else add(box,'p','暂无编号课次，先核查历史档案与起点。')
        if(s.note&&box.tagName!=='DETAILS')add(box,'p',s.note)
        if(s.chat){if(box.tagName!=='DETAILS')link(box,'授课 Chat ↗',s.chat)}
        else add(box,'small','授课 Chat 待登记')
        link(box,'知识档案 ↗',s.url)
        link(box,'专业大纲 ↗',s.drive)
        if(cloud)cloud(box,code,add)
        if(box.tagName!=='DETAILS')cloud?.planner?.(box,t,code,add)
        const prompt=add(box,'details')
        add(prompt,'summary','授课指令')
        const area=add(prompt,'textarea')
        area.readOnly=true
        area.setAttribute('aria-label','授课指令')
        area.value=['继续 '+code+' '+s.name+'。先读取档案、最近课程、学习反馈和正式大纲，核对当前课次和先修知识。',s.url,s.drive,last?.url,s.note,'若资料无法读取请说明缺口。未完成的单元先续学，不重复建课。按知识点编号组织复测、机制讲解、例题和独立练习，末尾给可复制反馈模板。收到回答后再批改，分别记录覆盖、掌握证据和巩固情况。未经实际反馈不标记完成，不推进 TaskRing。'].filter(Boolean).join('\n')
        add(prompt,'button','复制指令').onclick=async e=>{
          try{await navigator.clipboard.writeText(area.value);e.target.textContent='已复制'}
          catch{area.select();e.target.textContent='已选中，请手动复制'}
        }
        if(last){
          const archive=add(box,'details')
          add(archive,'summary','编号课次 · '+s.lessons.length)
          for(const l of [...s.lessons].reverse()){link(archive,l.title,l.url);add(archive,'br')}
        }
      }
      for(const t of data.tracks){
        const slot=cloud?studySlot(t):null
        const box=panel(grid),n=slot?.ordinal??t.history.length
        add(box,'strong',(t.id==='LANGUAGE'?'语言轨':'知识轨')+'　课程 '+(n%t.codes.length+1)+' / '+t.codes.length)
        const code=slot?.code??current(t)
        const item=data.subjects[code]
        if(item.chat)link(box,'授课 Chat ↗',item.chat)
        const title=add(box,'h2',item.name+' · '+code)
        box.insertBefore(title,box.children[1])
        if(slot)cloud.mark?.(box,t,slot,add)
        if(item.note)add(box,'p',item.note)
        const detail=add(box,'details')
        add(detail,'summary','课程档案、授课指令与反馈')
        subject(detail,code)
        cloud?.planner?.(box,t,null,add)
        const more=add(box,'details')
        add(more,'summary','查看轮换与执行记录')
        add(more,'p','后续三次 · '+[1,2,3].map(i=>data.subjects[t.codes[(n+i)%t.codes.length]].name).join(' → '))
        for(const h of [...t.history].reverse())add(more,'p',h.d+'　'+data.subjects[h.code].name+' ✓')
      }
      add(root,'p','执行次数、归档课次和掌握程度分别记录。掌握证据见学科知识档案。')
      const catalog=add(root,'details');catalog.className='panel catalog'
      add(catalog,'summary','全部学科 · '+Object.keys(data.subjects).length)
      const select=add(catalog,'select')
      select.setAttribute('aria-label','全部学科')
      for(const t of data.tracks)for(const code of new Set(t.codes)){
        const s=data.subjects[code]
        select.add(new Option(s.group+' / '+code+' '+s.name,code))
      }
      const body=add(catalog,'div')
      select.onchange=()=>{body.replaceChildren();subject(body,select.value)}
      select.onchange()
      if(cloud)return
      const download=add(root,'button','导出私有快照')
      download.onclick=()=>{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
        a.download='ACADEMY-'+data.date+'.json'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),1000)
      }
    }
    const area=add(root,'details')
    area.open=false
    add(area,'summary','载入 TaskRing 双轨快照')
    add(area,'p','选择私有版导出的 JSON。仅在本页读取，刷新后需重新载入。')
    const file=add(area,'input')
    file.type='file'
    file.accept='.json'
    const error=add(area,'p')
    file.onchange=async()=>{
      if(!file.files.length)return
      try{draw(verify(JSON.parse(await file.files[0].text())))}
      catch{error.textContent='快照格式或轮换记录异常，请检查文件。'}
    }
  }
  if(typeof connectAcademy==="function")connectAcademy(draw,verify)
  const embedded=document.querySelector('#profile')
  draw(embedded?verify(JSON.parse(embedded.textContent)):null)
}
