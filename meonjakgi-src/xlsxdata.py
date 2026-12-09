# data.xlsx → WEEKS·QUESTIONS·CARDS·GLOSSARY (검사 포함). 오류가 있으면 시트·행을 알려 주고 멈춘다
import re
class DataError(Exception): pass
def load(path):
    try: from openpyxl import load_workbook
    except ImportError: raise DataError('data.xlsx를 읽으려면 openpyxl이 필요해요. 터미널에서: pip3 install openpyxl')
    wb=load_workbook(path,data_only=True);errs=[]
    def rows(name,head,opt=()):
        # opt: 없어도 되는 칸(옛 data.xlsx와 호환). 머리글이 없으면 그 칸은 모두 빈칸으로 읽는다
        if name not in wb.sheetnames: errs.append(f'[{name}] 시트가 없어요');return []
        ws=wb[name];h=[str(c.value or '').strip() for c in ws[1]]
        miss=[x for x in head if x not in h]
        if miss: errs.append(f'[{name}] 1행 머리글에 없는 칸: {miss}');return []
        out=[]
        for i,r in enumerate(ws.iter_rows(min_row=2,values_only=True),2):
            g=lambda k:(r[h.index(k)] if k in h and h.index(k)<len(r) else None)
            v={k:('' if g(k) is None else str(g(k)).replace('\r\n','\n')) for k in list(head)+list(opt)}
            if isinstance(g(head[1]),float): v[head[1]]=str(int(g(head[1])))
            if all(x.strip()=='' for x in v.values()): continue
            out.append((i,v))
        return out
    def num(s):
        s=s.strip();s=s[:-2] if s.endswith('.0') else s
        return int(s) if s.isdigit() else None
    W={};ORDER=[]
    def wkey(s):
        # 주차 값은 글자로 다룬다: '2', '7', '1+4'(여러 주차를 묶은 주차, 11/2). 숫자 셀 1.0 → '1'
        s=str(s).strip();s=s[:-2] if s.endswith('.0') else s
        return s if re.fullmatch(r'\d+(\+\d+)*',s) else None
    for i,r in rows('주차',['주차','파트','제목']):
        w=wkey(r['주차'])
        if w is None: errs.append(f'[주차] {i}행: 주차 "{r["주차"]}"는 숫자(또는 1+4처럼 +로 묶은 숫자)여야 해요');continue
        if w in W: errs.append(f'[주차] {i}행: 주차 "{w}"가 겹쳐요')
        if not r['파트'].strip() or not r['제목'].strip(): errs.append(f'[주차] {i}행: 파트·제목이 비었어요')
        W[w]={'part':r['파트'],'title':r['제목']};ORDER.append(w)
    def week(sh,i,s):
        w=wkey(s)
        if w is None or w not in W: errs.append(f'[{sh}] {i}행: 주차 "{s}"가 주차 시트에 없어요')
        return w
    Q=[];ids=set()
    for i,r in rows('문항',['id','주차','주제','출처','문제','보기1','보기2','보기3','보기4','보기5','정답','해설','근거','고정']):
        if not re.fullmatch(r'w\d+-\d+',r['id']): errs.append(f'[문항] {i}행: id "{r["id"]}"는 w1-01 꼴이어야 해요')
        if r['id'] in ids: errs.append(f'[문항] {i}행: id "{r["id"]}"가 겹쳐요')
        ids.add(r['id']);w=week('문항',i,r['주차'])
        for k in ['주제','출처','문제','해설','근거']:
            if not r[k].strip(): errs.append(f'[문항] {i}행: {k}이(가) 비었어요')
        c=[r[f'보기{n}'] for n in range(1,6)]
        while c and not c[-1].strip(): c.pop()
        if len(c)<2 or any(not x.strip() for x in c): errs.append(f'[문항] {i}행: 보기는 1번부터 빈칸 없이 2개 이상이어야 해요')
        a=num(r['정답'])
        if a is None or not 1<=a<=len(c): errs.append(f'[문항] {i}행: 정답 "{r["정답"]}"은 1~{len(c)} 사이 숫자여야 해요');a=1
        if r['고정'].strip() not in ('','O','o'): errs.append(f'[문항] {i}행: 고정 칸은 비우거나 O만 써요')
        q={'id':r['id'],'w':w,'topic':r['주제'],'src':r['출처'],'q':r['문제'],'c':c,'a':a-1,'ex':r['해설'],'ref':r['근거']}
        if r['고정'].strip(): q['fixed']=True
        Q.append(q)
    C=[];cids=set();WARN=[];meta={}  # meta: id → 검사에 쓰는 원본 칸
    NEWCOLS=['종류','세트','자리','틀렸을 때','근거 쪽','출처','난이도','오류 위험','검토']
    KINDS=('단일','세쌍둥이','쌍둥이','판단');REVS=('미검토','다시풀기 통과','Claude 확인','두 풀이 일치')  # 두 풀이 일치: 슬라이드로 확인 못 한 2026 CBT 선지를 두 독립 풀이가 일치로 확인(카드 채팅, 11/2)
    for i,r in rows('카드',['id','주차','문장','O/X','보기1','보기2','정답','해설','알고 가기','근거 문항'],NEWCOLS):
        if not re.fullmatch(r'b\d+-\d+',r['id']): errs.append(f'[카드] {i}행: id "{r["id"]}"는 b1-01 꼴이어야 해요')
        if r['id'] in cids: errs.append(f'[카드] {i}행: id "{r["id"]}"가 겹쳐요')
        cids.add(r['id']);w=week('카드',i,r['주차'])
        mnum=re.fullmatch(r'b\d+-(\d+)',r['id']);isnew=bool(mnum and int(mnum.group(1))>=101)  # 새 카드 = 번호 101 이상
        for k in ['문장','해설','알고 가기']:
            if not r[k].strip(): errs.append(f'[카드] {i}행: {k}이(가) 비었어요')
        kind=r['종류'].strip() or '단일';st=r['세트'].strip();pos=r['자리'].strip();miss=r['틀렸을 때'].strip();page=r['근거 쪽'].strip();rev=r['검토'].strip()
        # 근거: 옛 카드는 근거 문항이 필수, 새 카드는 근거 쪽이 있으면 근거 문항은 비워도 된다
        if r['근거 문항'].strip():
            if r['근거 문항'] not in ids: errs.append(f'[카드] {i}행: 근거 문항 "{r["근거 문항"]}"이 문항 시트에 없어요')
        elif not (isnew and page): errs.append(f'[카드] {i}행: 근거 문항이 비었어요')
        ox=r['O/X'].strip().upper();two=r['보기1'].strip() or r['보기2'].strip()
        c={'id':r['id'],'w':w,'s':r['문장']}
        if ox and two: errs.append(f'[카드] {i}행: O/X와 보기를 함께 쓸 수 없어요(하나만)')
        elif ox:
            if ox not in ('O','X'): errs.append(f'[카드] {i}행: O/X 칸은 O 또는 X만 써요')
            c['o']=ox=='O'
        elif two:
            a=num(r['정답'])
            if not (r['보기1'].strip() and r['보기2'].strip()): errs.append(f'[카드] {i}행: 2지선다는 보기1·보기2가 모두 필요해요')
            if a not in (1,2): errs.append(f'[카드] {i}행: 2지선다 정답은 1 또는 2예요');a=1
            c['c']=[r['보기1'],r['보기2']];c['a']=a-1
        else: errs.append(f'[카드] {i}행: O/X 또는 보기1·보기2 중 하나는 있어야 해요')
        c.update({'ex':r['해설'],'more':r['알고 가기']})
        if r['근거 문항'].strip(): c['from']=r['근거 문항']
        # ── 새 칸(#23 엔진 설계)
        if kind not in KINDS: errs.append(f'[카드] {i}행: 종류 "{kind}"는 단일·세쌍둥이·쌍둥이·판단 중 하나여야 해요')
        if kind in ('세쌍둥이','쌍둥이'):
            if not st: errs.append(f'[카드] {i}행: {kind}는 세트 칸이 필요해요')
            okpos=('A','B','C') if kind=='세쌍둥이' else ('1','2')
            if pos not in okpos: errs.append(f'[카드] {i}행: {kind}의 자리는 {"·".join(okpos)} 중 하나예요')
        else:
            if st: errs.append(f'[카드] {i}행: {kind} 카드는 세트 칸을 비워 두세요')
            if pos: errs.append(f'[카드] {i}행: {kind} 카드는 자리 칸을 비워 두세요')
        if len(r['문장'])>45:
            (errs if isnew else WARN).append(f'[카드] {i}행: 문장이 {len(r["문장"])}자예요(45자 이하)'+('' if isnew else ' — 옛 카드라 경고만 해요'))
        if len(miss)>25: errs.append(f'[카드] {i}행: 틀렸을 때가 {len(miss)}자예요(25자 이하)')
        if isnew and ('c' in c or kind=='판단') and not miss: errs.append(f'[카드] {i}행: 2지선다·판단 카드는 틀렸을 때 한 줄이 필요해요')
        if isnew and not page: errs.append(f'[카드] {i}행: 새 카드는 근거 쪽이 필요해요')
        lv=r['난이도'].strip()
        if lv and lv not in ('1','2','3'): errs.append(f'[카드] {i}행: 난이도는 1~3이에요')
        rk=r['오류 위험'].strip()
        if rk and rk not in ('낮음','중간','높음'): errs.append(f'[카드] {i}행: 오류 위험은 낮음·중간·높음 중 하나예요')
        if rev and rev not in REVS: errs.append(f'[카드] {i}행: 검토는 미검토·다시풀기 통과·Claude 확인·두 풀이 일치 중 하나예요(옛 카드는 비움)')
        if st and kind in ('세쌍둥이','쌍둥이'): c['set']=st
        if miss: c['miss']=miss
        if r['출처'].strip(): c['src']=r['출처'].strip()
        meta[r['id']]={'row':i,'kind':kind,'set':st,'pos':pos,'rev':rev,'c':c}
        C.append(c)
    # ── 세트 검사: 형제는 같은 주차, 세쌍둥이 정확히 3장(A·B·C), 쌍둥이 정확히 2장(1·2)
    sets={};dirtw=0
    for cid,m in meta.items():
        if m['set'] and m['kind'] in ('세쌍둥이','쌍둥이'): sets.setdefault(m['set'],[]).append(cid)
    for sname,ids_ in sets.items():
        ms=[meta[x] for x in ids_];rowsn=','.join(str(m['row']) for m in ms)
        kinds={m['kind'] for m in ms}
        if len(kinds)>1: errs.append(f'[카드] {rowsn}행: 세트 "{sname}"에 종류가 섞여 있어요');continue
        kind=kinds.pop();need=3 if kind=='세쌍둥이' else 2
        if len(ms)!=need: errs.append(f'[카드] {rowsn}행: 세트 "{sname}"({kind})는 정확히 {need}장이어야 해요(지금 {len(ms)}장)')
        if len({m['c']['w'] for m in ms})>1: errs.append(f'[카드] {rowsn}행: 세트 "{sname}"의 형제는 같은 주차여야 해요')
        poss=sorted(m['pos'] for m in ms)
        if poss!=(['A','B','C'] if kind=='세쌍둥이' else ['1','2']): errs.append(f'[카드] {rowsn}행: 세트 "{sname}"의 자리가 겹치거나 빠졌어요({"·".join(poss)})')
        if len({m['rev']=='미검토' for m in ms})>1: errs.append(f'[카드] {rowsn}행: 세트 "{sname}"의 검토 상태가 서로 달라요(형제는 함께 들어가야 해요)')
        cs=[m['c'] for m in ms]
        if kind=='세쌍둥이' and all('o' in c for c in cs) and len({c['o'] for c in cs})==1:
            errs.append(f'[카드] {rowsn}행: 세트 "{sname}" 세쌍둥이의 정답이 모두 {"O" if cs[0]["o"] else "X"}예요(섞어 주세요)')
        if kind=='쌍둥이' and len(cs)==2 and all('o' in c for c in cs):
            a,b=cs
            if a['o']==b['o']:
                dirtw+=1  # 정답이 같으면 방향형(A→B / B→A)으로 보고 뒤집기 검사는 하지 않는다(카드 채팅 check.py와 같은 기준, 11/2)
                continue
            if abs(len(a['s'])-len(b['s']))>3: errs.append(f'[카드] {rowsn}행: 세트 "{sname}" 쌍둥이 두 문장의 길이 차이가 3자를 넘어요')
            x,y=a['s'],b['s'];p=0
            while p<min(len(x),len(y)) and x[p]==y[p]: p+=1
            q=0
            while q<min(len(x),len(y))-p and x[len(x)-1-q]==y[len(y)-1-q]: q+=1
            dx,dy=x[p:len(x)-q],y[p:len(y)-q]
            if not dx and not dy: errs.append(f'[카드] {rowsn}행: 세트 "{sname}" 쌍둥이 두 문장이 같아요')
            elif len(dx)>20 or len(dy)>20: errs.append(f'[카드] {rowsn}행: 세트 "{sname}" 쌍둥이는 이어진 한 군데(20자 이하)만 달라야 해요("{dx}" ↔ "{dy}")')
    if dirtw: WARN.append(f'방향형 쌍둥이(O/X 두 장의 정답이 같음) {dirtw}세트는 뒤집기 검사를 하지 않았어요')
    # ── 검토가 '미검토'인 카드는 html에 넣지 않고 개수만 알린다
    hold={cid for cid,m in meta.items() if m['rev']=='미검토'}
    if hold:
        C=[c for c in C if c['id'] not in hold]
        WARN.append(f'검토가 "미검토"인 카드 {len(hold)}장은 html에 넣지 않았어요')
    G=[]
    for i,r in rows('용어',['용어','주차','설명','본문 표기(| 로 구분)']):
        if not r['용어'].strip() or not r['설명'].strip(): errs.append(f'[용어] {i}행: 용어·설명이 비었어요')
        g={'t':r['용어'],'w':week('용어',i,r['주차']),'d':r['설명']}
        m=[x for x in r['본문 표기(| 로 구분)'].split('|') if x.strip()]
        if m: g['m']=m
        G.append(g)
    if errs: raise DataError('data.xlsx에 고칠 곳이 있어요 (HTML은 만들지 않았어요):\n  - '+'\n  - '.join(errs[:40])+(f'\n  … 외 {len(errs)-40}개' if len(errs)>40 else ''))
    return {'WEEKS':W,'ORDER':ORDER,'QUESTIONS':Q,'CARDS':C,'GLOSSARY':G,'WARN':WARN}
def to_js(d):
    import json
    j=lambda x:json.dumps(x,ensure_ascii=False,indent=0).replace('\u2028','\\u2028').replace('\u2029','\\u2029')
    return ('const WEEKS = '+j(d['WEEKS'])+';\nconst WEEK_ORDER = '+j(d.get('ORDER',list(d['WEEKS'])))+';\nconst QUESTIONS = '+j(d['QUESTIONS'])+';\nconst CARDS = '+j(d['CARDS'])+';\n',
            'const GLOSSARY = '+j(d['GLOSSARY'])+';\n')
