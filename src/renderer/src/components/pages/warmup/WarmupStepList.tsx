import { CheckmarkIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Spinner from '@renderer/components/ui/Spinner'
import { WARMUP_CLASSES } from '@renderer/constants/warmup'
import type { WarmupStepItem, WarmupStepListProps } from '@renderer/types/warmup'

function renderStepIndicator(state: WarmupStepItem['state']): React.JSX.Element {
  switch (state) {
    case 'done':
      return (
        <span className={WARMUP_CLASSES.stepCircleDone} aria-hidden="true">
          <CheckmarkIcon size={10} color="currentColor" />
        </span>
      )
    case 'active':
      return (
        <span className={WARMUP_CLASSES.stepCircleActive} aria-hidden="true">
          <Spinner size={12} />
        </span>
      )
    case 'paused':
      return (
        <span className={WARMUP_CLASSES.stepCirclePaused} aria-hidden="true">
          <span className="size-1.5 rounded-full bg-dash-orange" />
        </span>
      )
    case 'pending':
      return (
        <span className={WARMUP_CLASSES.stepCirclePending} aria-hidden="true">
          <span className="size-1.5 rounded-full bg-dash-primary-dark-blue/20 dark:bg-white/25" />
        </span>
      )
  }
}

export default function WarmupStepList({ steps }: WarmupStepListProps): React.JSX.Element {
  return (
    <div className={WARMUP_CLASSES.stepsContainer} role="list">
      {steps.map((step) => {
        const isActive = step.state === 'active'
        const isPending = step.state === 'pending'

        return (
          <div key={step.id} className={WARMUP_CLASSES.stepRow} role="listitem">
            <div className="flex min-w-0 items-center gap-2.5">
              {renderStepIndicator(step.state)}
              <Text
                size={14}
                weight={isActive ? 'extrabold' : 'medium'}
                color="brand"
                opacity={isPending ? 50 : 100}
                className="leading-snug"
              >
                {step.label}
              </Text>
            </div>
            {step.detail !== null && (
              <Text
                size={12}
                weight="medium"
                color="brand"
                opacity={50}
                className="shrink-0 tabular-nums"
              >
                {step.detail}
              </Text>
            )}
          </div>
        )
      })}
    </div>
  )
}
