'use strict'
function labRepository(value){
  return typeof value==='string'&&/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(value)&&!value.endsWith('/..')&&!value.endsWith('/.')
}
function experimentWrite(row,data){
  const path='/rest/v1/academy_experiments'
  if(!row.id)return [path,data,'POST',true]
  return [path+'?id=eq.'+encodeURIComponent(row.id)+'&revision=eq.'+row.revision,data,'PATCH',true]
}
if(typeof module!=='undefined')module.exports={labRepository,experimentWrite}
function mountLab({root,api,add,button,link,active,dirty}){
  const phases=['构想','调研','方案','原型','验证','专利审查','暂缓','归档']
  let projects=[],repo,filter='当前'
  async function load(){
    root.replaceChildren()
    add(root,'p','正在读取实验室…')
    try{
      const [access,items]=await Promise.all([
        api('/rest/v1/academy_lab_access?select=repository'),
        api('/rest/v1/academy_experiments?select=id,title,phase,checkpoint,next_step,revision,updated_at&order=updated_at.desc')
      ])
      if(!active())return
      repo=access[0]?.repository
      projects=items
      list()
    }catch{
      if(!active())return
      root.replaceChildren()
      add(root,'p','无法读取实验室，请重试或重新登录。')
      button(root,'重试',load)
    }
  }
  function list(){
    root.replaceChildren()
    dirty(false)
    const intro=add(root,'div')
    intro.className='panel labIntro'
    add(intro,'small','LABORATORY　 /　 私有空间')
    add(intro,'h2',labRepository(repo)?'INVENTA LAB':'实验室')
    add(intro,'p','这里只记录项目代号和进度。设计图、实验数据与专利材料请保留在私有仓库。')
    if(labRepository(repo))link(intro,repo,'打开私有仓库 ↗')
    else add(intro,'p','当前账号未关联仓库。')
    const bar=add(root,'div')
    bar.className='bar'
    button(bar,'＋ 登记项目',()=>edit({})).className='primary'
    button(bar,'刷新',load)
    const select=add(root,'select')
    select.setAttribute('aria-label','项目阶段')
    for(const name of ['当前',...phases,'全部'])select.add(new Option(name,name))
    select.value=filter
    select.onchange=()=>{filter=select.value;list()}
    const visible=projects.filter(x=>filter==='全部'||x.phase===filter||(filter==='当前'&&!['暂缓','归档'].includes(x.phase)))
    if(!visible.length)add(root,'p','此分类暂无登记项目。登记和归档只更新 ACADEMY，不会修改 GitHub。')
    for(const x of visible){
      const card=add(root,'div')
      card.className='panel'
      add(card,'small',x.phase+' · '+new Date(x.updated_at).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo'}))
      add(card,'h2',x.title)
      if(x.checkpoint)add(card,'p',x.checkpoint)
      if(x.next_step)add(card,'p','下一步　'+x.next_step)
      button(card,'更新进度',()=>edit(x))
    }
  }
  function edit(row){
    root.replaceChildren()
    dirty(true)
    const form=add(root,'form')
    form.method='dialog'
    add(form,'strong','仅登记非敏感进度，保存不会触发发布或专利申请。')
    const fields={}
    for(const [k,label,tag] of [['title','项目代号','input'],['phase','当前阶段','select'],['checkpoint','验证目标与当前进度','textarea'],['next_step','下一步','textarea']]){
      const field=fields[k]=add(add(form,'label',label),tag)
      if(k==='phase')for(const name of phases)field.add(new Option(name,name))
      else field.maxLength=k==='title'?120:500
      field.value=row[k]??(k==='phase'?phases[0]:'')
    }
    fields.title.required=true
    const message=add(form,'p')
    message.setAttribute('role','status')
    const save=add(form,'button','保存进度')
    const cancel=button(form,'取消',list)
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!active()||save.disabled)return
      const data=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]))
      if(!data.title){message.textContent='请填写项目代号。';return}
      save.disabled=cancel.disabled=true
      message.textContent='正在保存…'
      try{
        const result=await api(...experimentWrite(row,data))
        if(!active())return
        if(result.length!==1){message.textContent='其他设备已更新，请先复制修改内容，再取消并刷新。';return}
        const saved=result[0]
        projects=[saved,...projects.filter(p=>p.id!==saved.id)]
        filter=['暂缓','归档'].includes(saved.phase)?saved.phase:'当前'
        list()
        add(root,'p','已保存。')
      }catch(e){message.textContent=e.message==='409'?'项目代号重复。':'未确认保存，请保留输入并刷新核对。'}
      finally{save.disabled=cancel.disabled=false}
    }
  }
  return load()
}
