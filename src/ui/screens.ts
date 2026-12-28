import { inkLandscape } from './inkscape'
import { JOBS, JOB_ORDER, RACES, RARITY_COLOR, rollRace, type JobId, type RaceDef } from '../data'
import { WEAPON_LOOKS } from '../char/weapons'
import { MODEL_PRESETS, HAIR_COLORS, OUTFIT_COLORS, HAIR_STYLES, SKIN_TONES } from '../char/avatar'
import { FACE_SLIDERS, EYE_COLORS, LIP_COLORS, SHADOW_COLORS, MARK_COLORS, MARKS } from '../char/face'
import { HATS, EARRINGS, DECOS, TIES } from '../char/accessories'
import type { Look, Settings } from '../save'

export const h = (html: string) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild as HTMLElement
}
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

// ───── 타이틀 ─────
/** 붓 질감·먹 번짐용 SVG 필터 (한 번만 넣어요) */
export function inkFilters() {
  if (document.getElementById('ink-defs')) return
  const d = document.createElement('div')
  d.id = 'ink-defs'
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'
  d.innerHTML = `<svg width="0" height="0"><defs>
    <filter id="brush" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter>
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="3"/></filter>
    <filter id="inkedge" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="2"/><feDisplacementMap in="SourceGraphic" scale="120"/></filter>
  </defs></svg>`
  document.body.appendChild(d)
}

/** 먹이 번져 화면을 덮었다가 걷히는 전환 */
export function inkTransition(mid: () => void, opt: { msg?: string; hold?: number } = {}) {
  inkFilters()
  const f = document.createElement('div')
  f.className = 'inkwipe'
  f.innerHTML = '<div class="blot b2"></div><div class="blot"></div>'
  const r = () => `${30 + Math.random() * 40}%`
  f.style.setProperty('--x', r()); f.style.setProperty('--y', r())
  f.style.setProperty('--x2', r()); f.style.setProperty('--y2', r())
  document.body.appendChild(f)
  let m: HTMLElement | null = null
  if (opt.msg) { m = document.createElement('div'); m.className = 'inkmsg'; m.innerHTML = opt.msg; document.body.appendChild(m) }
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('on')))
  const hold = opt.hold ?? 0
  setTimeout(() => {
    if (m) m.style.opacity = '1'
    setTimeout(() => {
      if (m) m.style.opacity = '0'
      setTimeout(() => {
        mid()
        f.classList.add('out')
        setTimeout(() => { f.remove(); m?.remove() }, 1200)
      }, m ? 600 : 0)
    }, hold)
  }, 780)
}

export function titleScreen(hasSave: boolean, cb: { start(): void; cont(): void; settings(): void }) {
  inkFilters()
  const el = h(`<div class="screen title-screen">
    <div class="ink-logo">
      <div class="han"><i>異</i><i>界</i><i>緣</i></div>
      <div class="side">
        <div class="ko">이계연</div>
        <div class="sub">두 세계를 잇는 인연</div>
        <div class="seal"><span>異</span><span>界</span><span>之</span><span>緣</span></div>
      </div>
    </div>
    <nav class="menu-col">
      ${hasSave ? '<button class="tbtn primary" data-a="cont"><span>이어하기</span></button>' : ''}
      <button class="tbtn ${hasSave ? '' : 'primary'}" data-a="start"><span>새로운 여정</span></button>
      <button class="tbtn" data-a="settings"><span>설정</span></button>
    </nav>
    <div class="press">시즌 1 · 서쪽 왕국과 동쪽 제국</div>
    <div class="version">본편 0.4</div>
  </div>`)
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => cb[b.dataset.a as 'start']()))
  document.body.appendChild(el)
  inkLandscape(el)
  document.body.classList.add('title-mode')
  new MutationObserver((_, o) => { if (!el.isConnected) { document.body.classList.remove('title-mode'); o.disconnect() } }).observe(document.body, { childList: true })
  return el
}

// ───── 캐릭터 만들기 ─────
export interface CreateResult { name: string; job: JobId; look: Look; vrm: ArrayBuffer | null; weaponLook: [number, number] }
export interface WeaponPick { show: 0 | 1; looks: [number, number] }

function randomLook(l: Look) {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  const r = (a = 0.8) => +(((Math.random() * 2 - 1) * a).toFixed(2))
  l.body = pick(['m', 'f'] as const)
  l.style = pick(['ranger', 'peasant'] as const)
  l.hairStyle = pick([0, 1, 2, 3, 4, 5].filter((i) => i !== 5 || l.body === 'm'))
  l.hair = pick(HAIR_COLORS); l.skin = pick(SKIN_TONES); l.outfit = pick(OUTFIT_COLORS)
  l.beard = l.body === 'm' && Math.random() < 0.3
  l.face = Object.fromEntries(FACE_SLIDERS.map((f) => [f.key, r(0.7)]))
  l.eye = { color: pick(EYE_COLORS), pupil: 1 }
  l.bodyS = { build: r(0.6), shoulder: r(0.5), head: r(0.3), leg: r(0.4) }
  l.colors = { top: pick(OUTFIT_COLORS), legs: pick(OUTFIT_COLORS), acc: pick(['#8a3a3a', '#3a3a8a', '#3a6a3a', '#d8c070']) }
  l.acc = { hat: Math.random() < 0.4 ? pick([1, 2, 4, 5, 6, 7, 8]) : 0, ear: Math.random() < 0.4 ? pick([1, 2, 3, 4]) : 0, tie: Math.random() < 0.25 ? pick([1, 2, 3, 4]) : 0, deco: Math.random() < 0.3 ? pick([1, 2, 3]) : 0 }
  l.acc.hood = l.acc.hat === 1
  l.makeup = l.body === 'f' && Math.random() < 0.6 ? { lip: pick(LIP_COLORS), lipA: 0.5, blush: 0.3 } : {}
}

