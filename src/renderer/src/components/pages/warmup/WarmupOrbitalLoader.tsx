import { DashLogo } from 'dash-ui-kit/react'
import { CheckIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { WARMUP_RING_GEOMETRY } from '@renderer/constants/warmup'
import { useSmoothProgress } from '@renderer/hooks/useSmoothProgress'
import type { WarmupOrbitalLoaderProps } from '@renderer/types/warmup'

export default function WarmupOrbitalLoader({
  progress,
  indeterminate,
  isComplete,
  isPaused,
  hasError,
}: WarmupOrbitalLoaderProps): React.JSX.Element {
  const visualProgress = useSmoothProgress(isComplete ? 1 : progress)
  const clampedProgress = Math.max(0, Math.min(1, visualProgress))
  const {
    size,
    center,
    strokeWidth,
    radius,
    circumference,
    indeterminateArcRatio,
    orbGlowRadius,
    orbCoreRadius,
  } = WARMUP_RING_GEOMETRY

  const dashOffset = circumference * (1 - clampedProgress)
  const tipAngle = -Math.PI / 2 + clampedProgress * Math.PI * 2
  const orbX = center + radius * Math.cos(tipAngle)
  const orbY = center + radius * Math.sin(tipAngle)
  const percent = Math.round(clampedProgress * 100)

  const strokeUrl = hasError
    ? 'url(#warmup-ring-error)'
    : isComplete
      ? 'url(#warmup-ring-complete)'
      : 'url(#warmup-ring-active)'

  const orbColor = hasError ? '#CD2E00' : '#4C7EFF'
  const showOrb = clampedProgress > 0.005 && !isComplete

  return (
    <div
      className="relative flex size-58 items-center justify-center"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label="P2P synchronization progress"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="size-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="warmup-ring-active" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4C7EFF" />
            <stop offset="100%" stopColor="#759BFF" />
          </linearGradient>
          <linearGradient id="warmup-ring-complete" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4C7EFF" />
            <stop offset="100%" stopColor="#96A7FF" />
          </linearGradient>
          <linearGradient id="warmup-ring-error" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#CD2E00" />
            <stop offset="100%" stopColor="#F98F12" />
          </linearGradient>
          <linearGradient id="warmup-ring-shimmer" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4C7EFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#4C7EFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#4C7EFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-dash-primary-dark-blue/10 dark:stroke-white/10"
        />

        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={strokeUrl}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
          className={isPaused ? 'opacity-50 transition-opacity duration-300' : 'opacity-100'}
        />

        {indeterminate && !isPaused && !isComplete && (
          <g className="warmup-orbit-spin" style={{ transformOrigin: `${center}px ${center}px` }}>
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="url(#warmup-ring-shimmer)"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference * indeterminateArcRatio} ${circumference * (1 - indeterminateArcRatio)}`}
            />
          </g>
        )}

        {showOrb && (
          <g>
            <circle cx={orbX} cy={orbY} r={orbGlowRadius} fill={orbColor} opacity={0.28} />
            <circle cx={orbX} cy={orbY} r={orbCoreRadius} fill={orbColor} />
          </g>
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        {isComplete ? (
          <div className="success-pop flex size-16 items-center justify-center rounded-full bg-dash-brand/15 ring-1 ring-dash-brand/40 text-dash-brand dark:bg-dash-brand/20 dark:ring-dash-brand-dim/45 dark:text-dash-brand-dim">
            <CheckIcon
              size={40}
              color="currentColor"
              className="[&_circle]:hidden"
            />
          </div>
        ) : (
          <>
            <DashLogo containerSize={42} />
            <Text
              size={24}
              weight="bold"
              color="brand"
              className="tabular-nums leading-none tracking-tight"
            >
              {percent}%
            </Text>
          </>
        )}
      </div>
    </div>
  )
}
