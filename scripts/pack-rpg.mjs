// RPG 사람형 적: KayKit Adventurers 1.0 (CC0) 캐릭터에서 무기를 골라 남기고 쓸 동작만 남겨요
// 사용법: node scripts/pack-rpg.mjs <kk-adv 폴더 안 Characters/gltf 경로>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, resample, textureCompress, meshopt, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const SRC = process.argv[2]
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const CLIPS = ['Idle', '2H_Melee_Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab', '2H_Ranged_Shoot', '2H_Ranged_Aiming', 'Spellcast_Shoot', 'Spellcast_Long', 'Spellcasting', 'Block', 'Block_Attack', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B', 'Cheer', 'Dodge_Backward', 'Jump_Full_Short', 'Throw']
const JOBS = [
  ['Knight', 'RPG_Knight', ['1H_Sword', 'Spike_Shield']],
  ['Knight', 'RPG_Knight2H', ['2H_Sword']],
  ['Barbarian', 'RPG_Barbarian', ['2H_Axe']],
  ['Barbarian', 'RPG_BarbarianDual', ['1H_Axe', '1H_Axe_Offhand']],
  ['Mage', 'RPG_Mage', ['2H_Staff']],
  ['Rogue', 'RPG_Rogue', ['Knife', 'Knife_Offhand']],
  ['Rogue_Hooded', 'RPG_Crossbow', ['2H_Crossbow']],
]
const WEAPONS = new Set(['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug', 'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'])
for (const [file, out, keep] of JOBS) {
  const doc = await io.read(path.join(SRC, file + '.glb'))
  const root = doc.getRoot()
  for (const n of root.listNodes()) if (n.getMesh() && WEAPONS.has(n.getName()) && !keep.includes(n.getName())) n.dispose()
  for (const a of root.listAnimations()) if (!CLIPS.includes(a.getName())) a.dispose()
  await doc.transform(dedup(), prune({ keepLeaves: false }), resample({ tolerance: 0.002 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], lossless: true }))
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), prune({ keepLeaves: true }))
  const o = path.resolve('public/assets/enemies', out + '.glb')
  await io.write(o, doc)
  console.log(out, Math.round(fs.statSync(o).size / 1024), 'KB')
}
