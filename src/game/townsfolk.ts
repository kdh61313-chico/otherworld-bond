import * as THREE from 'three'
import { Avatar, HAIR_COLORS, SKIN_TONES, OUTFIT_COLORS } from '../char/avatar'
import type { Look } from '../save'
import type { World } from '../world/world'
import { PLACES } from '../world/terrain'

// 마을을 오가는 주민들. 말을 걸면 진행에 맞는 소문을 들려줘요
const LINES_CH1 = [
  '요즘 서쪽 들판 늑대들 눈빛이 이상해요. 밤에는 성문 밖에 안 나가요.',
  '동쪽 제국 상단이 이번 달엔 안 왔어요. 국경이 시끄럽다나 봐요.',
  '오르반 영감? 젊을 땐 대륙에서 제일가는 모험가였대요. 지금은 광장에서 꾸벅꾸벅 졸지만요.',
  '광장 샘물은 마시면 몸이 가벼워진대요. 믿거나 말거나.',
  '서쪽 끝 유적엔 가지 마세요. 옛날부터 거긴 공기가 무거워요.',
  '말이 있으면 서쪽 큰길도 금방이에요. 오르반 영감이 마구간 열쇠를 갖고 있다던데.',
]
const LINES_CH2 = [
  '북쪽 하젤 마을 사람들이 피난을 고민한대요. 묘지에서 해골이 걸어 나온다나.',
  '은빛 매 문장 말이에요? 발크레스트 기사단... 20년 전에 통째로 사라졌죠.',
  '학원 교수가 하젤에 와 있대요. 돌덩이만 보면 눈이 반짝이는 사람이라던데.',
  '용의 무덤에 진짜 용 뼈가 있다니까요! 우리 할아버지가 봤대요.',
  '요즘 왕국 정보부 사람들이 교역 도시에도 돌아다녀요. 조심해요.',
]
const LINES_HAZEL = [
  '레오나 님이 오신 뒤로 밤에 잠을 좀 자요.',
  '설산 쪽에서 내려오는 바람이 차가워졌어요. 설인이 내려왔다는 소문도 있고요.',
  '묘지에 묻힌 건 20년 전 전쟁 때 병사들이에요. 다들 이 마을 사람 가족이었죠.',
  '선돌은 옛날부터 그 자리에 서 있었어요. 아이들이 올라가서 놀곤 했는데.',
]

interface Walker { avatar: Avatar; pos: THREE.Vector3; path: THREE.Vector3[]; i: number; wait: number; label: HTMLDivElement; town: 'city' | 'hazel'; name: string; seed: number }

const NAMES = ['짐꾼 한스', '빵집 마르타', '소년 핀', '대장장이 브론', '여행자 엘라', '경비병 토르', '꽃 파는 리사', '어부 고든', '양치기 미나', '노인 하멜', '사냥꾼 칼']