export function createScreen(onChange: (job: JobId, look: Look, vrm: ArrayBuffer | null, wp: WeaponPick) => void, onDone: (r: CreateResult) => void, onBack: () => void, onTurn?: (d: number) => void) {
  let job: JobId = 'swordsman'
  const p0 = MODEL_PRESETS[0]
  const look: Look = { model: 0, body: p0.body, style: p0.outfit, hairStyle: p0.hairStyle, hair: p0.hair, skin: SKIN_TONES[1], outfit: p0.outfitColor, height: 1, beard: false }
  let vrm: ArrayBuffer | null = null
  let tab: 'job' | 'look' | 'vrm' = 'job'
  const wp: WeaponPick = { show: 0, looks: [0, 0] }
  const el = h(`<div class="create">
    <div class="side panel ornate">
      <div class="ph"><h2>여정을 떠날 이</h2><small>캐릭터 만들기</small></div>
      <label class="field"><span>이름</span><input type="text" maxlength="12" placeholder="이름을 지어 주세요" data-k="name" /></label>
      <div class="seg" data-k="tabs"><button data-tab="job">직업</button><button data-tab="look">외형</button><button data-tab="vrm">VRM</button></div>
      <div class="tabbody" data-k="body"></div>
      <div class="row end"><button class="btn" data-k="back">뒤로</button><button class="btn primary" data-k="next">종족 뽑기로</button></div>
    </div>
    <div class="turn"><button class="btn round" data-turn="-1">◀</button><span>돌려 보기</span><button class="btn round" data-turn="1">▶</button></div>
  </div>`)
  const k = (n: string) => el.querySelector(`[data-k="${n}"]`) as HTMLElement
  const sw = (list: string[], cur: string, key: string) => `<div class="swatches">${list.map((c) => `<button class="swatch ${c === cur ? 'on' : ''}" style="--c:${c}" data-${key}="${c}"></button>`).join('')}</div>`
  const opt = (label: string, items: [string, string, boolean][]) => `<div class="grp"><h3>${label}</h3><div class="chips">${items.map(([v, t, on]) => `<button class="chip ${on ? 'on' : ''}" ${v}>${t}</button>`).join('')}</div></div>`
  const LOOK_TABS: [string, string][] = [['base', '체형'], ['face', '얼굴'], ['eyes', '눈·화장'], ['hair', '머리'], ['outfit', '옷'], ['acc', '장신구']]
  let sub = 'base'
  const get = (path: string): unknown => path.split('.').reduce<any>((o, p) => (o == null ? undefined : o[p]), look)
  const put = (path: string, v: unknown) => {
    const ps = path.split('.')
    let o: any = look
    for (const p of ps.slice(0, -1)) o = o[p] ??= {}
    o[ps[ps.length - 1]] = v
  }
  const slider = (path: string, label: string, lo: string, hi: string, min = -1, max = 1, step = 0.05, def = 0) =>
    `<div class="sl"><div class="slh"><span>${label}</span><small>${lo} · ${hi}</small></div><input type="range" min="${min}" max="${max}" step="${step}" value="${(get(path) as number) ?? def}" data-set="${path}" /></div>`
  const chips = (path: string, label: string, names: string[], cur: unknown, vals?: unknown[]) =>
    `<div class="grp"><h3>${label}</h3><div class="chips">${names.map((n, i) => { const v = vals ? vals[i] : i; return `<button class="chip ${v === cur ? 'on' : ''}" data-put="${path}" data-v='${JSON.stringify(v)}'>${n}</button>` }).join('')}</div></div>`
  const colors = (path: string, label: string, list: string[], def: string) => {
    const cur = (get(path) as string) ?? def
    return `<div class="grp"><h3>${label}</h3><div class="swatches">${list.map((c) => `<button class="swatch ${c === cur ? 'on' : ''}" style="--c:${c}" data-put="${path}" data-v='"${c}"'></button>`).join('')}<label class="swatch pick" title="직접 고르기" style="--c:${cur}"><input type="color" value="${cur}" data-set="${path}" data-color="1" /></label></div></div>`
  }
  const toggle = (path: string, label: string, def: boolean) => {
    const on = (get(path) as boolean) ?? def
    return `<button class="chip ${on ? 'on' : ''}" data-put="${path}" data-v='${!on}'>${label}</button>`
  }
  const lookBody = () => {
    const f = look.body === 'f'
    const ranger = look.style === 'ranger'
    if (sub === 'base') return `<div class="grp"><h3>추천 모습</h3><div class="chips">${MODEL_PRESETS.map((m, i) => `<button class="chip ${i === look.model ? 'on' : ''}" data-model="${i}">${m.name}</button>`).join('')}</div></div>`
      + opt('성별', [['data-body="m"', '남성', look.body === 'm'], ['data-body="f"', '여성', f]])
      + `<div class="grp"><h3>피부</h3>${sw(SKIN_TONES, look.skin, 'skin')}</div>`
      + `<div class="grp"><h3>몸</h3>` + slider('height', '키', '작게', '크게', 0.9, 1.1, 0.01, 1)
      + slider('bodyS.build', '체격', '마른', '건장한') + slider('bodyS.shoulder', '어깨', '좁게', '넓게') + slider('bodyS.head', '머리 크기', '작게', '크게') + slider('bodyS.leg', '다리 길이', '짧게', '길게') + `</div>`
      + `<button class="btn sm" data-k="rand">무작위로 만들기</button>`
    if (sub === 'face') {
      let html = ''
      for (const g of ['눈', '눈썹', '코', '입', '얼굴형']) html += `<div class="grp"><h3>${g}</h3>${FACE_SLIDERS.filter((x) => x.group === g).map((x) => slider('face.' + x.key, x.label, x.lo, x.hi)).join('')}</div>`
      return html + colors('brow', '눈썹 색', HAIR_COLORS, look.hair) + `<button class="btn sm" data-k="faceReset">얼굴 처음대로</button>`
    }
    if (sub === 'eyes') return colors('eye.color', '눈동자 색', EYE_COLORS, EYE_COLORS[0])
      + `<div class="grp">` + slider('eye.pupil', '동공 크기', '작게', '크게', 0.6, 1.6, 0.05, 1) + `<div class="chips">${toggle('eye.slit', '세로 동공', false)}${toggle('eye.glow', '빛나는 눈', false)}</div></div>`
      + colors('makeup.lip', '입술 색', LIP_COLORS, LIP_COLORS[0]) + `<div class="grp">` + slider('makeup.lipA', '입술 진하기', '없음', '진하게', 0, 1, 0.05, 0)
      + slider('makeup.blush', '볼 홍조', '없음', '진하게', 0, 1, 0.05, 0) + `</div>`
      + colors('makeup.shadow', '눈 화장 색', SHADOW_COLORS, SHADOW_COLORS[0]) + `<div class="grp">` + slider('makeup.shadowA', '눈 화장 진하기', '없음', '진하게', 0, 1, 0.05, 0)
      + slider('makeup.freckles', '주근깨', '없음', '많이', 0, 1, 0.05, 0) + `</div>`
      + chips('makeup.mark', '문양·흉터', MARKS, look.makeup?.mark ?? 0)
      + colors('makeup.markColor', '문양 색', MARK_COLORS, MARK_COLORS[0])
    if (sub === 'hair') return chips('hairStyle', '머리 모양', HAIR_STYLES, look.hairStyle)
      + chips('acc.tie', '묶은 머리', TIES, look.acc?.tie ?? 0)
      + (f ? '' : `<div class="grp"><h3>수염</h3><div class="chips">${toggle('beard', '수염', false)}</div></div>`)
      + `<div class="grp"><h3>머리 색</h3>${sw(HAIR_COLORS, look.hair, 'hair')}<label class="swatch pick" style="--c:${look.hair}"><input type="color" value="${look.hair}" data-set="hair" data-color="1" /></label></div>`
    if (sub === 'outfit') {
      const src = (slot: string, label: string) => chips('parts.' + slot, label, ['여행자', '평상복'], (look.parts as any)?.[slot] ?? look.style, ['ranger', 'peasant'])
      return opt('기본 옷차림', [['data-style="ranger"', '여행자 옷', ranger], ['data-style="peasant"', '평상복', !ranger]])
        + src('top', '윗옷') + src('arms', '소매') + src('legs', '바지') + src('feet', '신발')
        + `<div class="grp"><h3>덧대기</h3><div class="chips">${toggle('acc.pauldron', '어깨 보호대', ranger)}${toggle('acc.belt', '허리띠', ranger)}${toggle('acc.bracer', '팔 보호대', ranger)}</div></div>`
        + colors('colors.top', '윗옷 색', OUTFIT_COLORS, look.outfit) + colors('colors.arms', '소매 색', OUTFIT_COLORS, look.colors?.top ?? look.outfit)
        + colors('colors.legs', '바지 색', OUTFIT_COLORS, look.outfit) + colors('colors.feet', '신발 색', OUTFIT_COLORS, look.outfit)
    }
    return chips('acc.hat', '모자·머리 장식', HATS, look.acc?.hat ?? (look.acc?.hood ? 1 : 0))
      + chips('acc.ear', '귀걸이', EARRINGS, look.acc?.ear ?? 0)
      + chips('acc.deco', '목·어깨 장식', DECOS, look.acc?.deco ?? 0)
      + colors('colors.acc', '장식 색', ['#8a3a3a', '#3a3a8a', '#3a6a3a', '#d8c070', '#2a2a2a', '#e8e2d6', '#6a3a8a', '#c06a2a'], '#8a3a3a')
  }
  let pending = false
  const changed = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; onChange(job, look, vrm, wp) }) }
  const render = () => {
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab))
    if (tab === 'job') {
      const j = JOBS[job]
      k('body').innerHTML = `<div class="jobs">${JOB_ORDER.map((id) => `<button class="jcard ${id === job ? 'on' : ''}" data-job="${id}"><b>${JOBS[id].name}</b><small>${JOBS[id].line}</small><em>${JOBS[id].role}</em></button>`).join('')}</div>
        <div class="jobinfo">
        <div class="kv"><span>스킬</span><b>${j.skills.map((s) => s.name).join(' · ')}</b></div>
        <div class="kv"><span>궁극기</span><b class="gold">${j.ultimate.name}</b></div></div>
        <div class="kv"><span>무기</span><b>${j.weapons.map((w) => w.name).join(' · ')}</b></div>
        <p class="note">무기는 모험하면서 모양과 능력치가 다른 것을 얻어 바꿔 낄 수 있어요.</p>`
    } else if (tab === 'look') {
      k('body').innerHTML = `<div class="subtabs">${LOOK_TABS.map(([id, n]) => `<button class="${id === sub ? 'on' : ''}" data-sub="${id}">${n}</button>`).join('')}</div>` + lookBody()
      document.dispatchEvent(new CustomEvent('create-zoom', { detail: sub === 'face' || sub === 'eyes' ? 1 : sub === 'hair' || sub === 'acc' ? 0.55 : 0 }))
    } else {
      k('body').innerHTML = `<p class="note">VRoid Studio 등에서 만든 <b>.vrm</b> 파일로 내 캐릭터를 쓸 수 있어요. 걷기, 공격 같은 동작은 자동으로 입혀져요. 종족 특징(귀, 뿔, 꼬리)도 VRM 모델에 붙어요. 얼굴·옷 꾸미기는 기본 모델에만 적용돼요.</p>
        <div class="row"><label class="btn" style="flex:1;text-align:center">VRM 파일 고르기<input type="file" accept=".vrm" data-k="vrm" hidden /></label><button class="btn" data-k="vrmclear">기본 모델로</button></div>
        <div class="note" data-k="vrmnote">${vrm ? 'VRM 모델을 쓰는 중이에요' : '지금은 기본 모델을 써요'}</div>`
      k('vrm').addEventListener('change', async (e) => {
        const f = (e.target as HTMLInputElement).files?.[0]
        if (!f) return
        if (f.size > 40 * 1024 * 1024) { k('vrmnote').textContent = '파일이 너무 커요 (40MB까지)'; return }
        vrm = await f.arrayBuffer()
        k('vrmnote').textContent = `불러온 모델: ${f.name} (${(f.size / 1024 / 1024).toFixed(1)}MB)` + (f.size > 12 * 1024 * 1024 ? ' · 12MB가 넘어서 다른 플레이어에게는 기본 모델로 보여요' : '')
        onChange(job, look, vrm, wp)
      })
      k('vrmclear').addEventListener('click', () => { vrm = null; k('vrmnote').textContent = '지금은 기본 모델을 써요'; onChange(job, look, vrm, wp) })
    }
    if (tab !== 'look') document.dispatchEvent(new CustomEvent('create-zoom', { detail: 0 }))
  }
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (!t.dataset.set) return
    put(t.dataset.set, t.dataset.color ? t.value : Number(t.value))
    if (t.dataset.color) { const lab = t.closest('.pick') as HTMLElement | null; lab?.style.setProperty('--c', t.value) }
    changed()
  })
  el.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.dataset.color) render() })
  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
    if (!t) return
    const d = t.dataset
    if (d.turn) { onTurn?.(Number(d.turn)); return }
    if (d.tab) { tab = d.tab as typeof tab; render(); return }
    if (d.sub) { sub = d.sub; render(); return }
    if (d.put) { put(d.put, JSON.parse(d.v!)); if (d.put === 'acc.hat') { look.acc!.hood = look.acc!.hat === 1 } render(); changed(); return }
    if (d.k === 'faceReset') { look.face = {}; render(); changed(); return }
    if (d.k === 'rand') { randomLook(look); render(); changed(); return }
    if (d.job) { job = d.job as JobId; wp.show = 0; wp.looks = [0, 0] }
    if (d.wshow) wp.show = Number(d.wshow) as 0 | 1
    if (d.wlook) { const [a, b] = d.wlook.split(':').map(Number); wp.looks[a] = b; wp.show = a as 0 | 1 }
    if (d.model) {
      look.model = Number(d.model)
      const p = MODEL_PRESETS[look.model]
      look.body = p.body; look.style = p.outfit; look.hairStyle = p.hairStyle; look.hair = p.hair; look.outfit = p.outfitColor; look.beard = false
    }
    if (d.body) { look.body = d.body as 'm' | 'f'; if (look.body === 'f') look.beard = false }
    if (d.style) { look.style = d.style as 'peasant' | 'ranger'; look.parts = undefined; if (look.acc) { delete look.acc.pauldron; delete look.acc.belt; delete look.acc.bracer } }
    if (d.hs) look.hairStyle = Number(d.hs)
    if (d.beard) look.beard = !look.beard
    if (d.hair) look.hair = d.hair
    if (d.skin) look.skin = d.skin
    if (d.outfit) look.outfit = d.outfit
    if (d.job || d.wshow || d.wlook || d.model || d.body || d.style || d.hs || d.beard || d.hair || d.skin || d.outfit) { render(); onChange(job, look, vrm, wp) }
  })
  k('back').addEventListener('click', () => { el.remove(); onBack() })
  k('next').addEventListener('click', () => {
    const inp = k('name') as HTMLInputElement
    const name = inp.value.trim()
    if (!name) { inp.focus(); inp.placeholder = '이름을 적어 주세요!'; inp.parentElement!.classList.add('warn'); return }
    el.remove()
    onDone({ name, job, look: { ...look }, vrm, weaponLook: [...wp.looks] as [number, number] })
  })
  k('name').addEventListener('keydown', (e) => e.stopPropagation())
  document.body.appendChild(el)
  render()
  onChange(job, look, vrm, wp)
  return el
}

