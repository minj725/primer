# 먼작기 기말 화면을 "과목별 기말 자료" 페이지로 바꾸는 패치(261214a).
# template.html과 배포본 ../meonjakgi/index.html에 같은 내용을 넣는다(배포본에는 data.xlsx 없이 바로 반영하려고).
# 쓰는 법: python3 patches/final_subjects_261214.py template.html ../meonjakgi/index.html
import sys

REPL = []
def r(old, new): REPL.append((old, new))

# 1) CSS: 날짜 묶음, 과목 줄, 알약 버튼, 기말 인트로
OLD_CSS_START = "/* 기말 정리본 화면 */\n"
OLD_CSS_END = ".fin-mid{"
NEW_CSS = r"""/* 기말 과목별 자료 화면(261214a): 시험 날짜마다 한 덩어리, 한 줄이 한 과목, 오른쪽에 자료 알약 */
.fin-list{display:flex;flex-direction:column;gap:22px}
.fin-day{display:flex;flex-direction:column;gap:8px}
.fin-dh{display:flex;align-items:baseline;gap:8px;padding:0 4px;font-family:var(--f-display);font-weight:900;font-size:1.05rem;color:var(--ink)}
.fin-dh small{font-family:var(--f-body);font-size:.75rem;font-weight:700;color:var(--muted)}
.fin-dh .dd{margin-left:auto;font-family:var(--f-body);font-size:12px;font-weight:700;color:var(--accent);background:var(--accent-soft);border-radius:999px;padding:2px 9px}
.fin-dh .dd.past{color:var(--muted);background:transparent;border:1px solid var(--line)}
.fin-box{background:var(--surface);border:1.5px solid var(--line);border-radius:14px;overflow:hidden}
.fin-u{display:grid;grid-template-columns:2.4em minmax(0,1fr) auto;column-gap:12px;align-items:center;padding:13px 14px;color:var(--ink)}
.fin-u+.fin-u{border-top:1px solid var(--line)}
.fin-wk{font-weight:800;font-size:.82rem;color:var(--accent);line-height:1.2;word-break:keep-all}
.fin-pn{font-size:.72rem;font-weight:800;color:var(--accent);letter-spacing:.03em;line-height:1.2;margin-bottom:1px}
.fin-t{font-weight:700;font-size:1rem;line-height:1.35;word-break:keep-all}
.fin-m{font-size:.78rem;color:var(--muted);margin-top:2px;word-break:keep-all;line-height:1.4}
.fin-pills{display:flex;gap:5px;flex-wrap:nowrap;justify-content:flex-end}
.fin-p{display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:32px;padding:0 10px;border:1.5px solid var(--accent);border-radius:999px;font-size:13px;font-weight:700;color:var(--accent);background:transparent;text-decoration:none;white-space:nowrap}
.fin-p:hover{background:var(--accent);color:#fff}
.fin-p:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.fin-u.is-soon .fin-wk,.fin-u.is-soon .fin-t{color:var(--muted)}
.fin-soon{font-size:12px;font-weight:700;color:var(--muted);border:1px dashed var(--line);border-radius:999px;padding:3px 10px;white-space:nowrap}
.fin-day.past{opacity:.55}
.fin-done{display:flex;align-items:flex-start;gap:4px;color:#b8860b;font-weight:700}
.fin-ck{display:flex;align-items:flex-start;gap:4px}.fin-ck svg{flex:none;margin-top:2px;width:13px;height:13px;fill:none;stroke:#b8860b;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.fin-done svg{flex:none;margin-top:2px;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
button.fin-part{background:transparent;font-family:inherit;cursor:pointer}
@media (max-width:360px){.fin-u{column-gap:10px;padding:12px}.fin-p{min-width:40px;padding:0 8px;font-size:12.5px}}
@media (max-width:330px){.fin-u{grid-template-columns:2.4em minmax(0,1fr)}.fin-pills,.fin-soon{grid-column:2;justify-self:start;margin-top:8px}}
/* 기말 인트로(261214a): 자료를 훑어 읽고, 종이에 위에서부터 한 줄씩 써 내려간다 */
.fi-stage{display:flex;align-items:center;justify-content:center;gap:clamp(8px,3vw,30px);min-height:230px;transition:opacity .35s}
.fi-docs{display:flex;flex-direction:column;gap:10px}
.fi-doc{position:relative;display:flex;align-items:center;gap:8px;width:clamp(96px,28vw,124px);padding:8px 9px;border:1.5px solid var(--line);border-radius:10px;background:var(--surface);font-size:.78rem;font-weight:700;color:var(--muted);opacity:0;transform:translateX(-6px);transition:opacity .3s,transform .3s,border-color .3s,color .3s;overflow:hidden}
.fi-doc.show{opacity:1;transform:none}
.fi-doc svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.fi-doc::after{content:"";position:absolute;top:0;bottom:0;left:-30%;width:30%;background:linear-gradient(90deg,transparent,var(--accent-soft),transparent);opacity:0}
.fi-doc.scan::after{opacity:1;animation:fiScan .3s ease-in-out}
@keyframes fiScan{from{left:-30%}to{left:100%}}
.fi-doc.read{border-color:var(--accent);color:var(--accent)}
.fi-arrow{flex:none;width:24px;height:24px;color:var(--muted);opacity:0;transition:opacity .3s;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fi-arrow.show{opacity:1}
.fi-page{position:relative;flex:none;width:min(200px,calc(100vw - 210px));min-height:calc(min(200px,calc(100vw - 210px))*4/3);aspect-ratio:3/4;border:1.5px solid var(--line);border-radius:10px;background:var(--surface);box-shadow:0 8px 22px rgba(0,0,0,.08);padding:14px 12px;display:flex;flex-direction:column;gap:7px;opacity:0;transform:translateY(6px);transition:opacity .3s,transform .3s}
.fi-page.show{opacity:1;transform:none}
.fi-ln{font-size:clamp(.62rem,2.6vw,.74rem);line-height:1.35;white-space:nowrap;overflow:hidden;color:var(--ink);min-height:1.35em}
.fi-ln.h{font-weight:800;color:var(--accent)}
.fi-ln.c::after{content:"";display:inline-block;width:1.5px;height:1em;margin-left:1px;vertical-align:-2px;background:var(--accent);animation:fiCar .7s steps(1) infinite}
@keyframes fiCar{50%{opacity:0}}
.fi-ok{position:absolute;right:-10px;bottom:-10px;width:40px;height:40px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;transform:scale(0);transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.fi-ok.show{transform:scale(1)}
.fi-ok svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
"""

