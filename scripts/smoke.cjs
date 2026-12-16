const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const url=process.argv[2]||'https://kkieren999.github.io/SnorkelCast/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome'})
 try{
 const page=await browser.newPage({hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const bundle=fs.readFileSync('index.html','utf8').match(/src="([^"]+\.js)"/)[1]
 for(let i=0;i<10;i++){
 const res=await page.goto(url,{waitUntil:'domcontentloaded'})
 if(res.ok()&&(await res.text()).includes(bundle))break
 await page.waitForTimeout(8000)
 }
 assert.ok((await page.content()).includes(bundle))
 const panel=page.locator('.runoff')
 await panel.waitFor()
 assert.match(await panel.innerText(), /Blue light at 3 m/)
 const depth=panel.getByRole('slider')
 await depth.press('ArrowRight')
 assert.match(await panel.innerText(), /Blue light at 4 m/)
 await panel.locator('summary').click()
 assert.match(await panel.innerText(), /264,112/)
 await panel.locator('summary').click()
 await page.locator('.localpanel').filter({hasText:/Measured/}).waitFor()
 console.log(bundle,await panel.innerText(),await page.locator('.warning').innerText())
 assert.equal(await page.locator('.hit').count(),24)
 for(const width of [1440,768,390]){
 await page.setViewportSize({width,height:960})
 assert.equal(await page.evaluate(()=>document.body.scrollWidth),width)
 }
 await page.locator('.hit').nth(6).tap()
 assert.match(await page.locator('.metrics').innerText(),/6 am/)
 await page.getByRole('button',{name:'Next day'}).click()
 assert.equal(await page.locator('.week button').nth(1).getAttribute('aria-pressed'),'true')
 await page.getByRole('button',{name:'Kirra Reef'}).click()
 await page.getByRole('button',{name:'Palm Beach Reef'}).click()
 assert.equal(await panel.count(),0)
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