// ───── 종족 뽑기 ─────
export function gachaScreen(rerolls: number, onDone: (race: RaceDef, rerollsLeft: number) => void) {
  const el = h(`<div class="screen gacha">
    <button class="btn skip" data-k="skip">연출 건너뛰기</button>
    <div class="gate" data-k="gate"><div class="light"></div></div>
    <div class="result" data-k="result"></div>
    <div class="row" data-k="actions"></div>
  </div>`)
  const k = (n: string) => el.querySelector(`[data-k="${n}"]`) as HTMLElement
  let race: RaceDef = RACES[0]
  let left = rerolls
  let timers: number[] = []
  const show = () => {
    timers.forEach(clearTimeout)
    timers = []
    const gate = k('gate')
    gate.classList.add('open')
    k('result').innerHTML = `<div class="rarity" style="color:${RARITY_COLOR[race.rarity]}">${race.rarity}</div><div class="race" style="color:${RARITY_COLOR[race.rarity]}">${race.name}</div><div class="ability">${race.ability}</div>`
    k('result').classList.add('show')
    k('skip').classList.add('hidden')
    k('actions').innerHTML = `<button class="btn" data-a="re" ${left <= 0 ? 'disabled' : ''}>다시 뽑기 (${left}회 남음)</button><button class="btn primary" data-a="ok">이 종족으로 시작</button>`
  }
  const roll = () => {
    race = rollRace()
    const gate = k('gate')
    gate.classList.remove('open', 'legend')
    gate.style.setProperty('--glow', RARITY_COLOR[race.rarity])
    k('result').classList.remove('show')
    k('actions').innerHTML = ''
    k('skip').classList.remove('hidden')
    // 차원문이 열리며 빛의 색으로 등급을 알려줘요
    timers.push(window.setTimeout(() => gate.classList.add('open'), 500))
    if (race.rarity === '전설') timers.push(window.setTimeout(() => gate.classList.add('legend'), 1200))
    timers.push(window.setTimeout(show, race.rarity === '전설' ? 3000 : 2000))
  }
  k('skip').addEventListener('click', show)
  k('actions').addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a
    if (a === 're' && left > 0) { left--; roll() }
    if (a === 'ok') { el.remove(); onDone(race, left) }
  })
  document.body.appendChild(el)
  roll()
  return el
}

