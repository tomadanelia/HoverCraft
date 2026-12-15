import * as T from 'three'
import { vec, axis, random, type Palette } from './geometry'
import { clamp, threat, type State } from './engine'
import { animatePredator, predator } from './predator'
import { smooth } from './route'

export function effects(scene: T.Scene, camera: T.Camera, m: Palette) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const flash = new T.PointLight(0x57baff, 0, 19, 1.6)
  const red = new T.PointLight(0xfe1305, 0, 24, 1.55)
  const burn = new T.PointLight(0xff7422, 0, 25, 1.65)
  const glare = new T.Sprite(m.fire)
  const shine = new T.Sprite(m.glow)
  const beams = new T.Group(),
    burst = new T.Group()
  scene.add(red, flash, burn, beams, burst, camera)
  burst.add(glare, shine)
  const halo = new T.MeshBasicMaterial({
    color: 0x3faaff,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (const side of [-1, 1]) {
    const beam = new T.Group()
    for (const [i, mat] of [m.white, halo].entries()) {
      const r = i ? 0.2 : 0.054
      beam.add(new T.Mesh(new T.CylinderGeometry(r, r, 1, 7), mat))
    }
    beam.userData.side = side
    beams.add(beam)
  }
  const sparks = new T.InstancedMesh(new T.BoxGeometry(0.065, 0.065, 1), m.orange, 58)
  sparks.frustumCulled = false
  burst.add(sparks)
  const vectors = Array.from({ length: sparks.count }, (_, i) =>
    vec(random(i + 1) - 0.5, random(i + 42) - 0.5, random(i + 200) - 0.44)
      .normalize()
      .multiplyScalar(7 + random(i + 68) * 16),
  )
  const shard = new T.Object3D()
  const intruder = predator(m)
  const frame = new T.Group()
  frame.add(intruder)
  camera.add(frame)
  const fog = scene.fog as T.FogExp2
  const steel = fog.color.clone(),
    night = new T.Color(0x10151e)
  let tension = 0
  return {
    dispose() {
      halo.dispose()
      sparks.dispose()
    },
    draw(
      s: State,
      ship: T.Group,
      dt: number,
      at: (point: { x: number; y: number; z: number }) => T.Vector3,
    ) {
      const enemy = threat(s)
      const winding = enemy?.hunter?.phase === 'coiling'
      const since = s.t - s.breach
      const contact = since < 0.57
      const level = contact
        ? 1
        : enemy
          ? winding || enemy.hunter?.phase === 'lunging'
            ? 0.97
            : 0.55
          : 0
      tension += (level - tension) * (1 - Math.exp(-dt * 5))
      fog.color.copy(steel).lerp(night, tension)
      ;(scene.background as T.Color).copy(fog.color)
      red.intensity = 0
      if (enemy) {
        red.position.copy(at(enemy)).addScaledVector(camera.getWorldDirection(vec()), -4)
        red.intensity = (winding ? 465 : 133) * (1 + 0.14 * Math.sin(s.t * 12))
      }
      frame.visible = contact && !reduced
      if (contact) {
        const exit = smooth((since - 0.24) / 0.33)
        frame.position.set(0.55 * exit, exit * 8 + 0.16, -6.85 - 4 * (1 - smooth(since / 0.13)))
        frame.rotation.z = -0.27 + exit * 0.66
        animatePredator(intruder, s.t, 'lunging')
        red.position.copy(camera.localToWorld(vec(0.88, 0.36, -1.7)))
        red.intensity = 21 * (1 - exit)
      }
      const p = s.shot
      flash.intensity = burn.intensity = 0
      beams.visible = burst.visible = false
      if (!p) return tension
      const age = s.t - p.time,
        point = at(p)
      if (age < 0.155) {
        beams.visible = true
        flash.position.copy(ship.localToWorld(vec(0, 2, -3.4)))
        flash.intensity = 197 * (1 - age / 0.155)
        for (const beam of beams.children) {
          const start = ship.localToWorld(vec(beam.userData.side * 2.38, 0.92, -2.62))
          const dir = point.clone().sub(start)
          const radius = 1 - age / 0.16
          beam.scale.set(radius, dir.length(), radius)
          beam.quaternion.setFromUnitVectors(axis, dir.normalize())
          beam.position.copy(start).lerp(point, 0.5)
        }
      }
      if (p.hit) {
        const life = clamp(1 - age / (p.destroyed ? 0.68 : 0.32), 0, 1)
        burst.visible = life > 0
        burst.position.copy(point)
        burn.position.copy(point)
        burn.color.setHex(p.destroyed ? 0xff6122 : 0x6dcaff)
        burn.intensity = (p.destroyed ? 780 : 330) * life ** 3
        glare.scale.setScalar(p.destroyed ? life ** 2 * 36 : 0)
        shine.scale.setScalar(life ** 4 * 20)
        for (let i = 0; i < vectors.length; i++) {
          const v = vectors[i]
          shard.position.copy(v).multiplyScalar(age * (p.destroyed ? 1 : 0.65))
          shard.position.y -= age * age * 8
          shard.lookAt(shard.position.clone().add(v))
          shard.scale.set(life, life, life * (p.destroyed ? 1.6 : 0.71))
          shard.updateMatrix()
          sparks.setMatrixAt(i, shard.matrix)
        }
        sparks.instanceMatrix.needsUpdate = true
      }
      return tension
    },
  }
}
