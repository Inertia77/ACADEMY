'use strict'
function connectAcademy(draw,validate){
  const origin='https://tmktgfhynunrmftlgmnl.supabase.co'
  const apikey='sb_publishable_iWdF6XT9XuPsmZANPYGZSw_NihW3l_X'
  const by=id=>document.getElementById(id)
  const login=by('login'),session=by('session'),status=by('status')
  let token='',generation=0,expiry
  const research=typeof initResearch==='function'?initResearch(api):null
  const cacheKey='academy.session.v2'
  let current=null,storage=null,pending=null,needsRetry=false
  function read(){
    try{return JSON.parse(storage.getItem(cacheKey))}catch{return null}
  }
  function plan(ms){
    clearTimeout(expiry)
    expiry=setTimeout(()=>renew().catch(()=>{}),Math.max(1000,ms))
  }
  function adopt(value){
    current=value
    token=value.access
    plan(value.until-Date.now()-45000)
  }
  function storeAuth(auth,id){
    if(!auth.access_token||!auth.refresh_token||!(auth.expires_in>0))throw Error('session')
    const value={access:auth.access_token,refresh:auth.refresh_token,until:Date.now()+auth.expires_in*1000,id}
    if(storage){
      try{storage.setItem(cacheKey,JSON.stringify(value))}catch{storage=null}
    }
    adopt(value)
  }
  function exit(message,preserve=false){
    if(!preserve&&current&&read()?.id===current.id){
      try{storage.removeItem(cacheKey)}catch{}
    }
    current=null
    storage=null
    pending=null
    needsRetry=false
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
  async function request(path,body,method,representation,bearer){
    const headers={apikey,'Content-Type':'application/json'}
    if(representation)headers.Prefer='return=representation'
    if(bearer)headers.Authorization='Bearer '+bearer
    const res=await fetch(origin+path,{headers,method,
      body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(20000)})
    if(!res.ok){
      const error=Error(String(res.status))
      try{error.code=(await res.json()).code}catch{}
      throw error
    }
    return res.status===204||res.status===201&&!representation?null:res.json()
  }
  async function renew(rejected){
    if(!current)throw Error('signed out')
    if(pending)return pending
    const id=current.id
    const run=async()=>{
      if(current?.id!==id)throw Error('changed')
      if(storage){
        const saved=read()
        if(saved?.id!==id){exit('登录状态已变更。',true);throw Error('changed')}
        if(saved.access!==token)adopt(saved)
      }
      if(token!==rejected&&current.until>Date.now()+45000){plan(current.until-Date.now()-45000);return}
      const previous=current.refresh
      try{
        const auth=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:previous},'POST')
        if(current?.id!==id||storage&&read()?.id!==id)throw Error('changed')
        storeAuth(auth,id)
      }catch(err){
        if(current?.id===id){
          const newer=read()
          if(newer?.id===id&&newer.refresh!==previous){adopt(newer);return}
          if(['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired','user_banned'].includes(err.code)||['400','401','403'].includes(err.message)){
            exit('登录已失效，请重新登录。')
          }else plan(20000)
        }
        throw err
      }
    }
    const work=window.navigator?.locks?.request?window.navigator.locks.request(cacheKey,run):run()
    pending=work
    try{await work}finally{if(pending===work)pending=null}
  }
  async function api(path,body,method=body?'POST':'GET',representation=false){
    if(!current)throw Error('signed out')
    const id=current.id
    if(current.until<=Date.now()+45000)await renew()
    if(current?.id!==id)throw Error('changed')
    const sent=token
    try{return await request(path,body,method,representation,sent)}
    catch(error){
      if(error.message!=='401'||current?.id!==id)throw error
      await renew(sent)
      if(current?.id!==id)throw error
      return request(path,body,method,representation,token)
    }
  }
  async function refresh(){
    const rev=generation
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
      function planner(parent,t,code,add){
        const area=add(parent,'details')
        area.className='planEdit'
        add(area,'summary',code?'管理学科链接':'调整后续轮换')
        const form=add(area,'form')
        const field=(label,tag)=>add(add(form,'label',label),tag)
        const select=field(code?'资料类型':'待调整节点','select')
        const value=field(code?'HTTPS 地址':'替换为',code?'input':'select')
        const preview=add(form,'p')
        const save=add(form,'button','保存调整')
        save.type='submit'
        let busy=false
        if(code){
          for(const [key,name] of [['chat','授课 Chat'],['notion','知识档案'],['drive','专业大纲']])select.add(new Option(name,key))
          value.type='url';value.maxLength=2048
          select.onchange=()=>{
            value.value=data.subjects[code][select.value]||''
            value.required=select.value!=='chat'
            preview.textContent=select.value==='chat'?'填写 ChatGPT 对话网址，留空保存可解除关联。':'更改将同步至该学科的所有轮换节点。'
          }
        }else{
          const count=c=>t.codes.filter(k=>k===c).length
          for(let n=t.history.length+1;n<t.codes.length;n++){
            const c=t.codes[n]
            if(count(c)>1)select.add(new Option('第 '+(n+1)+' 次 · '+data.subjects[c].name+' '+c,String(n)))
          }
          if(!select.options.length){form.remove();add(area,'p','当前轮换没有可调整的未执行节点。');return}
          for(const c of new Set(t.codes))value.add(new Option(data.subjects[c].name+' '+c,c))
          select.onchange=value.onchange=()=>{
            const old=t.codes[Number(select.value)],next=value.value
            const pct=n=>n*100/t.codes.length+'%'
            save.disabled=busy||old===next
            preview.textContent=old===next?'请选择其他学科。':old+' '+pct(count(old))+' → '+pct(count(old)-1)+'　'+next+' '+pct(count(next))+' → '+pct(count(next)+1)
          }
          add(area,'p','按整轮计算权重。已完成、当前节点和每科最后一个名额受到保护。')
        }
        select.onchange()
        const message=add(form,'p')
        message.setAttribute('role','status')
        form.onsubmit=async e=>{
          e.preventDefault()
          if(busy||save.disabled)return
          if(code&&value.value){
            const u=new URL(value.value)
            const hosts={chat:['chatgpt.com'],notion:['app.notion.com','www.notion.so'],drive:['drive.google.com','docs.google.com']}
            if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts[select.value].includes(u.hostname)){
              message.textContent='请使用对应平台的 HTTPS 链接。';return
            }
          }
          if(!confirm('保存至 ACADEMY 并同步 TaskRing？页面将刷新，请先保存其他输入。'))return
          busy=true;save.disabled=true;message.textContent='保存中…'
          try{
            await api('/rest/v1/rpc/academy_plan_edit',{expected:data.version,track:t.id,completed:t.history.length,slot:code?null:Number(select.value),subject:code||value.value,resource:code?select.value:'slot',address:code?value.value.trim():null})
            if(rev!==generation)return
            await refresh()
          }catch{
            message.textContent='保存未确认，请刷新核对进度及配置后再修改。'
          }finally{busy=false;save.disabled=false}
        }
      }
      if(data.version)feedback.planner=planner
      if(data.version)feedback.mark=(parent,t,slot,add)=>{
        const {day,ordinal,code,done}=slot
        const button=add(parent,'button',done?'今日已完成 · 撤销':'完成今日学习')
        button.type='button'
        button.setAttribute('aria-pressed',String(done))
        const hint=add(parent,'p')
        hint.setAttribute('role','status')
        button.onclick=async()=>{
          if(button.disabled||rev!==generation)return
          if(!confirm((done?'撤销':'记录')+'「'+data.subjects[code].name+'」的学习完成状态？同步后将刷新，请先保存其他输入。'))return
          button.disabled=true
          hint.textContent='正在同步…'
          try{
            const saved=await api('/rest/v1/rpc/academy_mark_day',{
              expected:data.version,track:t.id,ordinal,day_key:day,subject:code,done:!done
            })
            if(rev!==generation)return
            if(saved!==!done)throw Error('unconfirmed')
            hint.textContent='已保存，正在读取进度…'
            await refresh()
          }catch{
            hint.textContent='未确认保存结果。请刷新进度，核对日期和课程。'
          }
        }
      }
      needsRetry=false
      draw(data,feedback)
      research?.enable()
      status.textContent=(storage?'':'浏览器禁止保存，仅本页有效。')+'已读取 '+new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Tokyo'})+' JST · 显示最近 500 条反馈。刷新前请保存输入。'
    }catch{
      if(rev===generation){needsRetry=true;status.textContent='读取失败，登录已保留。请检查网络并点击刷新进度。'}
    }finally{by('sync').disabled=false}
  }
  by('sync').onclick=refresh
  by('logout').onclick=()=>{
    const old=token
    exit('已退出本设备。')
    if(old)request('/auth/v1/logout?scope=local',null,'POST',false,old).catch(()=>{})
  }
  login.onsubmit=async e=>{
    e.preventDefault()
    const rev=++generation
    const [email,password,submit]=login.elements
    submit.disabled=true
    status.textContent='验证账号中…'
    try{
      const auth=await request('/auth/v1/token?grant_type=password',{email:email.value.trim(),password:password.value},'POST')
      if(rev!==generation)return
      try{storage=by('keep')?.checked?localStorage:sessionStorage}catch{storage=null}
      storeAuth(auth,crypto.randomUUID())
      login.reset()
      login.hidden=true
      session.hidden=false
      await refresh()
    }catch{if(rev===generation)exit('登录失败，请核对账号和网络。')}
    finally{submit.disabled=false}
  }
  function restore(){
    if(current)return
    try{sessionStorage.removeItem('academy.tab.v1')}catch{}
    for(const name of ['sessionStorage','localStorage']){
      try{storage=window[name]}catch{continue}
      const saved=read()
      if(!saved?.id||!saved.access||!saved.refresh||!Number.isFinite(saved.until))continue
      generation++
      adopt(saved)
      login.hidden=true
      session.hidden=false
      refresh()
      return
    }
    storage=null
  }
  window.addEventListener('storage',e=>{
    if(e.key!==cacheKey&&e.key!==null)return
    if(current&&storage===e.storageArea){
      const saved=read()
      if(saved?.id===current.id){adopt(saved);return}
      exit('本机登录状态已变更。',true)
    }
    if(!current)restore()
  })
  function resume(){
    if(!current)return
    if(needsRetry&&!by('sync').disabled)refresh()
    else if(current.until<=Date.now()+45000)renew().catch(()=>{})
  }
  window.addEventListener('online',resume)
  window.addEventListener('focus',resume)
  window.addEventListener('pagehide',()=>exit('请重新登录。',true))
  window.addEventListener('pageshow',restore)
  restore()
}
