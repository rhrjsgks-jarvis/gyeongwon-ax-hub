import { readFileSync } from 'node:fs'
import { join } from 'node:path'

type Row = [string, string]
type Detail = { i: number; spec?: Row[]; on?: string[]; off?: string[]; note?: string }
type Entry = { i: number; t: string; title: string; m: string; sub: string; href: string; d?: number; catOk?: number }
type Source = { model: string; fx: Row[] }
type Fee = { title: string; headRows: number; grid: string[][]; foot?: string }
type Guide = {
  install: Record<string, { space: Row[]; checks: string[] }>
  care: Record<string, { title: string; kinds: string[]; plans: string[] }>
  warranty: Record<string, { note: string; core: string[][] }>
  fill: Record<string, number[]>
}

// Static paths only. A request selects a registered model, never a filename.
function load() {
  type Official = {products:Record<string,[string,Row[],Row[],string]>; units:Record<string,Row[]>}
  const official:Official = JSON.parse(readFileSync(join(process.cwd(),'lib/official1250.json'),'utf8'))
  const listings:{models:Record<string,[string,string,boolean]>}=JSON.parse(readFileSync(join(process.cwd(),'lib/secListings.json'),'utf8'))
  const entries: Entry[] = JSON.parse(readFileSync(join(process.cwd(), 'public/search-index.json'), 'utf8')).entries
  const details: Detail[] = JSON.parse(readFileSync(join(process.cwd(), 'public/search-detail.json'), 'utf8')).entries
  const extra: { add: Source[]; fill: Record<string, Row[]> } = JSON.parse(readFileSync(join(process.cwd(), 'public/finder-extra.json'), 'utf8'))
  const guide: Guide = JSON.parse(readFileSync(join(process.cwd(), 'lib/productGuides.json'), 'utf8'))
  const cost: { collectedAt: string; newInstall: { categories: {key: string; sections: Fee[]; notice?: string[]}[] } } =
    JSON.parse(readFileSync(join(process.cwd(), 'public/install-cost.json'), 'utf8'))
  const manuals:Record<string,string[]>=JSON.parse(readFileSync(join(process.cwd(),'lib/install1250.json'),'utf8'))
  const registered=new Map<string,Entry>()
  const updated=new Map<number,Detail>()
  let id=-1
  for(const [code,[cat,rows,parts,kind]] of Object.entries(official.products)){
    const name=listings.models[code][1]
    const spec:Row[]=parts.length ? parts.flatMap(([key,label]):Row[]=>[
      ['구성품',label],...official.units[key].map(([k,v]):Row=>[k+' · '+label,v])
    ]) : rows
    registered.set(code,{i:id,t:'product',title:code,m:'finder',sub:cat+' · '+name,href:'/search?q='+encodeURIComponent(code)})
    updated.set(id,{i:id,spec:[['제품명',name],...spec],note:kind})
    id--
  }
  return {
    manuals,registered,updated,
    guide, cost, fill: extra.fill,
    installs:entries.filter(e=>e.m==='install'&&guide.install[e.title]),
    careEntries:entries.filter(e=>e.m==='care'),
    comparison:entries.filter(e=>e.m==='compare'&&e.t==='product'),
    warranties:entries.filter(e=>e.m==='as'),
    categories:entries.filter(e=>e.m==='finder').reduce((map,e)=>{
      const cat=e.sub.split(' · ')[0]
      map.set(cat,(map.get(cat)||0)+1)
      return map
    },new Map<string,number>()),
    models: new Map(entries.filter(e => e.m === 'finder').map(e => [e.title.toUpperCase(), e])),
    detail: new Map(details.map(d => [d.i, d])),
    added: new Map(extra.add.map(p => [p.model, p.fx])),
  }
}
let data: ReturnType<typeof load> | undefined

// Only named categories with a corresponding price table. Never infer a total.
const feeTables: Record<string, [string, RegExp]> = {
  냉장고: ['rf', /냉장고 · 김치냉장고 — 기본 설치비/],
  김치냉장고: ['rf', /냉장고 · 김치냉장고 — 기본 설치비/],
  '세탁기·콤보': ['rf', /정찰제.*세탁기 · 건조기/],
  건조기: ['rf', /정찰제.*세탁기 · 건조기/],
  에어드레서: ['rf', /정찰제.*에어드레서/],
  에어컨: ['ac', /^앵글$/],
  식기세척기: ['dw', /싱크장 리폼/],
  후드: ['rf', /후드 추가 설치비/],
  '인덕션/전기레인지': ['el', /^전기레인지/],
  정수기: ['el', /^정수기 .*타공/],
}

