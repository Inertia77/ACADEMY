const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const codes=Array.from({length:29},(_,i)=>'X'+String.fromCharCode(65+Math.floor(i/26),65+i%26))
const subjects=Object.fromEntries(codes.map(c=>[c,{name:'测试学科',group:'测试组',url:'https://app.notion.com/',drive:'https://drive.google.com/',lessons:[]}]))
subjects.XAA.lessons=[{title:'2025-01-01｜XAA｜L002B｜示例课',url:'https://app.notion.com/00000000000000000000000000000001'}]
const tracks=['LANGUAGE','KNOWLEDGE'].map((id,i)=>({id,history:[],codes:Array.from({length:i?200:40},(_,n)=>codes[i?10+n%19:n%10])}))
async function run(){
  const b=await chromium.launch({channel:'chrome',headless:true})
  try{
    for(const width of [360,390,1280]){
      const context=await b.newContext({viewport:{width,height:820}})
      let p=await context.newPage()
      context.setDefaultTimeout(7000)
      let passwords=0,rotations=0,rejectOld=false,unavailable=false
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await context.route('https://*.supabase.co/**',route=>{
        const path=new URL(route.request().url()).pathname
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'}
        if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204})
        if(path.includes('/token')){
          if(route.request().url().includes('grant_type=password'))passwords++
          else rotations++
          return route.fulfill({headers,json:{access_token:'demo'+rotations,refresh_token:'fixture'+rotations,expires_in:600}})
        }
        if(path.endsWith('/academy_mark_day')){
          const {track,ordinal,subject,day_key,done}=route.request().postDataJSON()
          const t=tracks.find(x=>x.id===track)
          assert.equal(ordinal,0)
          assert.equal(subject,t.codes[0])
          t.history=done?[{k:track,idx:0,d:day_key,code:subject}]:[]
          return route.fulfill({headers,json:done})
        }
        if(unavailable)return route.fulfill({headers,status:503,json:{}})
        if(rejectOld&&route.request().headers().authorization==='Bearer demo0')return route.fulfill({headers,status:401,json:{}})
        return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},json:path.includes('academy_tracks')?{date:'2026-12-28',version:'test',subjects,tracks}:[]})
      })
      await p.goto('http://127.0.0.1:8038/')
  await p.evaluate(() => {
    const link = document.querySelector('a.iap');
    const rect = link.getBoundingClientRect();
    if (link.href !== 'https://inertia77.github.io/IAP/' || link.target !== '_blank' ||
        !link.relList.contains('noopener') || !link.relList.contains('noreferrer') ||
        rect.width < 40 || rect.height < 36 || rect.left < 0 || rect.right > innerWidth ||
        !link.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2))) {
      throw Error('IAP portal link unavailable at width ' + innerWidth);
    }
  });
      await p.fill('#login input[type=email]','test@example.invalid')
      await p.fill('#login input[type=password]','fixture')
      assert(await p.isChecked('#keep'))
      await p.click('#login button')
      await p.waitForSelector('.tracks')
      await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
      const first=p.locator('.tracks > .panel').first()
      p.on('dialog',dialog=>dialog.accept())
      await first.getByText('完成今日学习').click()
      await first.getByText('今日已完成 · 撤销').waitFor()
      assert.ok((await first.locator('h2').first().textContent()).includes(codes[0]))
      assert.equal(await p.getByText('完成今日学习',{exact:true}).count(),1)
      await first.getByText('今日已完成 · 撤销').click()
      await first.getByText('完成今日学习').waitFor()
      for(let i=0;i<5;i++){
        await p.reload()
        await p.waitForSelector('.tracks')
      }
      await p.close()
      p=await context.newPage()
      p.on('pageerror',e=>errors.push(e.message))
      const home='http://127.0.0.1:8038/'
      await p.goto(home)
      await p.waitForSelector('.tracks')
      unavailable=true
      await p.reload()
      await p.getByText(/登录已保留/).waitFor()
      unavailable=false
      rejectOld=true
      await p.click('#sync')
      await p.waitForSelector('.tracks')
      assert.equal(rotations,1)
      assert.equal(passwords,1)
      const peer=await context.newPage()
      await peer.goto(home)
      await peer.waitForSelector('.tracks')
      assert.equal(rotations,1)
      console.log(width,'five reloads, reopen, 503 recovery and 401 token rotation passed')
      for(const [id,selector] of Object.entries({research:'.bar button',lab:'.labIntro',atelier:'.artbar',atlas:'.indexList',library:'.indexList',study:'.tracks'})){
        await p.click('#'+id+'Tab')
        await p.waitForSelector(id==='study'?selector:'#research '+selector)
        if(id==='library'||id==='atlas'){
          const search=p.getByRole('searchbox',{name:'搜索个人目录'})
          await search.fill('xaa-l002b')
          const lesson=p.locator('.indexList a[href="'+subjects.XAA.lessons[0].url+'"]')
          await lesson.waitFor({state:'visible'})
          await search.fill('')
        }
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+id)
      }
      const plan=p.locator('.tracks .planEdit').first()
      await plan.locator('summary').click()
      assert.equal(await plan.locator('select').first().inputValue(),'1')
      await plan.locator('select').last().selectOption(codes[2])
      assert((await plan.innerText()).includes('→'))
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await p.locator('.catalog > summary').first().click()
      await p.locator('.catalog .planEdit summary').first().click()
      await p.locator('.catalog .planEdit input').first().fill('https://example.org/')
      await p.locator('.catalog .planEdit button').first().click()
      await p.getByText('请使用对应平台的 HTTPS 链接。').waitFor()
      await p.click('#logout')
      await peer.waitForSelector('#login')
      await peer.close()
      await p.context().setOffline(true)
      await p.reload()
      await p.waitForSelector('#login')
      assert.deepEqual(errors,[])
      console.log(width,'six modules, session restore, logout and offline shell OK')
      await context.close()
    }
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
