import type { Subject } from '../types/recording';
import {
  extractLectureDateFromBody,
  extractProfessor,
  formatDateYmd,
  inferSubjectAndWeek,
  normalizeClovaUrl,
} from './kakaoParser';

export interface BookmarkletImportData {
  url: string;
  subjectId: string;
  week: number | null;
  weekLabel: string;
  lectureDate: string;
  professor: string;
  durationMin: number | null;
  note: string;
  rawTitle: string;
}

export function buildBookmarkletCode(appBaseUrl: string): string {
  const safeBase = JSON.stringify(appBaseUrl);
  const script = `(function(){
if(location.hostname.indexOf('clovanote.naver.com')===-1){alert('클로바노트 노트 화면에서 눌러 주세요.');return;}
var raw=document.body?document.body.innerText:'';
var lines=raw.split(/\\r?\\n/).map(function(s){return s.replace(/\\s+/g,' ').trim();}).filter(Boolean);
var numDtRe=/(?:(\\d{4})\\.\\s*)?(\\d{1,2})\\.\\s*(\\d{1,2})\\.?\\s*(?:\\(?[월화수목금토일]\\)?\\s*)?(오전|오후)\\s*(\\d{1,2}):(\\d{2})/;
var relDtRe=/(오늘|어제)\\s*(오전|오후)\\s*(\\d{1,2}):(\\d{2})/;
var korDtRe=/(\\d{1,2})월\\s*(\\d{1,2})일\\s*(?:\\(?[월화수목금토일]\\)?\\s*)?(오전|오후)\\s*(\\d{1,2}):(\\d{2})/;
var dtText='';var dtIdx=-1;
for(var i=0;i<lines.length;i++){
  var cleanLine=lines[i].replace(/\\([^)]*수정[^)]*\\)/g,' ');
  var m=cleanLine.match(numDtRe)||cleanLine.match(relDtRe)||cleanLine.match(korDtRe);
  if(m){dtText=m[0].replace(/\\s+/g,' ').trim();dtIdx=i;break;}
}
var durMin='';
var hm=raw.match(/(\\d+)\\s*시간\\s*(\\d+)\\s*분/);
if(hm){durMin=String(parseInt(hm[1],10)*60+parseInt(hm[2],10));}
else{
  var ms=raw.match(/(\\d+)\\s*분\\s*(\\d+)\\s*초/);
  if(ms){durMin=String(parseInt(ms[1],10)+(parseInt(ms[2],10)>=30?1:0));}
  else{
    var mo=raw.match(/(\\d+)\\s*분/);
    if(mo){durMin=String(parseInt(mo[1],10));}
  }
}
var skipRe=/^(전체 노트|공유 받은 노트|공유한 노트|새 노트|녹음하기|기본 폴더|휴지통|홈|더보기|주요 키워드|음성 기록|편집|복사|요약|메모|공유|클로바노트)$|작성자만 가능해요/;
var title='';
var titleEl=document.querySelector('[class*="note_title"],[class*="NoteTitle"],h1,h2');
if(titleEl&&titleEl.textContent){
  var cand=titleEl.textContent.replace(/\\s+/g,' ').trim();
  if(cand&&!skipRe.test(cand)&&cand.length<=80){title=cand;}
}
if(!title&&dtIdx>0){
  for(var j=dtIdx-1;j>=Math.max(0,dtIdx-5);j--){
    var lineCand=lines[j].replace(/\\s*(전체 노트|공유 받은 노트)$/,'').trim();
    if(lineCand&&!skipRe.test(lineCand)&&lineCand.length<=80){
      title=lineCand;
      break;
    }
  }
}
var target=${safeBase}+'?import_url='+encodeURIComponent(location.href.split('?')[0])+'&import_title='+encodeURIComponent(title)+'&import_dt='+encodeURIComponent(dtText)+'&import_dur='+encodeURIComponent(durMin);
window.open(target,'_blank');
})();`;
  return `javascript:${script.replace(/\n+/g, '')}`;
}

function getKstDateOffset(daysOffset: number): string {
  return new Date(Date.now() + daysOffset * 86400000).toLocaleDateString('sv-SE', {
    timeZone: 'Asia/Seoul',
  });
}