// ───── 대화창 ─────
export function dialogBox(lines: string[], onDone: () => void) {
  const el = h(`<div class="dialog panel"><div class="who"></div><div class="text"></div><div class="next">클릭 / F / Enter 로 넘기기</div></div>`)
  let i = 0, done = false
  const opened = performance.now()
  const render = () => {
    const line = lines[i]
    const m = line.match(/^([^:()—]{1,8}):\s*(.*)$/)
    ;(el.querySelector('.who') as HTMLElement).textContent = m ? m[1] : ''
    ;(el.querySelector('.text') as HTMLElement).textContent = m ? m[2] : line
  }
  // 한 번 닫힌 대화는 다시 끝나지 않아요 (연타해도 퀘스트가 여러 번 넘어가지 않게)
  let lastAt = 0
  const next = () => {
    if (done) return
    const now = performance.now()
    if (now - opened < 180 || now - lastAt < 120) return // 너무 빠른 연타는 무시
    lastAt = now
    i++
    if (i >= lines.length) { done = true; el.remove(); removeEventListener('keydown', onKey, true); onDone() }
    else render()
  }
  const onKey = (e: KeyboardEvent) => {
    if (done) return
    if (['KeyF', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) next() }
  }
  el.addEventListener('click', next)
  addEventListener('keydown', onKey, true)
  document.body.appendChild(el)
  render()
  return { el, next }
}