def patch_css(t):
    i = t.index(OLD_CSS_START); j = t.index(OLD_CSS_END, i)
    assert t.count(OLD_CSS_START) == 1
    return t[:i] + NEW_CSS + t[j:]

# 2) 메뉴 설명
r('const TERM_D={final:"개념과 기출 정리본 PDF",mid:"N제와 Reels"};',
  'const TERM_D={final:"과목별 기말 자료 PDF",mid:"N제와 Reels"};')

# 3) 데이터: 단원 목록 → 시험 날짜별 과목 목록
OLD_UNITS_START = "/* 기말 정리본 단원."
OLD_UNITS_END = "];\nconst IC_CHEV="
NEW_UNITS = r"""/* 기말 과목별 자료(261214a). 시험 날짜(y는 2026, md는 월/일)마다 과목을 오전, 오후 순서로.
   과목에 f(자료)가 있으면 알약 버튼으로 열고, 없으면 "준비 중". 알약 이름은 두 글자.
   pn은 과목 펫네임(있으면 과목 이름 위에 작은 크림슨 글씨). m은 회색 한 줄(범위와 문항 수만, 쪽수는 쓰지 않는다). k는 집계 이름(영문).
   공개 파일 이름에 교수님 성함을 넣지 않는다. 생화학 PDF는 전 주차가 준비되면 올린다 */
const TERM_DAYS=[
  {md:"12/15",dw:"화",subs:[
    {at:"오전",st:"10:30",t:"범죄와 사회",pn:"범블비",k:"crime",m:"전범위, 예상 문제 72문항",f:[
      {l:"정리",pdf:"final/crime-society-summary.pdf",dn:"범죄와사회_범블비_전범위정리.pdf"},
      {l:"문제",pdf:"final/crime-society-questions.pdf",dn:"범죄와사회_범블비_문제편.pdf"},
      {l:"해설",pdf:"final/crime-society-answers.pdf",dn:"범죄와사회_범블비_해설편.pdf"}]}]},
  {md:"12/16",dw:"수",subs:[
    {at:"오전",st:"09:00",t:"의학유전학",pn:"서유기",k:"medgen",m:"전범위, 기출과 예상 문제 70문항",f:[
      {l:"정리",pdf:"final/med-genetics-summary.pdf",dn:"의학유전학_서유기_전범위정리.pdf"},
      {l:"문제",pdf:"final/med-genetics-questions.pdf",dn:"의학유전학_서유기_문제편.pdf"},
      {l:"해설",pdf:"final/med-genetics-answers.pdf",dn:"의학유전학_서유기_해설편.pdf"}]},
    {at:"오후",st:"13:30",t:"사회적 뇌와 인간 행동",pn:"우사기",k:"socbrain",m:"전범위, 기출 문제 42문항",f:[
      {l:"정리",pdf:"final/social-brain-summary.pdf",dn:"사뇌인_우사기_전범위정리.pdf"},
      {l:"문제",pdf:"final/social-brain-questions.pdf",dn:"사뇌인_우사기_기출문제편.pdf"},
      {l:"해설",pdf:"final/social-brain-answers.pdf",dn:"사뇌인_우사기_기출해설편.pdf"}]}]},
  {md:"12/18",dw:"금",subs:[
    {at:"오전",st:"09:00",t:"생화학",k:"biochem",lock:1},
    {at:"오후",st:"13:30",t:"생화학실습",pn:"스초생",k:"biolab",m:"전범위, 기출과 예상 문제 46문항",f:[
      {l:"정리",pdf:"final/biochem-lab-summary.pdf",dn:"생화학실습_스초생_전범위정리.pdf"},
      {l:"문제",pdf:"final/biochem-lab-questions.pdf",dn:"생화학실습_스초생_문제편.pdf"},
      {l:"해설",pdf:"final/biochem-lab-answers.pdf",dn:"생화학실습_스초생_해설편.pdf"}]}]}
];
/* lock:1 과목(생화학)은 단원 모드(store.orch, 예전에 켰다 끈 기기 포함)이거나 CloverDrive 그룹(종류 상관없이)에 연결된 기기에만 연다.
   나머지에게는 "준비 중"으로만 보인다(오케 같은 말은 쓰지 않는다). 숨기기일 뿐 PDF 주소를 막지는 않는다 */
function finUnlocked(){try{if(store.orch||store.orchOff)return true;const d=JSON.parse(localStorage.getItem("primer_rec_device")||"null");return !!(d&&d.groupId)}catch(e){return false}}
/* st(시험 시작, 한국 시간)가 지나면 회색 줄을 응원 문구로 바꾼다. 자료 버튼은 그대로 */
const d0=null;
/* 12/25 13:30(한국 시간)부터는 응원 문구를 거두고, 원래 회색 줄 앞에 금색 체크만 남긴다(done:2) */
const FIN_RESET=Date.UTC(2026,11,25,4,30);
function finDone(s){try{if(!s.st||!s.md)return s;const[m,d]=s.md.split("/").map(Number),[h,mi]=s.st.split(":").map(Number);
  if(Date.now()>=Date.UTC(2026,m-1,d,h-9,mi))return Object.assign({},s,{done:Date.now()>=FIN_RESET?2:1})}catch(e){}return s}
/* 시험까지 남은 날(한국 시간 기준). 지난 날은 흐리게 */
function finDday(md){try{const[m,d]=md.split("/").map(Number);
  const now=new Date(Date.now()+9*3600e3);const t0=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
  const diff=Math.round((Date.UTC(2026,m-1,d)-t0)/864e5);
  return diff>0?{l:"D-"+diff}:diff===0?{l:"오늘"}:{l:"끝",past:true}}catch(e){return{l:""}}}
"""

