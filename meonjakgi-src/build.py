import sys,re,subprocess
tag=sys.argv[1]
t=open('template.html',encoding='utf8').read()
import os
# 데이터(#92): data.xlsx가 있으면 엑셀을, 없으면 예전처럼 questions.js·cards.js·glossary.js를 읽는다
D=None
XL=sys.argv[2] if len(sys.argv)>2 else 'data.xlsx'  # 시험 때만 다른 엑셀을 가리킨다: python3 build.py 태그 시험용.xlsx
if os.path.exists(XL):
    import xlsxdata
    try: D=xlsxdata.load(XL)
    except xlsxdata.DataError as e: print(e);sys.exit(1)
    data,gl=xlsxdata.to_js(D)
    print(XL+':',len(D['QUESTIONS']),'문항,',len(D['CARDS']),'카드,',len(D['GLOSSARY']),'용어')
    for w in D.get('WARN',[]): print('경고:',w)
else:
    data=open('questions.js',encoding='utf8').read()+'\n'+open('cards.js',encoding='utf8').read()
    gl=open('glossary.js',encoding='utf8').read()
    print('data.xlsx 없음 → JS 파일 사용')
html=t.replace('/*__DATA__*/',data).replace('/*__GLOSSARY__*/',gl).replace('__BUILD__',tag)
# 온라인 이의제기(261206b): Primer 공용 Supabase 주소와 공개(publishable) 키. 파일이 없으면 빈 값 → 사이트는 예전처럼 복사로 보낸다
OBJ={'url':'','key':''}
if os.path.exists('primer_supabase.json'):
    OBJ.update(__import__('json').load(open('primer_supabase.json',encoding='utf8')))
    if OBJ['key'].startswith('sb_secret') or 'service_role' in OBJ['key']: print('primer_supabase.json에 비밀 키가 들어 있어요. 공개(publishable) 키로 바꿔 주세요.');sys.exit(1)
print('온라인 이의제기:', '켜짐' if OBJ['url'] and OBJ['key'] else '꺼짐(primer_supabase.json 없음)')
html=html.replace('__OBJ_URL__',OBJ['url']).replace('__OBJ_KEY__',OBJ['key'])
# 사전 점검: 어느 카드의 해설·알고 가기에도 안 나오는 표기 출력
import json
if D:
    txt=' '.join(c['ex']+' '+c['more'] for c in D['CARDS'])
    miss=[g['t'] for g in D['GLOSSARY'] if not any(f in txt for f in g.get('m',[g['t']]))]
    print('glossary',len(D['GLOSSARY']),'entries; not found in cards:',miss or 'none')
else:
  try:
    out_js=subprocess.run(['node','-e',"const fs=require('fs');const C=new Function(fs.readFileSync('cards.js','utf8')+';return CARDS')();const G=new Function(fs.readFileSync('glossary.js','utf8')+';return GLOSSARY')();const txt=C.map(c=>c.ex+' '+c.more).join(' ');const miss=G.filter(g=>!(g.m||[g.t]).some(f=>txt.includes(f))).map(g=>g.t);console.log(JSON.stringify({n:G.length,miss}))"],capture_output=True,text=True).stdout
    r=json.loads(out_js);print('glossary',r['n'],'entries; not found in cards:',r['miss'] or 'none')
  except Exception as e: print('glossary check skipped',e)
html=html.replace('<meta name="claude:viewport-fit-sides" content="cover">\n','')
head=('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n'
 '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
 '<meta name="description" content="이번 기말고사 과목별 정리본과 예상 문제를 모았어요">\n'
 '<meta property="og:type" content="website">\n<meta property="og:site_name" content="Primer">\n<meta property="og:title" content="Primer 먼작기">\n<meta property="og:description" content="이번 기말고사 과목별 정리본과 예상 문제를 모았어요">\n<meta property="og:url" content="https://minj725.github.io/primer/meonjakgi/">\n<meta property="og:image" content="https://minj725.github.io/primer/primer-logo.png">\n'
 '<script>try{var K="primer_theme_v1",O="mjk-biochem-theme-v1",o=localStorage.getItem(O);if(o!==null){if(localStorage.getItem(K)===null&&(o==="dark"||o==="light"))localStorage.setItem(K,o);localStorage.removeItem(O)}}catch(e){}try{var q=location.search.match(/[?&]theme=(dark|light)/),s=q?q[1]:localStorage.getItem("primer_theme_v1");if(s!=="dark"&&s!=="light")s=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(s==="dark")document.documentElement.dataset.theme="dark"}catch(e){}</script>\n'
 '<style>body{margin:0}[hidden]{display:none!important}:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}</style>\n'
 # 방문 집계(#85): GoatCounter. canonical은 주소 뒤 꼬리표(?go=br&ref=…)가 페이지를 가르지 않게 하고, ref 꼬리표는 유입 경로로 기록한다. 홍보 녹화(?promo)는 세지 않는다
 '<link rel="canonical" href="https://minj725.github.io/primer/meonjakgi/">\n'
 '<script>window.goatcounter={referrer:function(d){return goatcounter.get_query("ref")||d}};try{if(/[?&]promo(=|&|$)/.test(location.search))window.goatcounter.no_onload=true}catch(e){}</script>\n'
 '<script data-goatcounter="https://primer.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>\n')
i=html.index('<div class="wrap" id="app"></div>')
out=head+html[:i]+'</head>\n<body>\n'+html[i:]+'\n</body>\n</html>\n'
import base64
ico=base64.b64encode(open('assets/icon-180.png','rb').read()).decode()
out=out.replace('<meta charset="utf-8">\n','<meta charset="utf-8">\n<link rel="apple-touch-icon" href="data:image/png;base64,'+ico+'">\n<link rel="icon" type="image/png" href="data:image/png;base64,'+ico+'">\n<meta name="apple-mobile-web-app-title" content="먼작기">\n',1)
fn=f'biochemistry-nje-{tag}.html'
os.makedirs('out',exist_ok=True)  # 맥 폴더에는 out이 없을 수 있다
open('out/'+fn,'w',encoding='utf8').write(out)
print(fn,len(out))
