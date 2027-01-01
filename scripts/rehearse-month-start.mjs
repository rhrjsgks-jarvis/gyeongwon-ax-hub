// 월초 예행연습 (지시서 v1080) — 운영에 쓰지 않고, 주어진 날짜에 화면이 무엇을 보일지 계산해 표로 낸다.
//   node --experimental-strip-types scripts/rehearse-month-start.mjs [YYYY-MM-DD]      (기본: 요금표 적용 기간 다음 날)
// 세 가지 경우 — ① 새 달 자료가 제때 들어옴 ② 요금표만 늦음(행사 원장은 갱신) ③ 아무것도 갱신 못 함
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {addDays} from '../lib/freshness.ts'
import {SUBS_POLICIES,policyState,missing} from '../lib/subsPolicy.ts'
import {MONTH_BENEFITS} from '../lib/monthBenefits.ts'
const spec=createRequire(import.meta.url)('../lib/subplan-spec.json')
const until=(fs.readFileSync(new URL('../lib/calcApps.ts',import.meta.url),'utf8').match(/SUBS_CHECKED_UNTIL = '([\d-]+)'/)||[])[1]
const day=process.argv[2]||addDays(spec.validUntil,1)
const monthEnd=d=>{const [y,m]=d.split('-').map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
const view=(s,b,u,pol)=>({
  '구독계산기 모델 요금표':day>=s.validFrom&&day<=s.validUntil?'보임 ('+s.asOf+' 자료)':'숨김 — 「자료 적용 기간이 지났습니다. 새 견적을 직접 입력하세요」',
  '회차 할인 체크':day>=s.validFrom&&day<=s.validUntil&&pol.some(p=>p.id==='festa-nmon'&&policyState(p,day)==='active')?'고를 수 있음':'숨김',
  '홈 「이달 혜택」':day>=b.validFrom&&day<=b.validUntil?'보임':'숨김 — 「다음 달 혜택은 원문 확인 후 올립니다」',
  '카드 추천 계산기 열기':day<=u?'바로 열림':'확인 문구를 읽고 눌러야 열림',
  '직접 입력 A/B 비교':'항상 됨(자료와 무관)',
  '행사 상태':pol.map(p=>p.name.split(' · ')[0].replace('삼성 AI 구독 ','').replace('삼성전자 AI 구독 ','')+'='+({active:'진행',ended:'종료',upcoming:'예정',unverified:'확인 중'})[policyState(p,day)]).join(' · ')})
const nextSpec={...spec,asOf:day,validFrom:day,validUntil:monthEnd(day)}
const nextBen={...MONTH_BENEFITS,validFrom:day,validUntil:monthEnd(day)}
const cases=[
 ['① 새 달 자료가 제때 들어옴',view(nextSpec,nextBen,monthEnd(day),SUBS_POLICIES)],
 ['② 요금표만 늦음 (혜택·기한은 갱신)',view(spec,nextBen,monthEnd(day),SUBS_POLICIES)],
 ['③ 아무것도 갱신 못 함 (지금 저장소 그대로)',view(spec,MONTH_BENEFITS,until,SUBS_POLICIES)]]
const keys=Object.keys(cases[0][1])
let md='# 월초 예행연습 — '+day+' 기준\n\n`node --experimental-strip-types scripts/rehearse-month-start.mjs '+day+'` 의 출력이다. 운영에는 아무것도 쓰지 않는다.\n지금 자료: 요금표 '+spec.validFrom+'~'+spec.validUntil+' · 이달 혜택 ~'+MONTH_BENEFITS.validUntil+' · 계산기 확인 기한 '+until+'.\n\n| 화면 | '+cases.map(c=>c[0]).join(' | ')+' |\n|---|'+cases.map(()=>'---').join('|')+'|\n'
for(const k of keys)md+='| '+k+' | '+cases.map(c=>c[1][k]).join(' | ')+' |\n'
md+='\n## 읽는 법\n\n- **어느 경우에도 지난달 숫자는 보이지 않는다.** 늦으면 「숨김」이 되고, 상담사는 견적서 금액을 직접 입력해 비교한다.\n- ③ 이 보이면 할 일: `docs/자동화-목록.md` 의 「사람이 돌리는 것 · 매월 1일」 네 줄.\n- 행사는 저마다 끝난다 — 확인 중인 행사('+SUBS_POLICIES.filter(p=>missing(p).length).map(p=>p.name).join(', ')+')는 날짜와 무관하게 자동 적용하지 않는다.\n'
if(process.argv.includes('--write'))fs.writeFileSync(new URL('../docs/월초-예행연습.md',import.meta.url),md)
console.log(md)
// 스스로 검산 — 늦은 경우에 요금표가 보이면 안 된다
if(day>spec.validUntil&&!cases[2][1]['구독계산기 모델 요금표'].startsWith('숨김'))throw Error('기한이 지난 요금표가 보인다')
