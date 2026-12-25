export const TOOLBAR_CONTROL_CLASS = 'h-8 rounded-xl dash-block px-3'
export const TOOLBAR_DROPDOWN_CLASS = `${TOOLBAR_CONTROL_CLASS} dash-black-border w-[10.5rem]`
export const TOOLBAR_SEARCH_CLASS = 'w-full min-w-0 max-w-[22rem]'
export const TOOLBAR_FILTER_SEARCH_CLASS = 'flex-1 min-w-[13rem] max-w-[21.25rem]'
export const FILTER_TRIGGER_BASE_CLASS = 'inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-dash-brand dark:focus-visible:outline-dash-mint'
export const FILTER_TRIGGER_ACTIVE_CLASS = 'bg-dash-brand/12 text-dash-brand hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'
export const FILTER_TRIGGER_IDLE_CLASS = 'bg-dash-primary-dark-blue/4 dash-text-default hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'
export const FILTER_POPOVER_OPTION_ACTIVE_CLASS = 'bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
export const SEARCH_CLEAR_LABEL = 'Clear search'

export const LIST_ROW_CLASS = 'rounded-xl bg-dash-primary-dark-blue/4 px-[0.9375rem] py-2.5 transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'

export const LIST_GROUP_LABEL_CLASS = 'block uppercase tracking-[.08em] px-1 pt-2 first:pt-0'

export const NAME_COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export const ROW_OPEN_OVERLAY_CLASS = 'absolute inset-0 rounded-[.875rem] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40'
