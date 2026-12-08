import type { WarmupAuroraBackgroundProps } from '@renderer/types/warmup'

export default function WarmupAuroraBackground({
  isComplete,
}: WarmupAuroraBackgroundProps): React.JSX.Element {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-white via-dash-blue-50 to-[#e3ecff] dark:from-[#0C1C33] dark:via-[#13172A] dark:to-[#1b4888]" />

      <div
        className="warmup-aurora-drift-a absolute -top-[22%] -left-[12%] h-[42rem] w-[42rem] rounded-full opacity-55 dark:opacity-45"
        style={{
          background:
            'radial-gradient(circle, rgba(76, 126, 255, 0.34) 0%, rgba(150, 167, 255, 0.16) 45%, transparent 72%)',
        }}
      />

      <div
        className={`warmup-aurora-drift-b absolute -right-[12%] -bottom-[22%] h-[44rem] w-[44rem] rounded-full transition-opacity duration-700 ${
          isComplete ? 'opacity-85 dark:opacity-70' : 'opacity-50 dark:opacity-40'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(96, 246, 210, 0.32) 0%, rgba(76, 126, 255, 0.14) 48%, transparent 74%)',
        }}
      />

      <div
        className={`warmup-aurora-pulse absolute top-1/2 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500 ${
          isComplete ? 'opacity-100' : 'opacity-65'
        }`}
        style={{
          background: isComplete
            ? 'radial-gradient(circle, rgba(96, 246, 210, 0.36) 0%, rgba(76, 126, 255, 0.12) 45%, transparent 70%)'
            : 'radial-gradient(circle, rgba(76, 126, 255, 0.20) 0%, rgba(150, 167, 255, 0.10) 48%, transparent 72%)',
        }}
      />
    </div>
  )
}