// ───── 메뉴 ─────
export interface MenuHooks {
  settings: Settings
  statsHtml(): string
  applySettings(reloadNeeded: boolean): void
  save(): void
  toTitle(): void
  wipe(): void
  close(): void
  extra?: { id: string; label: string; html(): string }[]
  act?(a: string, v: string): boolean
  start?: string
  only?: string[] // 이 화면들만 보여요 (다른 메뉴로 못 넘어가요)
  redeem?(code: string): Promise<string>
}

export function menuScreen(hooks: MenuHooks) {
  const all = [...(hooks.extra ?? [{ id: 'char', label: '캐릭터' }]), { id: 'set', label: '설정' }, { id: 'keys', label: '조작법' }, { id: 'about', label: '게임 정보' }]
  const shown = hooks.only ? all.filter((x) => hooks.only!.includes(x.id)) : all
  const el = h(`<div class="menu"><div class="win panel">
    <div class="mhead"><h2 class="mtitle" data-k="title"></h2>${shown.length > 1 ? `<div class="tabs">${shown.map((x) => `<button data-t="${x.id}">${x.label}</button>`).join('')}</div>` : ''}<button class="mclose" data-a="close" aria-label="닫기">✕</button></div>
    <div class="body" data-k="body"></div>
    <div class="foot"><button class="btn" data-a="save">저장</button><button class="btn" data-a="title">저장하고 타이틀로</button><button class="btn" data-a="wipe">데이터 지우기</button><button class="btn primary" data-a="close">계속하기</button></div>
  </div></div>`)
  const body = el.querySelector('[data-k="body"]') as HTMLElement
  const s = hooks.settings
  const tog = (key: string, on: boolean) => `<button class="toggle ${on ? 'on' : ''}" data-tog="${key}"></button>`
  const tabs: Record<string, () => string> = {
    char: () => hooks.statsHtml(),
    set: () => `
      <div class="opt"><span>그래픽 품질 <small class="note">(바꾸면 다시 불러와요)</small></span><select data-sel="quality"><option value="high" ${s.quality === 'high' ? 'selected' : ''}>높음</option><option value="low" ${s.quality === 'low' ? 'selected' : ''}>낮음 (폰 추천)</option><option value="potato" ${s.quality === 'potato' ? 'selected' : ''}>감자 (렉 심할 때)</option></select></div>
      <div class="opt"><span>타격 연출</span><select data-sel="hitFx"><option value="full" ${s.hitFx === 'full' ? 'selected' : ''}>화려하게</option><option value="calm" ${s.hitFx === 'calm' ? 'selected' : ''}>절제되게</option></select></div>
      <div class="opt"><span>자동 해상도</span><select data-sel="autoRes"><option value="on" ${s.autoRes !== false ? 'selected' : ''}>켜기 (버벅이면 화질을 낮춰요)</option><option value="off" ${s.autoRes === false ? 'selected' : ''}>끄기</option></select></div>
      <div class="opt"><span>FPS 보기</span><select data-sel="showFps"><option value="off" ${!s.showFps ? 'selected' : ''}>숨기기</option><option value="on" ${s.showFps ? 'selected' : ''}>보이기</option></select></div>
      <div class="opt"><span>도움말 팝업</span>${tog('tutorial', s.tutorial)}</div>
      <div class="opt"><span>온라인 (주변 플레이어 보기) <small class="note">(바꾸면 다시 불러와요)</small></span>${tog('online', s.online)}</div>
      <h3>음성 채팅</h3>
      <div class="opt"><span>근접 음성 채팅 <small class="note">(마이크 사용, 온라인이 켜져 있어야 해요)</small></span>${tog('voice', s.voice)}</div>
      <div class="opt"><span>말하는 방식</span><select data-sel="voiceMode"><option value="ptt" ${s.voiceMode === 'ptt' ? 'selected' : ''}>누를 때만 (V 키 · 말하기 버튼)</option><option value="vad" ${s.voiceMode === 'vad' ? 'selected' : ''}>목소리 감지 (항상 켜기)</option></select></div>
      <div class="opt"><span>다른 사람 목소리 크기</span><input type="range" min="0" max="1.5" step="0.05" value="${s.voiceVol}" data-range="voiceVol" /></div>
      <p class="note">가까이 있는 사람일수록 크게 들리고, 멀어지면 작아져요. 파티원 목소리는 거리와 상관없이 들려요.</p>
      <h3>조작</h3>
      <div class="opt"><span>카메라 감도</span><input type="range" min="0.3" max="2" step="0.1" value="${s.sensitivity}" data-range="sensitivity" /></div>
      <h3 style="margin:16px 0 4px;color:var(--accent);font-size:14px">화면 표시 (HUD)</h3>
      <div class="opt"><span>나침반</span>${tog('hud.compass', s.hud.compass)}</div>
      <div class="opt"><span>미니맵</span>${tog('hud.minimap', s.hud.minimap)}</div>
      <div class="opt"><span>퀘스트</span>${tog('hud.quest', s.hud.quest)}</div>
      <div class="opt"><span>채팅창</span>${tog('hud.chat', s.hud.chat)}</div>
      <div class="opt"><span>파티 정보</span>${tog('hud.party', s.hud.party)}</div>
      <h3>코드 입력</h3>
      <p class="note">업데이트 선물 코드를 넣으면 선물을 받아요. 패치 노트에서 코드를 확인할 수 있어요.</p>
      <div class="codebox"><input data-k="code" maxlength="24" placeholder="코드를 입력하세요" autocomplete="off" /><button class="btn" data-a="code">확인</button></div>
      <p class="note" data-k="codemsg"></p>`,
    keys: () => `<table>
      <tr><td>이동</td><td>WASD / 방향키 · 왼쪽 조이스틱</td></tr>
      <tr><td>카메라</td><td>화면 클릭 후 마우스 · 오른쪽 스틱 · 화면 오른쪽 드래그</td></tr>
      <tr><td>기본 공격</td><td>마우스 왼쪽 · 패드 X(□)</td></tr>
      <tr><td>회피</td><td>Shift / 마우스 오른쪽 · 패드 B(○)</td></tr>
      <tr><td>점프 · 경공</td><td>Space (공중에서 한 번 더, 누르고 있으면 활공) · 패드 A(✕)</td></tr>
      <tr><td>스킬</td><td>1·2·3 또는 Q·E·R · 패드 LB, RB, RT</td></tr>
      <tr><td>궁극기</td><td>4 또는 Z · 패드 LT</td></tr>
      <tr><td>무기 교체</td><td>Tab · 패드 Y(△)</td></tr>
      <tr><td>대화 · 상호작용</td><td>F · 패드 십자키 위</td></tr>
      <tr><td>회복약</td><td>H · 패드 십자키 아래</td></tr>
      <tr><td>채팅 · 파티</td><td>Enter · P</td></tr>
      <tr><td>음성 채팅 말하기</td><td>V (누르고 있는 동안) · 화면의 말하기 버튼</td></tr>
      <tr><td>원형 메뉴</td><td>Esc · N · 패드 Start · 화면의 메뉴 버튼</td></tr>
      <tr><td>큰 지도</td><td>M 또는 J (끌어서 움직이기, 휠로 확대)</td></tr></table>`,
    about: () => `<p><b>이계연(異界緣)</b> 본편 · 시즌 1 「서쪽 왕국과 동쪽 제국」</p>
      <p class="note">시즌 1(1~7장)과 시즌 2 「달아오르는 국경」(8~9장)까지 할 수 있어요. 서쪽 왕국, 동쪽 제국, 사막·설원·늪·군도와 숨겨진 왕국들이 열려 있어요. 시즌 3은 준비 중이에요.</p>
      <p class="note">온라인은 서버 없이 기기끼리 직접 연결돼요. 근처 플레이어가 보이고 채팅, 파티, 근접 음성 채팅을 할 수 있어요. 몬스터와 퀘스트 진행은 각자 따로예요.</p>
      <p class="note">저장은 이 기기의 브라우저(앱) 안에만 돼요.</p>
      <h3>만든 이와 에셋</h3>
      <p class="note">3D 모델과 동작: Quaternius, KayKit(Kay Lousberg) — CC0 무료 에셋. 글씨체: 송명, 나눔명조, 고운바탕 — SIL Open Font License.</p>`
  }
  for (const x of hooks.extra ?? []) tabs[x.id] = x.html
  let tab = hooks.start ?? hooks.extra?.[0]?.id ?? 'char'
  const titleEl = el.querySelector('[data-k="title"]') as HTMLElement
  const render = () => {
    body.innerHTML = tabs[tab]()
    titleEl.textContent = all.find((x) => x.id === tab)?.label ?? ''
    el.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab))
  }
  let reload = false
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const tabBtn = t.closest<HTMLButtonElement>('[data-t]')
    if (tabBtn) { tab = tabBtn.dataset.t!; render() }
    const ac = t.closest<HTMLElement>('[data-act]')
    if (ac && hooks.act?.(ac.dataset.act!, ac.dataset.v ?? '')) render()
    const tg = t.closest<HTMLButtonElement>('[data-tog]')
    if (tg) {
      const key = tg.dataset.tog!
      if (key.startsWith('hud.')) { const kk = key.slice(4) as keyof Settings['hud']; s.hud[kk] = !s.hud[kk] }
      else { const kk = key as 'tutorial' | 'online' | 'voice'; s[kk] = !s[kk]; if (kk === 'online') reload = true }
      render()
      hooks.applySettings(false)
    }
    const a = t.closest<HTMLButtonElement>('[data-a]')?.dataset.a
    if (a === 'save') { hooks.save(); (t as HTMLButtonElement).textContent = '저장했어요' }
    if (a === 'code' && hooks.redeem) {
      const inp = el.querySelector('[data-k="code"]') as HTMLInputElement
      const msg = el.querySelector('[data-k="codemsg"]') as HTMLElement
      void hooks.redeem(inp.value).then((m) => { if (m === 'reload') { tab = 'admin'; render(); return } msg.textContent = m; inp.value = '' })
    }
    if (a === 'title') { el.remove(); hooks.save(); hooks.toTitle() }
    if (a === 'wipe' && confirm('저장 데이터를 모두 지울까요? 되돌릴 수 없어요.')) { el.remove(); hooks.wipe() }
    if (a === 'close' || t === el) { el.remove(); hooks.applySettings(reload); hooks.close() }
  })
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement
    if (t.dataset.sel === 'quality') { s.quality = t.value as Settings['quality']; reload = true }
    if (t.dataset.sel === 'hitFx') s.hitFx = t.value as Settings['hitFx']
    if (t.dataset.sel === 'autoRes') s.autoRes = t.value === 'on'
    if (t.dataset.sel === 'showFps') s.showFps = t.value === 'on'
    if (t.dataset.sel === 'voiceMode') s.voiceMode = t.value as Settings['voiceMode']
    hooks.applySettings(false)
  })
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.range === 'sensitivity') { s.sensitivity = Number(t.value); hooks.applySettings(false) }
    if (t.dataset.range === 'voiceVol') { s.voiceVol = Number(t.value); hooks.applySettings(false) }
  })
  // Esc(또는 메뉴·지도 키)로 창 닫기. 글자를 쓰는 중에는 Esc만 받아요
  const onKey = (e: KeyboardEvent) => {
    if (!el.isConnected) { removeEventListener('keydown', onKey, true); return }
    const typing = (e.target as HTMLElement)?.matches?.('input, textarea, select')
    if (e.code !== 'Escape' && (typing || !['KeyN', 'KeyI'].includes(e.code))) return
    e.preventDefault(); e.stopPropagation()
    removeEventListener('keydown', onKey, true)
    el.remove(); hooks.applySettings(reload); hooks.close()
  }
  addEventListener('keydown', onKey, true)
  document.body.appendChild(el)
  render()
  return el
}

