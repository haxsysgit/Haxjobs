// The Hax mascot, live. The model is authored in Blender (brand/hax3d/build_hax_mascot.py) and exported to
// brand/hax-mascot.glb; Three.js loads that same asset, lights it and gives it breath, a tracking eye, a blink,
// status dots and a little boop on click. Its whole body turns toward the pointer anywhere on the page, within
// fixed limits so it never spins upside down. Motion is skipped under prefers-reduced-motion and the WebGL scene
// is only built when this component actually mounts, so the app's non-visual tests never initialise Three.js.
import React, { useEffect, useRef, useState } from 'react'
import HAX_MASCOT_GLB from '../../../brand/hax-mascot.glb'
import { Mark } from './icons.jsx'
import CSS_HAX3D from './HaxMascot3D.css'

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value))
const ease = (current, target, speed, dt) => current + (target - current) * (1 - Math.exp(-speed * dt))

function radialTexture(THREE, stops) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [at, colour] of stops) gradient.addColorStop(at, colour)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function HaxMascot3D({ busy = false, label = 'Hax, your job-search companion. Say hello.', onOpen = null }) {
  const canvasRef = useRef(null)
  const boopRef = useRef(null)
  const busyRef = useRef(busy)
  const [failed, setFailed] = useState(false)
  busyRef.current = busy

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}

    const mount = async () => {
      const canvas = canvasRef.current
      if (!canvas) return
      let THREE
      let GLTFLoader
      try {
        THREE = await import('three')
        ;({ GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'))
      } catch (error) {
        console.warn('haxjobs: the 3D mascot library did not load', error)
        if (!disposed) setFailed(true)
        return
      }
      if (disposed) return

      let renderer
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
      } catch (error) {
        console.warn('haxjobs: WebGL is not available for the mascot', error)
        if (!disposed) setFailed(true)
        return
      }
      renderer.setClearColor(0x000000, 0)
      // Render at least at 2x so the small hero cube stays crisp on standard-density screens, capped at 3x.
      renderer.setPixelRatio(Math.min(3, Math.max(2, window.devicePixelRatio || 1)))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.NeutralToneMapping
      renderer.toneMappingExposure = 1.06

      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 40)
      // Backed off from the first pass so the cube fits comfortably inside the inner orbit, even at full turn.
      camera.position.set(2.01, 1.17, 7.70)
      camera.lookAt(0, 0.0, 0)

      scene.add(new THREE.HemisphereLight(0xd6eeff, 0x05080d, 1.1))
      const key = new THREE.DirectionalLight(0xfff1de, 2.4)
      key.position.set(-3.2, 4.4, 6.0)
      scene.add(key)
      const rimRight = new THREE.DirectionalLight(0x1c9ce5, 1.9)
      rimRight.position.set(4.0, 1.2, 1.4)
      scene.add(rimRight)
      const rimBack = new THREE.DirectionalLight(0x77d2ff, 1.6)
      rimBack.position.set(-2.2, 3.6, -3.4)
      scene.add(rimBack)
      const fill = new THREE.DirectionalLight(0xe2f1ff, 0.45)
      fill.position.set(0.8, -3.2, 4.2)
      scene.add(fill)
      // The visor's blue pool on the face: the real-time counterpart of the Blender spill light.
      const visorSpill = new THREE.PointLight(0x1c9ce5, 2.4, 2.8, 2)
      visorSpill.position.set(0, 0.18, 1.28)
      scene.add(visorSpill)

      let gltf
      try {
        const loader = new GLTFLoader()
        const bytes = HAX_MASCOT_GLB
        const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        gltf = await loader.parseAsync(data, '')
      } catch (error) {
        console.warn('haxjobs: the 3D mascot model did not load', error)
        renderer.dispose()
        if (!disposed) setFailed(true)
        return
      }
      if (disposed) { renderer.dispose(); return }

      const hax = gltf.scene.getObjectByName('HaxMascot') || gltf.scene
      scene.add(gltf.scene)

      const eye = hax.getObjectByName('HaxEye')
      const visor = hax.getObjectByName('HaxVisor')
      const dots = ['A', 'B', 'C'].map((name) => hax.getObjectByName('HaxDot' + name)).filter(Boolean)

      // Tune the Blender materials for the live scene: satin black body, brand-blue visor, a white eye and the
      // three status orbs that the animation lights up.
      const materials = new Map()
      hax.traverse((node) => {
        if (node.isMesh && node.material) {
          if (!materials.has(node.material.uuid)) materials.set(node.material.uuid, node.material)
        }
      })
      for (const material of materials.values()) {
        if (material.name === 'HaxVisor') {
          material.emissive.set('#1C9CE5')
          material.emissiveIntensity = 0.95
          material.roughness = 0.28
        } else if (material.name === 'HaxEye') {
          material.emissive.set('#ECF9FF')
          material.emissiveIntensity = 1.5
        }
      }
      const visorMaterial = [...materials.values()].find((m) => m.name === 'HaxVisor')
      const eyeMaterial = [...materials.values()].find((m) => m.name === 'HaxEye')
      const dotMaterials = dots.map((dot) => {
        dot.material = dot.material.clone()
        dot.material.emissive = new THREE.Color('#219FEA')
        dot.material.emissiveIntensity = 0.1
        return dot.material
      })

      const eyeHome = eye ? eye.position.clone() : null
      const visorX = visor ? visor.position.x : 0
      const eyeReach = 0.455

      // Additive light pools: a blue halo behind the body and a soft bloom over the visor. They are made at runtime
      // so the exported GLB keeps clean, standard PBR materials for every other viewer.
      const haloTexture = radialTexture(THREE, [[0, 'rgba(76,190,255,.50)'], [0.42, 'rgba(28,156,229,.22)'], [1, 'rgba(28,156,229,0)']])
      const bloomTexture = radialTexture(THREE, [[0, 'rgba(126,220,255,.62)'], [0.38, 'rgba(38,168,240,.30)'], [1, 'rgba(28,156,229,0)']])
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true, opacity: 0.4, toneMapped: false }))
      halo.position.set(0, 0, -1.02)
      halo.scale.set(4.5, 4.5, 1)
      hax.add(halo)
      const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: bloomTexture, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0.3, toneMapped: false }))
      bloom.position.set(0, 0.18, 1.0)
      bloom.scale.set(2.6, 1.18, 1)
      bloom.renderOrder = 4
      hax.add(bloom)

      const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
      let reduced = Boolean(reduceQuery?.matches)
      let onScreen = true
      let raf = 0
      let last = 0
      let elapsed = 0
      let pressAt = -10
      let blinkStart = -10
      let blinkAt = 2.4 + Math.random() * 2.2
      let hovered = false
      let pointerActive = false
      let pointerX = 0
      let pointerY = 0
      let eyeGaze = -0.2
      let yaw = 0
      let pitch = 0
      let roll = 0
      let scale = 1
      const rootY = hax.position.y

      const resize = () => {
        const rect = canvas.getBoundingClientRect()
        const width = Math.max(1, Math.round(rect.width))
        const height = Math.max(1, Math.round(rect.height))
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        renderPose(0, true)
      }

      const renderPose = (dt, snap = false) => {
        const t = elapsed
        const busyNow = Boolean(busyRef.current)
        const sincePress = t - pressAt
        const pressP = clamp(sincePress / 0.72, 0, 1)
        const boop = sincePress >= 0 && sincePress < 0.72 ? Math.sin(Math.PI * pressP) : 0
        const breathing = reduced ? 0 : 1

        // Idle gaze drifts around the left half of the bar; a pointer anywhere in the window pulls the eye and the
        // whole body toward it. The body turns up to about 31 degrees left or right and 15 degrees up or down,
        // filtered with easing so it feels like a character leaning into the cursor, not a turntable.
        const idleGaze = -0.11 + (Math.sin(t * 0.55) * 0.20 + Math.sin(t * 1.31 + 0.8) * 0.055)
        const targetGaze = pointerActive && !reduced ? clamp(pointerX, -1, 1) * eyeReach : idleGaze * breathing
        eyeGaze = snap ? targetGaze : ease(eyeGaze, targetGaze, pointerActive ? 9.0 : 3.2, dt)
        if (eye && eyeHome) {
          eye.position.x = visorX + eyeGaze
          eye.position.y = eyeHome.y
          if (!reduced) {
            if (t > blinkAt) { blinkStart = t; blinkAt = t + 2.5 + Math.random() * 3.6 }
            const blinkP = clamp((t - blinkStart) / 0.16, 0, 1)
            const blink = blinkStart >= 0 && t - blinkStart < 0.16 ? 1 - Math.sin(Math.PI * blinkP) * 0.86 : 1
            const surprise = 1 + boop * 0.08
            eye.scale.set(1 + (1 - blink) * 0.10, blink * surprise, 1)
          } else {
            eye.scale.set(1, 1, 1)
          }
        }

        const turning = pointerActive && !reduced
        const idleWeight = turning ? 0.28 : 1
        const targetYaw = (turning ? pointerX * 0.54 : 0) + (Math.sin(t * 0.5) * 0.06) * breathing * idleWeight
        const targetPitch = (turning ? -pointerY * 0.26 : 0) + (Math.sin(t * 0.72) * 0.022) * breathing * idleWeight
        const targetRoll = (turning ? pointerX * 0.07 : 0) + (Math.sin(t * 0.43) * 0.015) * breathing * idleWeight
        yaw = snap ? targetYaw : ease(yaw, targetYaw, 5.2, dt)
        pitch = snap ? targetPitch : ease(pitch, targetPitch, 5.0, dt)
        roll = snap ? targetRoll : ease(roll, targetRoll, 5.5, dt)
        hax.rotation.y = yaw + boop * 0.045
        hax.rotation.x = pitch
        hax.rotation.z = roll + (reduced ? 0 : boop * Math.sin(pressP * Math.PI * 3) * 0.055)

        const wantedScale = (hovered ? 1.035 : 1) * (1 + boop * 0.065)
        scale = snap ? wantedScale : ease(scale, wantedScale, 9, dt)
        hax.scale.setScalar(scale)
        hax.position.y = rootY + (reduced ? 0 : (Math.sin(t * 1.25) * 0.036 + Math.sin(t * 0.64 + 1.2) * 0.022)) + boop * 0.075

        // Three status orbs below the visor: quiet in idle, a quick chase while Hax is working, a ripple on boop.
        const dotSpeed = busyNow ? 4.6 : 1.5
        dots.forEach((dot, i) => {
          const wave = Math.pow(Math.max(0, Math.sin(t * dotSpeed - i * 0.95)), 5)
          const level = (busyNow ? 0.32 : 0.08) + wave * (busyNow ? 1.85 : 0.72) + boop * 0.9 + (hovered ? 0.1 : 0)
          if (dotMaterials[i]) dotMaterials[i].emissiveIntensity = level
          dot.scale.setScalar(1 + wave * (busyNow ? 0.12 : 0.045) + boop * 0.06)
        })
        if (visorMaterial) visorMaterial.emissiveIntensity = 0.95 + (reduced ? 0 : Math.sin(t * 1.15) * 0.08) + boop * 0.4
        if (eyeMaterial) eyeMaterial.emissiveIntensity = 1.5 + boop * 0.35
        visorSpill.intensity = 2.4 + (reduced ? 0 : Math.sin(t * 1.15 + 0.3) * 0.2) + boop * 1.2

        halo.material.opacity = 0.36 + (reduced ? 0 : Math.sin(t * 0.9) * 0.04) + boop * 0.2 + (hovered ? 0.07 : 0)
        bloom.material.opacity = 0.28 + (reduced ? 0 : Math.sin(t * 1.15 + 0.4) * 0.025) + boop * 0.28 + (hovered ? 0.04 : 0)
        halo.scale.setScalar(4.5 + boop * 0.3 + (hovered ? 0.1 : 0))

        renderer.render(scene, camera)
      }

      const tick = (now) => {
        raf = 0
        if (disposed || reduced || !onScreen) return
        if (!last) last = now
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
        last = now
        elapsed += dt
        renderPose(dt)
        raf = requestAnimationFrame(tick)
      }
      const play = () => {
        if (disposed || reduced || !onScreen || raf) return
        last = 0
        raf = requestAnimationFrame(tick)
      }
      const stop = () => {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
      }

      const onPointerMove = (event) => {
        if (event.pointerType === 'touch') return
        const rect = canvas.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        // A cursor at the edge of the page should move the body as far as a cursor beside the radar. The reach
        // scales with the window, capped so it stays calm on very wide screens.
        const reach = Math.max(260, Math.min(window.innerWidth * 0.38, 520))
        pointerX = clamp((event.clientX - cx) / reach, -1, 1)
        pointerY = clamp((cy - event.clientY) / reach, -1, 1)
        pointerActive = true
      }
      const onPointerGone = () => { pointerActive = false }
      const onEnter = () => { hovered = true }
      const onLeave = () => { hovered = false }
      const onReduceChange = () => {
        reduced = Boolean(reduceQuery?.matches)
        if (reduced) { stop(); renderPose(0, true) } else play()
      }
      const onVisibility = () => {
        if (document.hidden) stop()
        else play()
      }
      const onLost = (event) => {
        event.preventDefault()
        stop()
        if (!disposed) setFailed(true)
      }
      boopRef.current = () => {
        if (reduced) return
        pressAt = elapsed
        blinkStart = elapsed + 0.04
        if (!raf) { elapsed += 0.016; renderPose(0.016) }
      }

      canvas.addEventListener('pointerenter', onEnter)
      canvas.addEventListener('pointerleave', onLeave)
      canvas.addEventListener('webglcontextlost', onLost)
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('blur', onPointerGone)
      document.documentElement?.addEventListener('pointerleave', onPointerGone)
      document.addEventListener('visibilitychange', onVisibility)
      reduceQuery?.addEventListener?.('change', onReduceChange)

      let resizeObserver
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(canvas)
      } else {
        window.addEventListener('resize', resize)
      }
      let intersectionObserver
      if (typeof IntersectionObserver === 'function') {
        intersectionObserver = new IntersectionObserver((entries) => {
          onScreen = entries.some((entry) => entry.isIntersecting)
          if (onScreen) play()
          else stop()
        }, { threshold: 0.01 })
        intersectionObserver.observe(canvas)
      }

      resize()
      play()

      cleanup = () => {
        stop()
        boopRef.current = null
        resizeObserver?.disconnect()
        intersectionObserver?.disconnect()
        if (!resizeObserver) window.removeEventListener('resize', resize)
        canvas.removeEventListener('pointerenter', onEnter)
        canvas.removeEventListener('pointerleave', onLeave)
        canvas.removeEventListener('webglcontextlost', onLost)
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('blur', onPointerGone)
        document.documentElement?.removeEventListener('pointerleave', onPointerGone)
        document.removeEventListener('visibilitychange', onVisibility)
        reduceQuery?.removeEventListener?.('change', onReduceChange)
        hax.traverse((node) => {
          if (node.isMesh) {
            node.geometry?.dispose()
            const mats = Array.isArray(node.material) ? node.material : [node.material]
            for (const material of mats) material?.dispose()
          }
        })
        haloTexture.dispose()
        bloomTexture.dispose()
        halo.material.dispose()
        bloom.material.dispose()
        renderer.dispose()
      }
    }

    mount().catch((error) => {
      console.warn('haxjobs: the 3D mascot could not start', error)
      if (!disposed) setFailed(true)
    })
    return () => { disposed = true; cleanup() }
  }, [])

  return (
    <>
      <style>{CSS_HAX3D}</style>
      <button type="button" className={`hax3d${failed ? ' is-fallback' : ''}`} aria-label={label}
        title={onOpen ? 'Open the conversation with Hax' : 'Say hello to Hax'} onClick={() => { boopRef.current?.(); onOpen?.() }}>
        <canvas ref={canvasRef} className="hax3d-canvas" aria-hidden="true" />
        {failed ? <span className="hax3d-fallback" aria-hidden="true"><Mark size={56} /></span> : null}
      </button>
    </>
  )
}

export default HaxMascot3D
