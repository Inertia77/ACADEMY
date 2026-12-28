'use strict'
function researchLink(raw,chat=false){
  try{
    const u=new URL(raw)
    if(u.protocol!=='https:'||u.username||u.password)return null
    if(chat&&(u.origin!=='https://chatgpt.com'||!u.pathname.includes('/c/')))return null
    return u.href
  }catch{return null}
}
function writeProject(row,body){
  const path='/rest/v1/academy_research'
  return [row.id?path+'?id=eq.'+encodeURIComponent(row.id)+'&revision=eq.'+row.revision:path,
    body,row.id?'PATCH':'POST',true]
}
if(typeof module!=='undefined')module.exports={researchLink,writeProject}
function initResearch(api){
  const el=id=>document.getElementById(id)
  const root=el('research'),study=el('studyTab'),research=el('researchTab')
  const lab=el('labTab'),atelier=el('atelierTab')
  const phases=['待整理','研究中','暂缓','已归档']
  let generation=0,rows=[],filter='进行与待整理',editing=false
  function add(parent,tag,text=''){
    const n=document.createElement(tag)
    n.textContent=text
    parent.append(n)
    return n
  }
  function button(parent,label,action){
    const b=add(parent,'button',label)
    b.type='button'
    b.onclick=action
    return b
  }
  const atlas=el('atlasTab'),library=el('libraryTab')
  function show(active,isLab=false,isArt=false,index=null){
    for(const tab of [atlas,library]){
      tab.disabled=tab===index
      tab.setAttribute('aria-pressed',String(tab===index))
    }
    atelier.disabled=isArt
    atelier.setAttribute('aria-pressed',String(isArt))
    generation++
    root.hidden=!active
    el('dual').hidden=active
    el('sync').hidden=active
    el('status').hidden=active
    el('heading').textContent=index?index.textContent:isArt?'创意工坊':isLab?'实验研发':active?'开放研究':'双轨学习'
    study.setAttribute('aria-pressed',String(!active))
    research.setAttribute('aria-pressed',String(active&&!isLab&&!isArt&&!index))
    lab.setAttribute('aria-pressed',String(isLab))
    lab.disabled=isLab
    research.disabled=active&&!isLab&&!isArt&&!index
    editing=false
    root.replaceChildren()
  }
  function link(box,url,label){
    const a=add(box,'a',label)
    a.href=url
    a.target='_blank'
    a.rel='noopener noreferrer'
  }
  function list(){
    editing=false
    root.replaceChildren()
    const bar=add(root,'div')
    bar.className='bar'
    button(bar,'＋ 新建课题',()=>edit({})).className='primary'
    button(bar,'刷新课题',load)
    const select=add(root,'select')
    select.setAttribute('aria-label','研究状态')
    for(const name of ['进行与待整理',...phases,'全部'])select.add(new Option(name,name))
    select.value=filter
    select.onchange=()=>{filter=select.value;list()}
    const chosen=rows.filter(r=>filter==='全部'||filter===r.phase||filter==='进行与待整理'&&phases.slice(0,2).includes(r.phase))
    if(!chosen.length)add(root,'p','当前分类没有课题。')
    for(const r of chosen){
      const box=add(root,'div')
      box.className='panel'
      add(box,'small',r.phase+' · '+new Date(r.updated_at).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo'})+' 更新')
      add(box,'h2',r.title)
      if(r.question)add(box,'p',r.question)
      if(r.next_step)add(box,'strong','下一步　'+r.next_step)
      if(researchLink(r.chat,true))link(box,r.chat,'研究 Chat ↗')
      if(r.sources){
        const refs=add(box,'details')
        add(refs,'summary','资料与出处')
        for(const line of r.sources.split('\n')){
          const url=researchLink(line)
          if(url)link(refs,url,new URL(url).hostname+' ↗ '+new URL(url).pathname.slice(-22))
          else add(refs,'p',line)
        }
      }
      if(r.findings){
        const notes=add(box,'details')
        add(notes,'summary','研究成果')
        add(notes,'p',r.findings)
      }
      button(box,'编辑课题与进度',()=>edit(r))
      button(box,'从研究创建作品',()=>openArt(r))
    }
  }
  async function load(){
    const rev=++generation
    root.replaceChildren()
    add(root,'p','正在读取个人课题…')
    try{
      const data=await api('/rest/v1/academy_research?select=id,title,question,phase,chat,sources,findings,next_step,revision,updated_at&order=updated_at.desc,title.asc')
      if(rev!==generation)return
      rows=data
      list()
    }catch{
      if(rev!==generation)return
      root.replaceChildren()
      add(root,'p','读取失败，请重试或重新登录。')
      button(root,'重试',load)
    }
  }
  function edit(row){
    editing=true
    const rev=generation
    root.replaceChildren()
    const form=add(root,'form')
    form.method='dialog'
    const fields={}
    for(const [key,label,tag,max] of [
      ['title','课题名称','input',140],['phase','研究状态','select'],
      ['question','研究问题与范围','textarea',3000],['next_step','下一步','textarea',1000],
      ['chat','研究 Chat 链接（选填）','input',2000],
      ['sources','资料与出处，每行一个 HTTPS 链接或文字说明','textarea',12000],
      ['findings','研究成果、证据与未决问题','textarea',12000]]){
      const input=fields[key]=add(add(form,'label',label),tag)
      if(max)input.maxLength=max
      if(key==='phase')for(const phase of phases)input.add(new Option(phase,phase))
      input.value=row[key]??(key==='phase'?phases[0]:'')
      input.required=key==='title'
    }
    const error=add(form,'p')
    error.setAttribute('role','status')
    const save=add(form,'button','保存课题')
    const cancel=button(form,'取消',list)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(save.disabled||rev!==generation)return
      const body=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]))
      if(!body.title){error.textContent='请输入课题名称。';return}
      if(body.chat&&!researchLink(body.chat,true)){error.textContent='请填写 chatgpt.com 的对话链接。';return}
      save.disabled=cancel.disabled=true
      error.textContent='正在保存…'
      try{
        const result=await api(...writeProject(row,body))
        if(rev!==generation)return
        if(result.length!==1){error.textContent='课题已在其他设备更新。请复制修改内容，取消后刷新课题。';return}
        const saved=result[0]
        rows=[saved,...rows.filter(r=>r.id!==saved.id)]
        filter=saved.phase==='已归档'||saved.phase==='暂缓'?saved.phase:'进行与待整理'
        list()
        add(root,'p','已保存至个人研究档案。')
      }catch(err){
        error.textContent=err.message==='409'?'已存在同名课题，请核对。':'保存未确认，请保留内容并刷新核对。'
      }finally{save.disabled=cancel.disabled=false}
    }
  }
  function canLeave(){return !editing||confirm('放弃未保存的编辑？')}
  study.onclick=()=>{if(canLeave())show(false)}
  research.onclick=()=>{if(canLeave()){show(true);load()}}
  function openArt(seed){
    if(!canLeave())return
    show(true,false,true)
    const rev=generation
    mountAtelier({root,api,add,button,link,active:()=>rev===generation,dirty:value=>{editing=value}},seed)
  }
  atelier.onclick=()=>openArt()
  for(const tab of [atlas,library])tab.onclick=()=>{
    if(!canLeave())return
    show(true,false,false,tab)
    const rev=generation
    mountIndex({root,api,add,button,link,active:()=>generation===rev},tab===atlas)
  }
  lab.onclick=()=>{
    if(!canLeave())return
    show(true,true)
    const rev=generation
    mountLab({root,api,add,button,link,active:()=>rev===generation,dirty:value=>{editing=value}})
  }
  return {enable(){el('tabs').hidden=false},reset(){show(false);rows=[];filter='进行与待整理';el('tabs').hidden=true}}
}
