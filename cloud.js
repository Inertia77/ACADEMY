'use strict'
function connectAcademy(draw,validate){
  const origin='https://tmktgfhynunrmftlgmnl.supabase.co'
  const apikey='sb_publishable_iWdF6XT9XuPsmZANPYGZSw_NihW3l_X'
  const by=id=>document.getElementById(id)
  const login=by('login'),session=by('session'),status=by('status')
  let token='',generation=0,expiry
  const research=typeof initResearch==='function'?initResearch(api):null
  const cacheKey='academy.tab.v1'
  function clearSession(){try{sessionStorage.removeItem(cacheKey)}catch{}}
  function exit(message,preserve=false){
    if(!preserve)clearSession()
    research?.reset()
    generation++
    token=''
    clearTimeout(expiry)
    login.reset()
    login.hidden=false
    session.hidden=true
    draw(null)
    status.textContent=message
  }
  async function api(path,body,method=body?'POST':'GET',representation=false){
    const headers={apikey,'Content-Type':'application/json'}
    if(representation)headers.Prefer='return=representation'
    if(token)headers.Authorization='Bearer '+token
    const res=await fetch(origin+path,{headers,method,
      body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(20000)})
    if(!res.ok)throw Error(String(res.status))
    return res.status===201&&!representation?null:res.json()
  }
  async function refresh(){
    const rev=++generation
    status.textContent='读取中…'
    by('sync').disabled=true
    try{
      const [data,items]=await Promise.all([
        api('/rest/v1/rpc/academy_tracks',{}),
        api('/rest/v1/academy_evidence?select=subject,point,stage,evidence,recorded_at&order=recorded_at.desc&limit=500')
      ])
      if(rev!==generation)return
      validate(data)
      function feedback(box,code,add){
        const panel=add(box,'details')
        add(panel,'summary','反馈与掌握证据')
        const form=add(panel,'form')
        form.method='dialog'
        const point=add(add(form,'label','知识点编号或课次'),'input')
        point.required=true
        point.maxLength=80
        const stage=add(add(form,'label','证据类型'),'select')
        for(const name of ['学习反馈','待复测','独立达标','延迟复测通过'])stage.add(new Option(name,name))
        const note=add(add(form,'label','作答、批改结果或困难'),'textarea')
        note.required=true
        note.maxLength=2000
        const save=add(form,'button','保存到个人档案')
        const result=add(panel,'p')
        const history=add(panel,'div')
        function list(){
          history.replaceChildren()
          for(const row of items.filter(x=>x.subject===code)){
            add(history,'small',new Date(row.recorded_at).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo'})+' · '+row.point+' · '+row.stage)
            add(history,'p',row.evidence)
          }
        }
        list()
        panel.ontoggle=list
        form.onsubmit=async e=>{
          e.preventDefault()
          if(save.disabled||rev!==generation)return
          const entry={subject:code,point:point.value.trim(),stage:stage.value,evidence:note.value.trim()}
          if(!entry.point||!entry.evidence){result.textContent='请填写知识点与证据。';return}
          save.disabled=true
          try{
            await api('/rest/v1/academy_evidence',entry)
            if(rev!==generation)return
            items.unshift({...entry,recorded_at:new Date().toISOString()})
            form.reset()
            list()
            result.textContent='已保存，不改变轮换进度。'
          }catch{result.textContent='未确认保存，请先刷新核对。'}
          finally{save.disabled=false}
        }
      }
      draw(data,feedback)
      research?.enable()
      status.textContent='已读取 '+new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Tokyo'})+' JST · 显示最近 500 条反馈。刷新前请保存输入。'
    }catch{
      if(rev===generation)exit('读取失败或轮换配置异常，未推进进度。请重新登录。')
    }finally{by('sync').disabled=false}
  }
  by('sync').onclick=refresh
  by('logout').onclick=()=>exit('已退出本页。')
  login.onsubmit=async e=>{
    e.preventDefault()
    const rev=++generation
    const [email,password,submit]=login.elements
    submit.disabled=true
    status.textContent='验证账号中…'
    try{
      const auth=await api('/auth/v1/token?grant_type=password',{email:email.value.trim(),password:password.value})
      if(rev!==generation||!auth.access_token)throw Error()
      clearSession()
      if(by('keep')?.checked){
        try{sessionStorage.setItem(cacheKey,JSON.stringify({access:auth.access_token,until:Date.now()+auth.expires_in*1000}))}catch{}
      }
      token=auth.access_token
      login.reset()
      login.hidden=true
      session.hidden=false
      expiry=setTimeout(()=>exit('登录已过期。'),auth.expires_in*1000)
      await refresh()
    }catch{if(rev===generation)exit('登录失败，请核对账号和网络。')}
    finally{submit.disabled=false}
  }
  function restore(){
    if(token)return
    try{
      const saved=JSON.parse(sessionStorage.getItem(cacheKey))
      if(!saved)return
      const remaining=saved.until-Date.now()
      if(typeof saved.access!=='string'||!saved.access||!Number.isFinite(remaining)||remaining<=0)return clearSession()
      token=saved.access
      login.hidden=true
      session.hidden=false
      expiry=setTimeout(()=>exit('登录已过期。'),remaining)
      refresh()
    }catch{clearSession()}
  }
  window.addEventListener('pagehide',()=>exit('请重新登录。',true))
  window.addEventListener('pageshow',restore)
  restore()
}