export class Townsfolk {
  walkers: Walker[] = []
  private rnd = 11
  constructor(private scene: THREE.Scene, private world: World, layer: HTMLElement) {
    const rand = () => ((this.rnd = (this.rnd * 16807) % 2147483647) / 2147483647)
    const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
    const mk = (town: 'city' | 'hazel', path: [number, number][], k: number) => {
      const body = rand() < 0.5 ? 'm' : 'f'
      const look: Look = {
        model: 0, body, style: rand() < 0.6 ? 'peasant' : 'ranger', hairStyle: Math.floor(rand() * (body === 'm' ? 6 : 5)),
        beard: body === 'm' && rand() < 0.35, hair: pick(HAIR_COLORS), skin: pick(SKIN_TONES), outfit: pick(OUTFIT_COLORS), height: 0.92 + rand() * 0.14,
      } as Look
      const avatar = new Avatar(look, 'human')
      const pts = path.map(([x, z]) => new THREE.Vector3(x, world.groundAt(x, z), z))
      const pos = pts[0].clone()
      avatar.root.position.copy(pos)
      avatar.play('walk', true)
      scene.add(avatar.root)
      const label = document.createElement('div')
      label.className = 'name-tag npc-tag folk'
      const name = NAMES[k % NAMES.length]
      label.textContent = name
      layer.appendChild(label)
      this.walkers.push({ avatar, pos, path: pts, i: 1, wait: rand() * 3, label, town, name, seed: k })
    }
    // 교역 도시: 광장 둘레와 큰길을 오가요
    const ring = (r: number, a0: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r] })
    mk('city', ring(15, 0, 8), 0)
    mk('city', ring(15, Math.PI, 8).reverse(), 1)
    mk('city', [[-52, 2], [-30, 1], [-14, 3], [-30, -1]], 2)
    mk('city', [[50, -1], [30, 1], [16, -2], [30, 2]], 3)
    mk('city', ring(30, 0.4, 10), 4)
    mk('city', ring(34, 2.4, 10).reverse(), 5)
    mk('city', [[3, -50], [2, -30], [-2, -16], [1, -30]], 6)
    mk('city', [[-2, 50], [1, 32], [3, 16], [0, 32]], 7)
    // 하젤: 우물 둘레
    const { x: bx, y: bz } = PLACES.border
    mk('hazel', ring(9, 0, 6).map(([x, z]) => [bx + x, bz + z]), 8)
    mk('hazel', ring(12, 2, 7).reverse().map(([x, z]) => [bx + x, bz + z]), 9)
    mk('hazel', [[bx - 4, bz + 26], [bx - 2, bz + 12], [bx + 6, bz + 6], [bx - 2, bz + 12]], 10)
  }

  /** 가까운 주민 (말 걸기용) */
  near(p: THREE.Vector3, r = 2.6) { return this.walkers.find((w) => w.pos.distanceTo(p) < r) ?? null }

  line(w: Walker, chapter: number) {
    const pool = w.town === 'hazel' ? LINES_HAZEL : chapter >= 2 ? [...LINES_CH2, ...LINES_CH1.slice(0, 2)] : LINES_CH1
    w.seed++
    return `${w.name}: ${pool[w.seed % pool.length]}`
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.Camera) {
    const v = new THREE.Vector3()
    for (const w of this.walkers) {
      const d = w.pos.distanceTo(player)
      const vis = d < 80
      w.avatar.root.visible = vis
      if (!vis) { w.label.style.display = 'none'; continue }
      // 플레이어가 가까이 오면 멈춰서 쳐다봐요
      if (d < 2.4) {
        w.avatar.play('idle', true)
        w.avatar.root.rotation.y = Math.atan2(player.x - w.pos.x, player.z - w.pos.z)
      } else if (w.wait > 0) {
        w.wait -= dt
        w.avatar.play('idle', true)
      } else {
        const tgt = w.path[w.i]
        const dir = tgt.clone().sub(w.pos).setY(0)
        const len = dir.length()
        if (len < 0.4) {
          w.i = (w.i + 1) % w.path.length
          if (Math.random() < 0.35) w.wait = 1.5 + Math.random() * 3
        } else {
          dir.divideScalar(len)
          w.pos.addScaledVector(dir, Math.min(len, 1.35 * dt))
          this.world.resolve(w.pos, 0.4)
          w.pos.y = this.world.groundAt(w.pos.x, w.pos.z)
          const cur = w.avatar.root.rotation.y
          let diff = Math.atan2(dir.x, dir.z) - cur
          diff = Math.atan2(Math.sin(diff), Math.cos(diff))
          w.avatar.root.rotation.y = cur + diff * Math.min(1, dt * 6)
          w.avatar.play('walk', true)
        }
      }
      w.avatar.root.position.copy(w.pos)
      if (d < 45) w.avatar.update(dt)
      v.copy(w.pos).setY(w.pos.y + w.avatar.height + 0.3).project(camera)
      const show = v.z < 1 && d < 14
      w.label.style.display = show ? 'block' : 'none'
      if (show) w.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`
    }
  }

  dispose() { for (const w of this.walkers) { w.avatar.root.removeFromParent(); w.label.remove() } }
}
