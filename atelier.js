'use strict'
const workPath='/rest/v1/academy_works'
const workStages=['灵感','制作中','待修改','已完成','已归档']
function workWrite(row,data){
  return row.id?[workPath+'?id=eq.'+encodeURIComponent(row.id)+'&revision=eq.'+row.revision,data,'PATCH',true]:[workPath,data,'POST',true]
}
function workMatches(row,stage,query){
  return (stage==='全部'||stage===row.phase||(stage==='在手项目'&&workStages.slice(0,3).includes(row.phase)))&&
    [row.title,row.kind,row.brief,row.next_step].join(' ').toLowerCase().includes(query.trim().toLowerCase())
}
if(typeof module!=='undefined')module.exports={workWrite,workMatches}
async function mountAtelier({root,api,add,button,link,active,dirty},seed){
  let rows,topics,stage='在手项目',query=''
  add(root,'p','读取作品中…')
  try{
    ;[rows,topics]=await Promise.all([
      api(workPath+'?select=id,title,kind,phase,research_id,brief,next_step,resources,outcome,revision,updated_at&order=updated_at.desc'),
      api('/rest/v1/academy_research?select=id,title&order=title.asc')
    ])
  }catch{
    if(!active())return
    root.replaceChildren()
    add(root,'p','暂时无法读取作品，请重试或重新登录。')
    button(root,'重试',()=>{root.replaceChildren();mountAtelier({root,api,add,button,link,active,dirty},seed)})
    return
  }
  if(!active())return
  function options(field,values){
    for(const value of values)field.add(new Option(value,value))
  }
  function list(){
    dirty(false)
    root.replaceChildren()
    const bar=add(root,'div')
    bar.className='bar'
    add(bar,'strong','ATELIER　 /　 个人作品')
    button(bar,'＋ 新建作品',()=>edit({})).className='primary'
    const tools=add(root,'div')
    tools.className='artbar'
    const search=add(tools,'input'),filter=add(tools,'select')
    search.type='search'
    search.placeholder='搜索作品、构思或下一步'
    search.setAttribute('aria-label','搜索作品')
    search.value=query
    filter.setAttribute('aria-label','创作阶段')
    options(filter,['在手项目',...workStages,'全部'])
    filter.value=stage
    const cards=add(root,'div')
    function render(){
      cards.replaceChildren()
      const results=rows.filter(r=>workMatches(r,stage,query))
      if(!results.length)add(cards,'p',rows.length?'当前条件下没有作品。':'从一个想法开始，或在「开放研究」中选择「从研究创建作品」。')
      for(const r of results){
        const box=add(cards,'article')
        box.className='panel work'
        box.style.display='block'
        add(box,'small',r.kind+'　·　'+r.phase+'　·　'+new Date(r.updated_at).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo'}))
        add(box,'h2',r.title)
        const source=topics.find(t=>t.id===r.research_id)
        if(source)add(box,'small','关联研究　'+source.title)
        if(r.brief)add(box,'p',r.brief)
        if(r.next_step)add(box,'strong','下一步　'+r.next_step)
        for(const [name,text] of [['素材与参考',r.resources],['成品与复盘',r.outcome]]){
          if(!text)continue
          const details=add(box,'details')
          add(details,'summary',name)
          for(const line of text.split('\n')){
            const url=researchLink(line.trim())
            if(url)link(details,url,line.trim())
            else if(line)add(details,'p',line)
          }
        }
        button(box,'编辑作品',()=>edit(r))
      }
    }
    search.oninput=()=>{query=search.value;render()}
    filter.onchange=()=>{stage=filter.value;render()}
    render()
  }
  function edit(row){
    dirty(true)
    root.replaceChildren()
    const form=add(root,'form')
    form.method='dialog'
    add(form,'strong',row.id?'编辑作品':'新建作品')
    add(form,'small','仅保存到个人档案。关联研究不会修改原课题。')
    const fields={}
    for(const [key,label,tag,max] of [
      ['title','作品名称','input',140],['kind','形式','select'],['phase','创作阶段','select'],
      ['research_id','关联研究（可选）','select'],['brief','想表达什么、给谁看','textarea',4000],
      ['next_step','下一步','textarea',1000],['resources','素材与参考（链接单独一行）','textarea',12000],
      ['outcome','成品链接与复盘（链接单独一行）','textarea',12000]]){
      const field=fields[key]=add(add(form,'label',label),tag)
      if(max)field.maxLength=max
      if(key==='kind')options(field,['文章','图解','设计','工具','其他'])
      if(key==='phase')options(field,workStages)
      if(key==='research_id'){
        field.add(new Option('无关联',''))
        for(const t of topics)field.add(new Option(t.title,t.id))
      }
      if(row[key]!=null)field.value=row[key]
    }
    fields.title.required=true
    const message=add(form,'p')
    message.setAttribute('role','status')
    const save=add(form,'button','保存作品')
    const cancel=button(form,'取消',list)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!active()||save.disabled)return
      const data=Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.value.trim()]))
      if(!data.title){message.textContent='请填写作品名称。';return}
      if(!data.research_id)data.research_id=null
      save.disabled=cancel.disabled=true
      message.textContent='保存中…'
      try{
        const saved=await api(...workWrite(row,data))
        if(!active())return
        if(saved.length!==1){message.textContent='其他设备已更新，请复制编辑内容，取消后重新进入工坊。';return}
        rows=[saved[0],...rows.filter(r=>r.id!==saved[0].id)]
        query=''
        stage=data.phase
        list()
        add(root,'p','已保存到个人作品。')
      }catch(err){message.textContent=err.message==='409'?'已有同名作品，请修改名称。':'保存未确认，请保留内容后重新进入工坊核对。'}
      finally{save.disabled=cancel.disabled=false}
    }
  }
  if(seed)edit({title:seed.title,research_id:seed.id})
  else list()
}