export function productFor(model: string) {
  const db = data ??= load()
  const code=model.trim().toUpperCase()
  const e = db.models.get(code) ?? db.registered.get(code)
  if (!e) return null
  const d = db.detail.get(e.i) ?? db.updated.get(e.i)
  const spec = [...(d?.spec || db.added.get(e.title) || [])]
  for (const i of db.guide.fill[e.title] || []) {
    const row = db.fill[e.title]?.[i]
    if (row) spec.push(row)
  }
  const cat = e.sub.split(' · ')[0]
  const groupName = e.sub.slice(cat.length).replace(/^ · /, '')
  const accessory = /액세서리|직렬설치 키트|교체 필터|리모컨 \(별매|^무빙 스탠드|^JBL BATTERY/.test(groupName)
  const robot = cat === '청소기' && (/로봇/.test(e.sub) || /^VR/i.test(e.title))
  const warrantyCat = cat.startsWith('스마트폰') ? '스마트폰' : cat === '리빙 선풍기' ? '선풍기'
    : /^(JBL |Harman Kardon |AKG )/.test(cat) ? 'JBL·하만카돈·AKG' : cat
  const warranty = e.i<0 || accessory ? undefined : db.warranties.find(x => x.title === warrantyCat + ' 보증기간')
  const installCat = robot ? '로봇청소기' : cat === '인덕션/전기레인지' ? '인덕션'
    : cat === '전자레인지/오븐' && !/오븐/.test(e.sub.slice(cat.length)) ? '전자레인지' : cat
  const install = accessory ? [] : db.installs.filter(x =>
    (cat === '냉장고' ? x.title.startsWith('냉장고 ') : x.title === installCat))
    .map(x => ({ ...x, ...db.guide.install[x.title] }))
  const mobileCare = /갤럭시\s*북\s*6(?!\d)/.test(groupName) ? '갤럭시 북6 시리즈'
    : /갤럭시\s*탭\s*S1[012](?!\d)/i.test(groupName) ? '갤럭시 탭 S10~S12 시리즈'
    : groupName.match(/갤럭시 (?:Z 폴드8 울트라|Z 폴드8|Z 플립8|S26 FE)/)?.[0]
  const careNames = mobileCare ? [mobileCare] : cat === '세탁기·콤보' ? [/콤보/.test(groupName) ? 'AI콤보' : '세탁기']
    : robot ? ['로봇청소기'] : cat === '공기청정기' ? ['공기청정기(리유저블)', '공기청정기(S필터)']
    : cat === '정수기' ? ['언더싱크 정수기', '카운터탑 정수기', '얼음정수기'] : [cat]
  const care = e.i<0 || accessory ? [] : db.careEntries.filter(x => careNames.includes(x.title))
    .map(x => ({ ...x, plan: db.guide.care[new URLSearchParams(x.href.split('?')[1]).get('cat') || ''] }))
  const table = e.i<0 || accessory || /카운터탑|카운터 탑/.test(groupName) ? undefined : feeTables[cat]
  const group = table && db.cost.newInstall.categories.find(c => c.key === table[0])
  const fee = table && group?.sections.find(section => table[1].test(section.title))
  // Only deep-link to a competitor comparison with an exact catalog code.
  const compareCat = robot ? '로봇청소기' : cat === '인덕션/전기레인지' ? '인덕션' : warrantyCat
  const match = !accessory && db.comparison.find(x =>
    x.sub.startsWith(compareCat + ' · ') && x.title.toUpperCase().split(/[^A-Z0-9*-]+/).includes(e.title.toUpperCase()))
  const rivalHref = match ? match.href + '&model=' + encodeURIComponent(e.title) : null
  const ownHref = e.i>=0 && !accessory && (db.categories.get(cat)||0)>1
    ? '/own-compare?model=' + encodeURIComponent(e.title) : null
  return { manuals:db.manuals[code]||[], ownHref, rivalHref, e, d, spec, cat, accessory, mobileCare, install, warranty, terms: db.guide.warranty[warrantyCat], care, fee,
    notices: group?.notice,
    feeHref: group ? '/install-cost?tab=new&cat=' + group.key : '/install-cost' }
}
