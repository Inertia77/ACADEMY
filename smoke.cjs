const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const codes=Array.from({length:29},(_,i)=>'X'+String.fromCharCode(65+Math.floor(i/26),65+i%26))
const subjects=Object.fromEntries(codes.map(c=>[c,{name:'测试学科',group:'测试组',url:'https://app.notion.com/',drive:'https://drive.google.com/',lessons:[]}]))
const tracks=['LANGUAGE','KNOWLEDGE'].map((id,i)=>({id,history:[],codes:Array.from({length:i?200:40},(_,n)=>codes[i?10+n%19:n%10])}))
async function run(){
  const b=await chromium.launch({channel:'chrome',headless:true})
  try{
    for(const width of [360,390,1280]){
      const p=await b.newPage({viewport:{width,height:820}})
      p.setDefaultTimeout(6000)
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      await p.route('https://*.supabase.co/**',route=>{
        const path=new URL(route.request().url()).pathname
        return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},json:path.includes('/token')?{access_token:'demo',expires_in:600}:path.includes('academy_tracks')?{date:'2026-12-28',subjects,tracks}:[]})
      })
      await p.goto('http://127.0.0.1:8038/')
      await p.fill('#login input[type=email]','test@example.invalid')
      await p.fill('#login input[type=password]','fixture')
      await p.check('#keep')
      await p.click('#login button')
      await p.waitForSelector('.tracks')
      await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
      await p.reload()
      await p.waitForSelector('.tracks')
      for(const [id,selector] of Object.entries({research:'.bar button',lab:'.labIntro',atelier:'.artbar',atlas:'.indexList',library:'.indexList',study:'.tracks'})){
        await p.click('#'+id+'Tab')
        await p.waitForSelector(id==='study'?selector:'#research '+selector)
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+id)
      }
      await p.click('#logout')
      await p.context().setOffline(true)
      await p.reload()
      await p.waitForSelector('#login')
      assert.deepEqual(errors,[])
      console.log(width,'six modules, session restore, logout and offline shell OK')
      await p.close()
    }
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
