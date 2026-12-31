from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True)
 t=b.new_page(viewport={'width':1280,'height':860},offline=True)
 t.set_default_timeout(3000)
 errors=[]
 t.on("pageerror",lambda e:errors.append(str(e)))
 t.on('dialog',lambda d:d.accept())
 t.goto((Path(__file__).resolve().parents[3] / "SB-Academy-v2-local.html").resolve().as_uri())
 t.wait_for_timeout(300)
 t.select_option('#lang','en')
 t.click('#admin')
 def action(label):t.get_by_text(label,exact=False).first.click()
 action('Packages & Series')
 import base64
 def preview_image(color):
  data=t.evaluate("""color=>{
   const canvas=document.createElement('canvas');
   const ctx=canvas.getContext('2d');
   ctx.fillStyle=color;ctx.fillRect(0,0,300,150);
   return canvas.toDataURL().split(',')[1]
  }""",color)
  editor.locator('input[type=file]').set_input_files({'name':'cover.png','mimeType':'image/png','buffer':base64.b64decode(data)})
  editor.get_by_role('button',name='Replace image').wait_for()
 editor=t.locator('.sb-thumbnail-editor').first
 editor.locator('summary').click()
 assert editor.locator('.sb-cover svg').count()==1
 preview_image('green')
 original=editor.locator('img').get_attribute('src')
 preview_image('blue')
 t.wait_for_function("old=>document.querySelector('.sb-thumbnail-editor img').src!==old",arg=original)
 replacement=editor.locator('img').get_attribute('src')
 t.click('#student')
 t.locator('.sb-cover-custom img').wait_for()
 assert t.locator('.sb-cover-custom img').get_attribute('src')==replacement
 t.click('#admin')
 action('Packages & Series')
 editor.locator('summary').click()
 editor.get_by_role('button',name='Restore automatic design').click()
 assert editor.locator('.sb-cover svg').count()==1
 preview_image('green')
 t.reload()
 t.locator('.sb-cover svg').first.wait_for()
 assert t.locator('.sb-cover-custom').count()==0
 print('Local thumbnail preview, replacement, reset and reload passed')
 t.select_option('#lang','en')
 t.click('#admin')
 action('Packages & Series')
 t.get_by_label('Algebra access').select_option('paid')
 assert t.get_by_text('Save pricing').first.is_disabled()
 t.get_by_label('Algebra price in rupees').fill('320')
 action('Save pricing')
 t.get_by_text('PAID • ₹320').wait_for()
 print('Pricing saved, no implicit price')
 t.locator('summary').first.click()
 t.get_by_label('Student access for Algebra').fill('demo')
 action('Grant access')
 t.get_by_role('button',name='Revoke access',exact=True).first.wait_for()
 print('Grant applied')
 action('Video Management')
 action('Review & edit')
 for label,val in zip(['Class','category','chapter'],['6','Algebra','Linear']): t.get_by_label(label,exact=True).fill(val)
 t.get_by_label('Algebra',exact=True).check()
 t.get_by_role('button',name='Publish',exact=True).click()
 t.get_by_text('Video saved.').first.wait_for()
 print('Video published to package')
 action('Categories, Notices & App')
 t.get_by_label('Email',exact=True).fill('support@example.invalid')
 t.get_by_label('WhatsApp with country code').fill('910000000000')
 action('Save support contacts')
 t.get_by_text('free_tests',exact=True).locator('..').locator('button').click()
 t.get_by_text('OFF',exact=True).first.wait_for()
 t.click('#student')
 t.get_by_text('Demo lesson',exact=True).first.wait_for()
 assert t.get_by_text('Free tests',exact=True).count()==0
 print('Student catalog and video visibility pass')
 for width in [390,320,1280]:
  t.set_viewport_size({'width':width,'height':820})
  t.wait_for_timeout(240)
  print(width,t.evaluate("document.documentElement.scrollWidth"))
  assert t.evaluate("document.documentElement.scrollWidth")<=width
 t.get_by_text('Demo lesson',exact=True).first.click()
 assert 'youtube-nocookie.com/embed/' in t.locator('iframe').get_attribute('src')
 t.get_by_role('button',name='Close',exact=True).click()
 t.click('#admin')
 action('Packages & Series')
 t.locator('summary').first.click()
 t.get_by_role('button',name='Revoke access',exact=True).click()
 t.get_by_role('button',name='Revoke access',exact=True).first.wait_for(state='hidden')
 t.click('#student')
 t.get_by_text('Buy ₹320').first.wait_for()
 assert t.get_by_text('Demo lesson',exact=True).count()==0
 print('Revoke and paid price passed')
 t.locator('.sb-shortcuts').get_by_text('Help & support').click()
 t.locator('a[href="mailto:support@example.invalid"]').wait_for()
 t.locator('a[href="https://wa.me/910000000000"]').wait_for()
 print('Contact links passed')
 t.click('#student')
 for lang in ['hi','bn','en']:
  t.select_option('#lang',lang)
  t.set_viewport_size({'width':360,'height':760})
  t.wait_for_timeout(160)
  assert t.evaluate('document.documentElement.scrollWidth')<=360
 print('Three locales passed')
 b.close()
 assert not errors,errors