def patch_units(t):
    i = t.index(OLD_UNITS_START); j = t.index(OLD_UNITS_END, i)
    return t[:i] + NEW_UNITS + t[j+3:]

# 4) 화면
OLD_HOME_START = "function finalHome(){"
OLD_HOME_END = "function landing(){"
NEW_HOME = r"""function finalHome(){
  let touch=false;try{touch=matchMedia("(hover: none) and (pointer: coarse)").matches}catch(e){}
  const row=s=>(s=finDone(s,d0),s).f&&s.f.length&&s.lock&&!finUnlocked()
    ?`<div class="fin-u is-soon"><div class="fin-wk">${esc(s.at)}</div><div>${s.pn?`<div class="fin-pn">${esc(s.pn)}</div>`:""}<div class="fin-t">${esc(s.t)}</div></div><button type="button" class="fin-soon fin-part" aria-label="일부 공개, 여는 방법 보기">일부 공개 ⓘ</button></div>`
    :s.f&&s.f.length
    ?`<div class="fin-u"><div class="fin-wk">${esc(s.at)}</div><div>${s.pn?`<div class="fin-pn">${esc(s.pn)}</div>`:""}<div class="fin-t">${esc(s.t)}</div>${s.done===1?`<div class="fin-m fin-done">${IC_FI.ok}시험 보느라 고생 많았어요!</div>`:s.done===2&&s.m?`<div class="fin-m fin-ck">${IC_FI.ok}${esc(s.m)}</div>`:s.m?`<div class="fin-m">${esc(s.m)}</div>`:""}</div><div class="fin-pills">${s.f.map(f=>`<a class="fin-p" href="${f.pdf}"${f.dn?` download="${esc(f.dn)}"`:""} target="_blank" rel="noopener" data-fin="${esc(s.k)}" data-kind="${esc(f.l)}" aria-label="${esc(s.t)} ${esc(f.l)} PDF">${esc(f.l)}</a>`).join("")}</div></div>`
    :`<div class="fin-u is-soon"><div class="fin-wk">${esc(s.at)}</div><div><div class="fin-t">${esc(s.t)}</div></div><span class="fin-soon">준비 중</span></div>`;
  $app.innerHTML=`
  <header class="brand"><div><div class="eyebrow">먼저 보는 작년 기출, 과목별 기말 정리본</div><div class="logo">${LOGO_SYM}먼작기 <span>기말</span></div></div>${hdrR()}</header>
  <div class="note" style="font-size:.95rem;word-break:keep-all">이번 기말고사 과목별 자료를 모았어요. ${touch?"터치해서":"클릭해서"} 다운로드 해보세요.</div>
  <section class="fin-list" aria-label="시험 날짜별 과목">${TERM_DAYS.map(d=>{const dd=finDday(d.md);
    return `<div class="fin-day${dd.past?" past":""}"><div class="fin-dh">${esc(d.dw)} ${esc(d.md)}${dd.l?`<span class="dd${dd.past?" past":""}">${dd.l}</span>`:""}</div><div class="fin-box">${d.subs.map(s=>row(Object.assign({},s,{md:d.md}))).join("")}</div></div>`}).join("")}</section>
  <div class="fin-mid">중간고사 N제와 Reels는 <button type="button" id="tomid">중간고사</button>에 그대로 있어요.</div>
  ${footHtml(false)}`;
  bindTop("");
  /* 집계: 과목과 자료별 열기는 누를 때마다, 처음 연 사람 수는 브라우저당 한 번(+ 홍보 채널별) */
  const KIND={"정리":"sum","문제":"q","해설":"ans","맛보기":"pre"};
  $app.querySelectorAll("a[data-fin]").forEach(a=>a.addEventListener("click",()=>{
    gcEvent("final-pdf_"+a.dataset.fin+"-"+(KIND[a.dataset.kind]||"x"));gcEvent("final-pdf-first","finpdf");const ch=gcChan();if(ch)gcEvent("final-pdf-first_"+ch,"finpdf_"+ch)}));
  $app.querySelectorAll(".fin-part").forEach(b=>b.onclick=()=>{gcEvent("final-part-tap");toast("단톡방 링크로 들어오면 열려요. 안 되면 개발자에게 문의하세요.")});
  const tm=document.getElementById("tomid");if(tm)tm.onclick=()=>setTerm("mid");
}
"""