// ───── 원형 메뉴: 캐릭터 둘레에 동그랗게 펼쳐진다 ─────
export interface RingItem { id: string; label: string; icon: string; badge?: string }
export function radialMenu(items: RingItem[], onPick: (id: string) => void, onClose: () => void) {
  // 9개가 넘으면 안쪽 고리 8개, 바깥 고리 나머지
  const inner = items.length > 9 ? 8 : items.length
  const el = h(`<div class="ring-wrap"><div class="ring ${items.length > 9 ? 'two' : ''}">
    <svg class="ring-bg" viewBox="-280 -280 560 560"><circle r="${items.length > 9 ? 262 : 194}" /><circle r="${items.length > 9 ? 178 : 106}" class="in" /><circle r="58" class="hub" /></svg>
    ${items.map((it, i) => {
      const outer = i >= inner
      const cnt = outer ? items.length - inner : inner
      const k = outer ? i - inner : i
      const R = items.length > 9 ? (outer ? 220 : 132) : 150
      const a = -Math.PI / 2 + (k / cnt) * Math.PI * 2 + (outer ? Math.PI / cnt : 0)
      return `<button class="ri" data-id="${it.id}" style="--x:${(Math.cos(a) * R).toFixed(1)}px;--y:${(Math.sin(a) * R).toFixed(1)}px;--d:${i * 22}ms"><span class="rico">${it.icon}</span><span class="rlb">${it.label}</span>${it.badge ? `<b class="rbd">${it.badge}</b>` : ''}</button>`
    }).join('')}
    <div class="ring-c" data-k="c">메뉴</div></div></div>`)
  const c = el.querySelector('[data-k="c"]') as HTMLElement
  const close = () => { removeEventListener('keydown', onKey, true); el.classList.add('out'); setTimeout(() => el.remove(), 160) }
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); onClose() }
    const n = Number(e.key)
    if (n >= 1 && n <= items.length) { e.preventDefault(); e.stopPropagation(); close(); onPick(items[n - 1].id) }
  }
  el.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('.ri'); c.textContent = b ? items.find((x) => x.id === b.dataset.id)!.label : '메뉴' })
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ri')
    close()
    if (b) onPick(b.dataset.id!); else onClose()
  })
  addEventListener('keydown', onKey, true)
  document.body.appendChild(el)
  return el
}

export function settingsOnly(settings: Settings, onClose: () => void) {
  return menuScreen({
    settings,
    statsHtml: () => '<p class="note">게임을 시작하면 캐릭터 정보가 여기에 보여요.</p>',
    applySettings: () => {},
    save: () => {},
    toTitle: onClose,
    wipe: () => { localStorage.clear(); indexedDB.deleteDatabase('otherworld-bond'); location.reload() },
    close: onClose
  })
}

export { esc }
