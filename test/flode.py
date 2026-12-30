# Kör med en server på repots rot: python3 -m http.server 8791, sedan python3 test/flode.py [dator|mobil]
import sys,re,os,datetime
from playwright.sync_api import sync_playwright
U='http://localhost:8791/'; UT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'skott','')
os.makedirs(UT,exist_ok=True)
fel=[]
def ok(n,v):
    print(('ok  ' if v else 'FEL ')+n); 
    if not v: fel.append(n)
def nasta(veckodag,om=20):
    d=datetime.date.today()+datetime.timedelta(om)
    while d.weekday()!=veckodag: d+=datetime.timedelta(1)
    return d
def tal(t): return t.replace('\xa0',' ')
def fokus(pg): return pg.evaluate("()=>{const e=document.activeElement;return [e.dataset.gor||'',e.dataset.id||'',e.dataset.flik||'',e.tagName]}")
def kundsida(c,kon,url):
    k=c.new_page(); k.on('pageerror',lambda e:kon.append(str(e))); k.goto(U+url); return k
def extra(c,namn,adm,kon):
    fre=nasta(4); man=fre+datetime.timedelta(3); son=fre+datetime.timedelta(2)
    k=kundsida(c,kon,f'boka.html?grupp=A&from={fre}&to={son}'); k.wait_for_selector('#bHelgTa')
    erb=tal(k.inner_text('.helgval p')); ok(namn+' helg erbjuds, inte vald','950 kr' in erb and '1 060 kr' in tal(k.inner_text('.s-tot')))
    k.click('#bHelgTa'); ok(namn+' helg vald',k.input_value('#bTo')==str(man) and '950 kr' in tal(k.inner_text('.s-tot')) and '07:00' in k.inner_text('.helgval'))
    k.screenshot(path=UT+namn+'-11-helg.png',full_page=True)
    k.click('#bHelgBort'); ok(namn+' helg borttagen',k.input_value('#bTo')==str(son) and '1 060 kr' in tal(k.inner_text('.s-tot')))
    k.click('#bHelgTa'); k.fill('#bTo',str(fre+datetime.timedelta(4))); ok(namn+' helg nollas vid nytt datum',k.locator('#bHelgBort').count()==0)
    k.fill('#bTo',str(son)); k.click('#bHelgTa'); ok(namn+' självrisk visar skillnad','+180 kr' in tal(k.inner_text('#lSelf')) and 'Fria km, ' in k.inner_text('#lFri'))
    ok(namn+' ung förare nämns','under 24' in k.inner_text('.sumfine'))
    k.fill('#bNamn','Helg Kund'); k.fill('#bTel','070-174 06 60'); k.fill('#bEpost','fel'); k.click('#bSubmit'); k.wait_for_selector('#bErr:not([hidden])'); ok(namn+' e-post kontrolleras','e-post' in k.inner_text('#bErr'))
    k.fill('#bEpost',''); k.click('#bSubmit'); k.wait_for_selector('.klart'); nr=re.search(r'HC-\d+',k.inner_text('.klart')).group()
    ok(namn+' bilden på bekräftelsen har rätt form',k.evaluate("()=>{const r=document.querySelector('.k-bild img').getBoundingClientRect();return Math.abs(r.width/r.height-1.5)<.05}"))
    ok(namn+' villkor i bekräftelsen','07:00' in k.inner_text('.helgvillkor') and 'bokning='+nr in k.url)
    k.reload(); k.wait_for_selector('.klart'); ok(namn+' omladdning visar samma bokning',nr in k.inner_text('.klart'))
    k.click('#kAv'); ok(namn+' avboka kräver två klick',k.inner_text('#kAv')=='Ja, avboka' and 'avbokad' not in k.inner_text('#kRub'))
    k.click('#kAv'); k.wait_for_selector('#kAv',state='detached'); k.reload(); k.wait_for_selector('.klart'); ok(namn+' avbokad även efter omladdning','avbokad' in k.inner_text('#kRub'))
    k.click('.nav-cta'); k.wait_for_selector('.bilrad.on'); ok(namn+' ny tom bokning',k.input_value('#bNamn')=='' and 'bokning=' not in k.url)
    d=kundsida(c,kon,'boka.html?kanal=disk&grupp=E'); d.wait_for_selector('.bilrad.on')
    ok(namn+' grupp E väljer en E-rad',d.get_attribute('.bilrad.on','data-g') in ('E9','ES') and d.inner_text('.boka h1')=='Ny bokning i disken')
    d.fill('#bFrom',str(nasta(1,45))); d.fill('#bTo',str(nasta(1,45))); d.click('.bilrad[data-g=ES]'); d.fill('#bNamn','Disk Kund'); d.fill('#bTel','070-174 06 61'); d.click('#bSubmit'); d.wait_for_selector('.klart')
    nr2=re.search(r'HC-\d+',d.inner_text('.klart')).group()
    b=d.evaluate(f"()=>HC.state().bokningar.find(b=>b.id==='{nr2}')"); ok(namn+' disk: kanal, ny, typ',b['kanal']=='disk' and b['ny']==False and b['typ']=='Skåp' and 'reserverad för Disk Kund' in d.inner_text('.k-ing'))
    # full 9-sits byts aldrig tyst mot skåp
    dag9=str(nasta(1,52)); d.evaluate(f"()=>HC.book({{group:'E',typ:'9-sits',from:'{dag9}',to:'{dag9}',km:1,namn:'Nio Kund',tel:'0701740664',kanal:'disk',ny:false}})")
    for g in ('E9','E'):
        d.goto(d.url.split('boka.html')[0]+f'boka.html?grupp={g}&from={dag9}&to={dag9}'); d.wait_for_selector('.bilrad.on'); ok(namn+f' full 9-sits via {g} sägs, byts inte',d.get_attribute('.bilrad.on','data-g')=='E9' and 'Fullbokad' in d.inner_text('#bSummary') and d.is_disabled('#bSubmit'))
    # fokus tillbaka efter stängd dialog
    adm.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())")
    adm.click('[data-flik=idag]'); kn=adm.locator('[data-gor=ut]').first; ident=kn.get_attribute('data-id'); kn.click(); adm.wait_for_selector('#dForm'); adm.keyboard.press('Escape'); adm.wait_for_selector('#dlg',state='detached'); adm.wait_for_timeout(100)
    ok(namn+' fokus tillbaka på knappen',fokus(adm)[:2]==['ut',ident])
    # bränslevarning
    adm.click('[data-flik=idag]'); adm.locator('[data-gor=in]').first.click(); adm.wait_for_selector('#dBr'); ok(namn+' bränsle börjar på utlämningens',adm.input_value('#dBr')=='Full' and adm.is_hidden('#dBrVarn'))
    adm.select_option('#dBr','1/2'); ok(namn+' bränslevarning',adm.is_visible('#dBrVarn') and adm.input_value('#dOt')=='Drivmedel')
    adm.fill('#dKm',str(int(adm.input_value('#dKmUt'))+90000)); adm.screenshot(path=UT+namn+'-12-bransle.png')
    adm.click('#dForm button[type=submit]'); adm.wait_for_selector('#dFel:not([hidden])'); ok(namn+' orimlig sträcka frågar','Stämmer' in adm.inner_text('#dFel'))
    ut=adm.input_value('#dKmUt'); adm.click('#dRatta'); adm.fill('#dKmUt',''); ok(namn+' tomt rättafält ger inget pris',adm.locator('#dPris .d-tot').count()==0 and adm.is_hidden('#dFel'))
    adm.fill('#dKmUt',str(int(ut)-1)); ok(namn+' för lågt utlämningsvärde ger inget pris',adm.locator('#dPris .d-tot').count()==0)
    adm.fill('#dKmUt',ut); ok(namn+' rätt värde ger pris igen',adm.locator('#dPris .d-tot').count()==1)
    adm.click('#dForm button[type=submit]'); adm.wait_for_selector('#dOkF'); ok(namn+' andra klicket godtar',True); adm.keyboard.press('Escape'); adm.wait_for_selector('#dlg',state='detached'); adm.wait_for_timeout(100)
    ok(namn+' fokus på fliken när knappen är borta',fokus(adm)[2]=='idag')
    # bil ur drift med bokning
    bil=adm.evaluate(f"()=>HC.state().bokningar.find(b=>b.id==='{nr2}').bil")
    adm.click('[data-flik=bilar]'); adm.click(f'button.kalbil[data-id="{bil}"]'); adm.wait_for_selector('#dV'); ok(namn+' säger hur många som flyttas',bool(re.search(r'flyttas \d+ kommande bokning',adm.inner_text('#dlg'))))
    adm.click('#dV'); adm.wait_for_selector('.d-rub'); ok(namn+' visar flyttad bokning','Flyttade' in adm.inner_text('#dlg') and nr2 in adm.inner_text('#dlg')); adm.screenshot(path=UT+namn+'-13-urdrift.png')
    adm.keyboard.press('Escape'); adm.wait_for_selector('#dlg',state='detached'); adm.wait_for_timeout(100); ok(namn+' fokus på bilen',fokus(adm)[:2]==['bil',bil])
    # prislistans dialog
    pr=kundsida(c,kon,'priser.html'); pr.focus('tbody tr[data-g=C]'); pr.keyboard.press('Enter'); pr.wait_for_selector('dialog.modal[open]')
    ok(namn+' fokus in i rutan',pr.evaluate("()=>modal.contains(document.activeElement)"))
    for i in range(4): pr.keyboard.press('Tab')
    ok(namn+' Tab stannar i rutan',pr.evaluate("()=>modal.contains(document.activeElement)")); pr.screenshot(path=UT+namn+'-14-pris.png')
    pr.keyboard.press('Escape'); ok(namn+' Esc stänger och fokus tillbaka',pr.evaluate("()=>!modal.open && document.activeElement.dataset.g==='C'"))
