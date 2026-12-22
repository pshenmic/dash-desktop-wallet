export const TRANSFER_WIZARD_LABELS = {
  back: 'Back',
  continue: 'Continue',
  submit: 'Send',
}

export const TRANSFER_WIZARD_CTA_CLASS = 'flex-1 h-[3.625rem] rounded-[.9375rem] text-base'

export const TRANSFER_WIZARD_PANEL_CLASSES = {
  shell: 'flex flex-col justify-between gap-6 rounded-3xl dash-card-base p-4 sm:p-5! min-h-[30.6875rem] shadow-[0_0_32px_0_rgba(12,28,51,0.08)]',
  stepper: 'flex items-center gap-3 w-full',
  stepCircleActive: 'size-6 shrink-0 rounded-full flex items-center justify-center bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue text-xs font-bold leading-none',
  stepCircleUpcoming: 'size-6 shrink-0 rounded-full flex items-center justify-center border border-dash-primary-dark-blue/12 dark:border-white/15 text-dash-primary-dark-blue/64 dark:text-white/60 text-xs font-semibold leading-none',
  stepLabelActive: 'text-xs font-extrabold leading-none text-dash-brand dark:text-dash-mint whitespace-nowrap',
  stepLabelUpcoming: 'text-xs font-medium leading-none text-dash-primary-dark-blue/64 dark:text-white/60 whitespace-nowrap',
  stepLine: 'flex-1 h-px min-w-2 rounded-xl bg-dash-primary-dark-blue/12 dark:bg-white/12',
  ctaSoft: 'h-12 w-full rounded-2xl bg-dash-brand/12 hover:bg-dash-brand/18 text-dash-brand dark:bg-dash-mint/15 dark:hover:bg-dash-mint/22 dark:text-dash-mint text-base font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
  ctaBack: 'h-12 px-14 rounded-2xl bg-dash-brand/12 hover:bg-dash-brand/18 text-dash-brand dark:bg-dash-mint/12 dark:hover:bg-dash-mint/18 dark:text-dash-mint text-base font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0',
  ctaPrimary: 'h-12 flex-1 rounded-2xl bg-dash-brand hover:bg-dash-brand/90 text-white dark:bg-dash-mint dark:hover:bg-dash-mint-hover dark:text-dash-primary-dark-blue text-base font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed',
  progressTrack: 'flex h-[5px] w-full gap-2',
  progressActive: 'flex-1 rounded-[15px] bg-dash-brand dark:bg-dash-mint transition-colors',
  progressInactive: 'flex-1 rounded-[15px] bg-dash-brand/12 dark:bg-dash-mint/12 transition-colors',
} as const
