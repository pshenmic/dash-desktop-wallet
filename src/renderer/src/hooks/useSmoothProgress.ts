import { useEffect, useRef, useState } from 'react'
import { WARMUP_SMOOTH_TAU_MS } from '@renderer/constants/warmup'

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function useSmoothProgress(target: number): number {
  const clampedTarget = clampUnit(target)
  const [value, setValue] = useState(clampedTarget)
  const currentRef = useRef(clampedTarget)

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = clampedTarget
      setValue(clampedTarget)
      return
    }

    if (Math.abs(clampedTarget - currentRef.current) < 0.001) {
      currentRef.current = clampedTarget
      setValue(clampedTarget)
      return
    }

    let rafId = 0
    let lastTime = performance.now()

    const step = (now: number): void => {
      const dt = Math.min(100, Math.max(0, now - lastTime))
      lastTime = now

      const alpha = 1 - Math.exp(-dt / WARMUP_SMOOTH_TAU_MS)
      const next = currentRef.current + (clampedTarget - currentRef.current) * alpha

      if (Math.abs(clampedTarget - next) < 0.001) {
        currentRef.current = clampedTarget
        setValue(clampedTarget)
        return
      }

      currentRef.current = next
      setValue(next)
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [clampedTarget])

  return value
}