def trasigt(br,namn,vp,touch):
    c=br.new_context(viewport=vp,has_touch=touch,locale='sv-SE'); kon=[]
    c.add_init_script("localStorage.setItem('hc_demo_v3','{\"v\":3,\"bilar\":7'); Storage.prototype.setItem=function(){throw new Error('full')}")
    k=kundsida(c,kon,'boka.html'); k.wait_for_selector('.bilrad.on'); k.fill('#bNamn','Test'); k.fill('#bTel','0701740662'); k.click('#bSubmit'); k.wait_for_selector('#bErr:not([hidden])')
    ok(namn+' trasig lagring: sidan ritas, bokningen säger ifrån','kunde inte sparas' in k.inner_text('#bErr') and k.locator('.bilrad').count()==8 and not kon); c.close()
def mandag(br,namn,vp,touch):
    c=br.new_context(viewport=vp,has_touch=touch,locale='sv-SE',timezone_id='Europe/Stockholm'); kon=[]
    fre=nasta(4); man=fre+datetime.timedelta(3)
    c.clock.set_system_time(datetime.datetime.combine(fre,datetime.time(15,0)))
    a=kundsida(c,kon,'admin.html'); a.fill('#pin','1234'); a.click('#pinForm button'); a.wait_for_selector('.alage')
    nr=a.evaluate(f"()=>HC.book({{group:'A',from:'{fre}',to:'{man}',helg:true,km:100,namn:'Helg Hyra',tel:'0701740663'}}).then(b=>b.id)")
    a.click('[data-flik=bok]'); a.click(f'.mini[data-gor=ut][data-id={nr}]'); a.wait_for_selector('#dForm'); ok(namn+' villkor vid utlämning','07:00' in a.inner_text('#dVillkor') and a.input_value('#dAter')==str(man))
    a.fill('#sNamn','Helg Hyra'); km=int(a.input_value('#dKm')); a.screenshot(path=UT+namn+'-15-ut-helg.png'); a.click('#dUt'); a.wait_for_selector('#dlg',state='detached')
    c.clock.set_system_time(datetime.datetime.combine(man,datetime.time(8,0))); a.reload(); a.wait_for_selector('.alage')
    a.click(f'.mini[data-gor=in][data-id={nr}]'); a.wait_for_selector('#dSen'); a.fill('#dKm',str(km+100)); fore=tal(a.inner_text('#dPris .d-tot b')); a.check('#dSen'); efter=tal(a.inner_text('#dPris .d-tot b'))
    ok(namn+f' kom efter 07:00 räknar om ({fore} till {efter})',fore!=efter and '950' in fore); a.screenshot(path=UT+namn+'-16-in-helg.png')
    # försenad utlämning
    nr3=a.evaluate(f"()=>HC.book({{group:'B',from:'{man}',to:'{man}',km:100,namn:'Sen Kund',tel:'0701740664'}}).then(b=>b.id)")
    c.clock.set_system_time(datetime.datetime.combine(man+datetime.timedelta(1),datetime.time(9,0))); a.reload(); a.wait_for_selector('.alage')
    a.click('[data-flik=bok]'); a.click(f'.mini[data-gor=ut][data-id={nr3}]'); a.wait_for_selector('#dAter'); ok(namn+' passerad återlämning kräver nytt datum',a.input_value('#dAter')=='' and 'senare än bokat' in a.inner_text('#dlg'))
    ok(namn+' inga fel måndag '+str(kon[:2]),not kon); c.close()
