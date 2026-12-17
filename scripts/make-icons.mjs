// 앱 아이콘(PNG)을 외부 도구 없이 만들어요: node scripts/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}

function icon(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const mix = (a, b, k) => a + (b - a) * k
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5, v = (y + 0.5) / size - 0.5
      const r = Math.hypot(u, v)
      // 배경: 남색 그라데이션
      let c = [mix(26, 12, y / size), mix(34, 16, y / size), mix(66, 34, y / size)]
      // 문 안쪽 보랏빛
      if (r < 0.27) {
        const k = 1 - r / 0.27
        c = [mix(70, 220, k * k), mix(30, 170, k * k), mix(140, 255, k)]
      }
      // 금색 고리
      const ring = Math.abs(r - 0.31)
      if (ring < 0.045) {
        const k = 1 - ring / 0.045
        c = [mix(c[0], 240, k), mix(c[1], 200, k), mix(c[2], 120, k)]
      }
      // 세로 빛줄기
      if (Math.abs(u) < 0.012 && Math.abs(v) < 0.2) c = [255, 240, 210]
      const i = y * (size * 4 + 1) + 1 + x * 4
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; raw[i + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
  ])
}

mkdirSync('public', { recursive: true })
writeFileSync('public/icon-192.png', icon(192))
writeFileSync('public/icon-512.png', icon(512))
writeFileSync('public/apple-touch-icon.png', icon(180))
writeFileSync('public/app-icon.png', icon(1024))
console.log('아이콘을 만들었어요')