function toMinuteOfDay(period: string, hourRaw: string, minuteRaw: string): number {
  let hour = Number.parseInt(hourRaw, 10);
  const minute = Number.parseInt(minuteRaw, 10);
  if (period === '오후' && hour < 12) hour += 12;
  if (period === '오전' && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function parseClovaDt(dtRaw: string): { dateStr: string; minuteOfDay: number } | null {
  const cleaned = dtRaw.replace(/\([^)]*수정[^)]*\)/g, ' ').trim();
  if (!cleaned) return null;

  const todayKst = getKstDateOffset(0);
  const currentYear = Number.parseInt(todayKst.slice(0, 4), 10) || 2026;

  // 1. Relative day + time: "오늘 오전 9:11" or "어제 오후 1:30"
  const relMatch = cleaned.match(/(오늘|어제)\s*(오전|오후)\s*(\d{1,2}):(\d{2})/);
  if (relMatch) {
    const dateStr = relMatch[1] === '어제' ? getKstDateOffset(-1) : todayKst;
    return {
      dateStr,
      minuteOfDay: toMinuteOfDay(relMatch[2], relMatch[3], relMatch[4]),
    };
  }

  // 2. Numeric date + time: "2026. 11. 28. 토 오후 1:30" or "11.28 토 오전 9:11"
  const numMatch = cleaned.match(
    /(?:(\d{4})\.\s*)?(\d{1,2})\.\s*(\d{1,2})\.?\s*(?:\(?[월화수목금토일]\)?\s*)?(오전|오후)\s*(\d{1,2}):(\d{2})/,
  );
  if (numMatch) {
    const year = numMatch[1] ? Number.parseInt(numMatch[1], 10) : currentYear;
    const month = Number.parseInt(numMatch[2], 10);
    const day = Number.parseInt(numMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        dateStr: formatDateYmd(year, month, day),
        minuteOfDay: toMinuteOfDay(numMatch[4], numMatch[5], numMatch[6]),
      };
    }
  }

  // 3. Korean month/day + time: "11월 28일 (토) 오후 1:30"
  const korMatch = cleaned.match(
    /(\d{1,2})월\s*(\d{1,2})일\s*(?:\(?[월화수목금토일]\)?\s*)?(오전|오후)\s*(\d{1,2}):(\d{2})/,
  );
  if (korMatch) {
    const month = Number.parseInt(korMatch[1], 10);
    const day = Number.parseInt(korMatch[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        dateStr: formatDateYmd(currentYear, month, day),
        minuteOfDay: toMinuteOfDay(korMatch[3], korMatch[4], korMatch[5]),
      };
    }
  }

  return null;
}

export function parseBookmarkletQuery(
  search: string,
  subjects: Subject[],
  semesterStartDate: string,
): BookmarkletImportData | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawUrl = params.get('import_url');
  if (!rawUrl) return null;

  const normalizedUrl = normalizeClovaUrl(rawUrl);
  if (!normalizedUrl) return null;

  const rawTitle = (params.get('import_title') ?? '').normalize('NFC').trim();
  const rawDt = (params.get('import_dt') ?? '').normalize('NFC').trim();
  const rawDur = (params.get('import_dur') ?? '').trim();

  const parsedDt = parseClovaDt(rawDt);
  const todayKst = getKstDateOffset(0);
  const lectureDate = parsedDt?.dateStr ?? extractLectureDateFromBody(rawTitle, todayKst);
  const minuteOfDay = parsedDt?.minuteOfDay ?? 12 * 60;

  // Treat "새로운 노트" as untitled so slot matching takes precedence when needed
  const titleForMatching = rawTitle === '새로운 노트' ? '' : rawTitle;
  const { subjectId, week, weekLabel } = inferSubjectAndWeek(
    lectureDate,
    minuteOfDay,
    titleForMatching,
    subjects,
    semesterStartDate,
  );

  const professor = extractProfessor(rawTitle);
  const durNum = Number.parseInt(rawDur, 10);
  const durationMin = Number.isFinite(durNum) && durNum > 0 ? durNum : null;

  return {
    url: normalizedUrl,
    subjectId,
    week,
    weekLabel,
    lectureDate,
    professor,
    durationMin,
    note: rawTitle && rawTitle !== '새로운 노트' ? rawTitle.slice(0, 120) : '',
    rawTitle: rawTitle || '제목 없음',
  };
}