def bredder(br,namn,vp,touch):
    if namn!='dator': return
    c=br.new_context(viewport={'width':1440,'height':900},locale='sv-SE'); pg=c.new_page(); ute=[]
    pg.goto(U+'admin.html'); pg.fill('#pin','1234'); pg.click('#pinForm button'); pg.wait_for_selector('.alage')
    def mat(n):
        d=pg.evaluate('document.documentElement.scrollWidth-innerWidth')
        if d>0: ute.append(f'{n} {d}px')
    for w in (390,768,1440,1920,2560):
        pg.set_viewport_size({'width':w,'height':900})
        for s in ['index','bilar','priser','boka','avtalskund','forsakringshyra','kontakt']:
            pg.goto(U+s+'.html'); pg.wait_for_timeout(120); mat(f'{w} {s}')
            if s=='boka':
                pg.screenshot(path=UT+f'w{w}-boka.png',full_page=w not in (1920,2560))
                if w>=1900: pg.screenshot(path=UT+f'w{w}-boka.png')
            elif w in (390,1440): pg.screenshot(path=UT+f'w{w}-{s}.png',full_page=True)
        pg.goto(U+'admin.html'); pg.wait_for_selector('.alage')
        for t in ['idag','bok','bilar','fakt']:
            pg.click(f'[data-flik={t}]'); mat(f'{w} admin {t}')
            if w in (390,1440): pg.screenshot(path=UT+f'w{w}-admin-{t}.png',full_page=True)
        for sel in ('[data-gor=ut]','[data-gor=in]'):
            pg.click('[data-flik=idag]'); pg.locator(sel).first.click(); pg.wait_for_selector('#dForm'); mat(f'{w} {sel}')
            d=pg.evaluate("()=>{const d=document.getElementById('dlg');return d.scrollWidth-d.clientWidth}")
            if d>0: ute.append(f'{w} dialog {sel} {d}px')
            if w in (390,1440):
                pg.set_viewport_size({'width':w,'height':1900}); pg.screenshot(path=UT+f'w{w}-dlg-{sel[10:-1]}.png'); pg.set_viewport_size({'width':w,'height':900})
            pg.keyboard.press('Escape'); pg.wait_for_selector('#dlg',state='detached')
    ok('inget sticker ut i sidled '+str(ute),not ute); c.close()
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome')
    for namn,vp,touch in [('dator',{'width':1440,'height':900},False),('mobil',{'width':390,'height':844},True)]:
        if len(sys.argv)>1 and namn!=sys.argv[1]: continue
        c=br.new_context(viewport=vp,has_touch=touch,locale='sv-SE',timezone_id='Europe/Stockholm'); kon=[]
        c.on('console',lambda m:kon.append(m.text) if m.type=='error' else None)
        adm=c.new_page(); adm.on('pageerror',lambda e:kon.append(str(e))); adm.goto(U+'admin.html'); adm.fill('#pin','1234'); adm.click('#pinForm button'); adm.wait_for_selector('.alage')
        adm.screenshot(path=UT+namn+'-1-idag.png',full_page=True)
        k=c.new_page(); k.on('pageerror',lambda e:kon.append(str(e))); k.goto(U+'index.html'); k.wait_for_timeout(300); k.screenshot(path=UT+namn+'-2-start.png')
        if touch:
            k.click('.menyknapp'); ok(namn+' meny öppnas',k.is_visible('.navlinks a')); k.screenshot(path=UT+namn+'-2b-meny.png'); k.click('.menyknapp')
        k.click('.hbok button'); k.wait_for_selector('.bilrad.on'); k.screenshot(path=UT+namn+'-3-boka.png',full_page=True)
        sm=k.inner_text('.kassa'); ok(namn+' pris från start','530' in k.inner_text('.s-tot') and 'undefined' not in sm and 'NaN' not in sm)
        ok(namn+' F fullbokad',k.inner_text('.bilrad[data-g=F] .b-ledig')=='Fullbokad' and k.is_disabled('.bilrad[data-g=F] input'))
        fore=k.inner_text('.bilrad[data-g=B] .b-ledig'); k.click('.bilrad[data-g=B]')
        k.click('#bSubmit'); k.wait_for_selector('#bErr:not([hidden])',timeout=3000); ok(namn+' namn krävs','namn' in k.inner_text('#bErr'))
        k.fill('#bNamn','Test <b>Kund</b>'); k.fill('#bTel','070-174 06 50'); k.click('#bSubmit'); k.wait_for_selector('.klart'); k.screenshot(path=UT+namn+'-4-klart.png',full_page=True)
        nr=re.search(r'HC-\d+',k.inner_text('.klart')).group()
        adm.wait_for_selector('.toast',timeout=3000); ok(namn+' syns i disken utan omladdning',nr in adm.inner_text('#vy') and 'Test <b>Kund</b>' in adm.inner_text('.toast')); adm.screenshot(path=UT+namn+'-5-ny.png')
        k2=c.new_page(); k2.goto(U+'boka.html'); k2.wait_for_selector('.bilrad.on'); print('   B före/efter:',fore,'->',k2.inner_text('.bilrad[data-g=B] .b-ledig')); ok(namn+' en färre ledig',fore!=k2.inner_text('.bilrad[data-g=B] .b-ledig'))
        adm.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())")
        adm.locator(f'[data-gor=ut][data-id={nr}]').first.click(); adm.wait_for_selector('#dForm'); bx=adm.locator('#sign'); bx.scroll_into_view_if_needed(); b=bx.bounding_box()
        adm.mouse.move(b['x']+40,b['y']+50); adm.mouse.down(); [adm.mouse.move(b['x']+40+i*9,b['y']+40+(i%4)*12) for i in range(22)]; adm.mouse.up()
        adm.screenshot(path=UT+namn+'-6-ut.png'); km=int(adm.input_value('#dKm')); adm.click('#dForm button[type=submit]'); adm.wait_for_selector('#dlg',state='detached')
        adm.click('[data-flik=bok]'); adm.fill('#aSok',nr); adm.wait_for_timeout(100); adm.click(f'[data-gor=in][data-id={nr}]'); adm.wait_for_selector('#dKm')
        adm.fill('#dKm',str(km+250)); adm.fill('#dOt','Drivmedel'); adm.fill('#dOk','300'); adm.screenshot(path=UT+namn+'-7-in.png'); pris=adm.inner_text('#dPris .d-tot b'); print('   slutpris',pris)
        adm.click('#dForm button[type=submit]'); adm.wait_for_selector('#dOkF'); ok(namn+' utkast samma belopp',pris in adm.inner_text('#dlg')); adm.screenshot(path=UT+namn+'-8-faktura.png'); adm.click('#dOkF'); adm.wait_for_selector('.varning.ok'); adm.keyboard.press('Escape'); adm.wait_for_selector('#dlg',state='detached')
        adm.click('[data-flik=fakt]'); adm.wait_for_timeout(100); adm.screenshot(path=UT+namn+'-9-fakt.png'); adm.click('[data-flik=bilar]'); adm.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())"); adm.screenshot(path=UT+namn+'-10-bilar.png',full_page=True)
        # kapplöpning: två flikar om samma sista bil
        a,b2=c.new_page(),c.new_page()
        for pg in (a,b2): pg.goto(U+'boka.html?grupp=G'); pg.wait_for_selector('.bilrad.on'); pg.fill('#bNamn','Race'); pg.fill('#bTel','0701740651')
        r=a.evaluate("()=>{const H=HC,t=H.idag();const o={group:'G',from:t,to:t,namn:'R',tel:'0701740651'};return Promise.allSettled([1,2,3,4].map(()=>H.book(o))).then(x=>x.map(y=>y.status+(y.reason?y.reason.kod:'')))}"); print('   ',r); ok(namn+' bara en får sista G',r.count('fulfilled')==1)
        b2.wait_for_timeout(300); ok(namn+' andra fliken visar fullbokad',b2.inner_text('.bilrad[data-g=G] .b-ledig')=='Fullbokad' and b2.is_disabled('#bSubmit'))
        for s in ['index','bilar','priser','boka','avtalskund','forsakringshyra','kontakt','admin']:
            a.goto(U+s+'.html'); a.wait_for_timeout(150); w=a.evaluate('document.documentElement.scrollWidth-innerWidth'); 
            if w>0: ok(f'{namn} {s} sticker ut {w}px',False)
        for t in ['idag','bok','bilar','fakt']:
            adm.click(f'[data-flik={t}]'); w=adm.evaluate('document.documentElement.scrollWidth-innerWidth')
            if w>0: ok(f'{namn} personal {t} sticker ut {w}px',False)
        extra(c,namn,adm,kon)
        ok(namn+' inga konsolfel '+str(kon[:3]),not kon)
        c.close()
        for fn in (trasigt,mandag,bredder): fn(br,namn,vp,touch)
print('FEL:',fel)
