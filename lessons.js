'use strict'
const groups={
  语言:['法语','西班牙语','英语','意大利语','德语','韩语','阿拉伯语','日语','其他语言'],
  理工:['物理','数学','天文','化学','生物','医学','计算机科学','其他理工'],
  人文:['历史','哲学','经济学','文学','其他人文'],
  综合:['跨学科']
}
const key='academy.lessons.v1'
const intervals=[1,3,7,14,30]
const day=stamp=>new Date(stamp+9*3600000).toISOString().slice(0,10)
function due(row){
  if(!row.finished||!row.events?.length)return null
  const last=row.events.at(-1)
  if(last.action==='恢复')return null
  let n=0
  while(row.events.at(-1-n)?.action==='复习')n++
  return day(last.time+86400000*intervals[Math.min(n,intervals.length-1)])
}
function change(row,action,time=Date.now()){
  return {...row,finished:action!=='恢复',events:[...(row.events||[]),{action,time}]}
}
function valid(rows){
  return Array.isArray(rows)&&rows.every(r=>r&&typeof r.lesson==='string'&&typeof r.track==='string'&&
    typeof r.finished==='boolean'&&(r.events===undefined||Array.isArray(r.events)&&r.events.every(e=>
      e&&['完成','复习','恢复','开始复习'].includes(e.action)&&Number.isSafeInteger(e.time)&&e.time>=0&&e.time<1e14)))
}
if(typeof module!=='undefined')module.exports={day,due,change,valid}
else start()
function start(){
  const $=q=>document.querySelector(q)
  const form=$('main>details form'),filter=$('#filter'),subject=$('#subject'),warning=$('[role=alert]')
  let rows=[],source,locked=true
  function el(tag,text){
    const node=document.createElement(tag)
    node.textContent=text
    return node
  }
  filter.add(new Option('全部学科',''))
  for(const [group,subjects] of Object.entries(groups)){
    const options=document.createElement('optgroup')
    options.label=group
    for(const name of subjects)options.append(new Option(name,name))
    subject.append(options)
    filter.append(options.cloneNode(true))
  }
  filter.add(new Option('未细分课程','legacy'))
  function card(row,action,hint){
    const box=el('article',''),info=el('div',''),button=el('button',action)
    info.append(el('small',[row.subject||row.track,hint].filter(Boolean).join(' · ')),el('br',''),row.lesson)
    button.onclick=()=>save(rows.map(r=>r===row?change(r,action):r))
    box.append(info,button)
    return box
  }
  function render(){
    const selected=rows.filter(r=>!filter.value||(r.subject||'legacy')===filter.value)
    const done=selected.filter(r=>r.finished),today=day(Date.now())
    $('#count').textContent='已完成 '+done.length+' / '+selected.length
    $('progress').value=done.length/(selected.length||1)
    const review=$('#review'),todo=$('#todo'),finished=$('#done'),log=$('#log')
    for(const node of [review,todo,finished,log])node.replaceChildren()
    const pending=done.filter(r=>due(r)&&due(r)<=today).sort((a,b)=>due(a).localeCompare(due(b)))
    if(pending.length){
      review.append(el('h2','待复习 · '+pending.length))
      for(const r of pending)review.append(card(r,'复习',due(r)===today?'今天到期':due(r)+' 到期'))
      review.append(el('small','复习完成后点「复习」记录本次进度。'))
    }
    for(const r of selected){
      if(!r.finished)todo.append(card(r,'完成'))
      else {
        const item=card(r,'恢复',due(r)?'下次复习 '+due(r):'无完成日期')
        if(!due(r)){
          const begin=el('button','开始复习计划')
          begin.onclick=()=>save(rows.map(x=>x===r?change(x,'开始复习'):x))
          item.firstChild.append(el('br',''),begin)
        }
        finished.append(item)
      }
    }
    if(!todo.childElementCount)todo.textContent='当前没有待学习的课程。'
    $('#done').parentElement.querySelector('summary').textContent='已完成 · '+done.length
    const events=selected.flatMap(r=>(r.events||[]).map(e=>({...e,row:r}))).sort((a,b)=>b.time-a.time)
    if(!events.length)log.textContent='完成课程后，记录会显示在这里。'
    for(const e of events){
      const p=el('p','')
      p.append(el('small',day(e.time)+' · '+(e.row.subject||e.row.track)+' · '+e.action),el('br',''),e.row.lesson)
      log.append(p)
    }
  }
  function read(){
    try{
      source=localStorage.getItem(key)
      const data=JSON.parse(source??'[]')
      if(!valid(data))throw Error()
      rows=data
      locked=false
      warning.textContent=''
      render()
    }catch{
      locked=true
      warning.textContent='无法读取本地记录，已暂停写入。'
    }
  }
  function save(next){
    if(locked)return false
    try{
      if(source!==localStorage.getItem(key)){
        read()
        if(!locked)warning.textContent='记录已在其他窗口更新，请重新操作。'
        return false
      }
      localStorage.setItem(key,JSON.stringify(next))
      read()
      return !locked
    }catch{warning.textContent='保存失败，请检查浏览器存储空间。';return false}
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const lesson=form.elements.lesson.value.trim()
    if(!lesson){warning.textContent='请填写课程名称。';return}
    const name=subject.value
    const track=groups.语言.includes(name)?'语言':'学科'
    if(save([{lesson,subject:name,track,finished:false},...rows])){
      form.elements.lesson.value=''
      if(filter.value&&filter.value!==name)filter.value=name
      render()
    }
  }
  filter.onchange=()=>{
    if(filter.value&&filter.value!=='legacy')subject.value=filter.value
    render()
  }
  read()
  addEventListener('storage',read)
  addEventListener('pageshow',read)
  let date=day(Date.now())
  setInterval(()=>{if(day(Date.now())!==date){date=day(Date.now());read()}},30000)
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
      .then(()=>$('#network').textContent='可离线使用').catch(()=>$('#network').textContent='离线缓存不可用')
  }
}