def patch_home(t):
    i = t.index(OLD_HOME_START); j = t.index(OLD_HOME_END, i)
    return t[:i] + NEW_HOME + t[j:]

# 5) 인트로: 기말이면 기말 인트로(브라우저당 처음 한 번), 중간이면 예전 인트로
r("""let introRun=0;
function playIntro(force){
  let reduce=false;""", r"""let introRun=0;
function playIntro(force){
  if(term==="final"){playFinalIntro(force);return}
  let reduce=false;""")

FINAL_INTRO = r"""/* 기말 인트로(261214a): AI가 자료(강의자료, 필기, 녹음 전사)를 하나씩 훑어 읽고,
   종이 한 장에 위에서부터 한 줄씩 타자 치듯 써 내려간다. 처음 들어올 때 한 번만(store.introF) */
const IC_FI={
  doc:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>`,
  pen:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>`,
  mic:`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`,
  arr:`<svg viewBox="0 0 24 24" class="fi-arrow" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  ok:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`};
const FI_LINES=[
  {h:1,s:"1. 핵심 개념"},
  {s:"· 강의에서 세 번 강조한 것"},
  {s:"· 필기와 전사를 맞춰 본 정의"},
  {h:1,s:"2. 예상 문제"},
  {s:"Q. 옳은 것을 모두 고르면?"},
  {s:"→ 해설과 근거 쪽수까지"}];
function playFinalIntro(force){
  let reduce=false;try{reduce=matchMedia("(prefers-reduced-motion: reduce)").matches}catch(e){}
  if(!force){if(reduce||PROMO||store.introF)return}
  store.introF=1;save();
  const run=++introRun;
  const el=document.createElement("div");el.className="intro";el.setAttribute("role","presentation");
  el.innerHTML=`<div class="intro-in"><div class="i-head"><span class="i-tag">기말 자료 만드는 중</span><span class="i-state">자료 읽는 중</span></div>
   <div class="fi-stage"><div class="fi-docs"><div class="fi-doc">${IC_FI.doc}강의자료</div><div class="fi-doc">${IC_FI.pen}필기</div><div class="fi-doc">${IC_FI.mic}녹음 전사</div></div>${IC_FI.arr}
   <div class="fi-page">${FI_LINES.map(l=>`<div class="fi-ln${l.h?" h":""}"></div>`).join("")}<span class="fi-ok">${IC_FI.ok}</span></div></div>
   <div class="i-logo"><b>먼작기 <span>기말</span></b><small style="font-family:var(--f-body)">자료를 다 읽고, 위에서부터 한 줄씩 썼어요</small></div></div>
   <button class="i-skip" type="button">건너뛰기</button>`;
  document.body.appendChild(el);
  const $=s=>el.querySelector(s),$$=s=>[...el.querySelectorAll(s)];
  const end=()=>{if(run!==introRun)return;introRun++;el.classList.add("out");setTimeout(()=>el.remove(),460)};
  $(".i-skip").onclick=end;el.addEventListener("click",e=>{if(e.target===el)end()});
  const alive=()=>run===introRun;
  const wait=ms=>new Promise((res,rej)=>setTimeout(()=>alive()?res():rej(0),ms));
  (async()=>{try{
    const st=$(".i-state"),docs=$$(".fi-doc");
    for(const d of docs){d.classList.add("show");await wait(90)}
    await wait(120);st.className="i-state on";
    for(const d of docs){d.classList.add("scan");await wait(260);d.classList.add("read")}
    $(".fi-arrow").classList.add("show");$(".fi-page").classList.add("show");
    st.textContent="위에서부터 쓰는 중";await wait(200);
    const lns=$$(".fi-ln");
    for(let i=0;i<FI_LINES.length;i++){const n=lns[i],s=FI_LINES[i].s;n.classList.add("c");
      for(let k=1;k<=s.length;k++){n.textContent=s.slice(0,k);await wait(FI_LINES[i].h?26:17)}
      await wait(FI_LINES[i].h?60:35);n.classList.remove("c")}
    $(".fi-ok").classList.add("show");st.textContent="다 썼어요";await wait(450);
    $(".i-head").style.opacity="0";$(".fi-stage").style.opacity="0";await wait(200);$(".fi-stage").style.display="none";
    $(".i-logo").classList.add("show");await wait(1700);end();
  }catch(e){}})();
}
"""
r("/* ───────── 공통: 알림, 복사, 이의제기 ───────── */",
  FINAL_INTRO + "/* ───────── 공통: 알림, 복사, 이의제기 ───────── */")

def apply(path, build=None):
    t = open(path, encoding="utf8").read()
    t = patch_css(t); t = patch_units(t); t = patch_home(t)
    for old, new in REPL:
        assert t.count(old) == 1, (path, old[:60], t.count(old))
        t = t.replace(old, new)
    if build:
        old_b = t[t.index('BUILD="'):t.index('"', t.index('BUILD="') + 7) + 1]
        t = t.replace(old_b, f'BUILD="{build}"', 1)
    assert "TERM_UNITS" not in t, "TERM_UNITS가 남아 있어요"
    open(path, "w", encoding="utf8").write(t)
    print("고침:", path)

if __name__ == "__main__":
    args = sys.argv[1:]
    build = None
    if args and args[0].startswith("--build="):
        build = args.pop(0).split("=", 1)[1]
    for p in args:
        apply(p, build if p.endswith("index.html") else None)
