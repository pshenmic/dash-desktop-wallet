export const TOOLBAR_CONTROL_CLASS = 'h-8 rounded-xl dash-block px-3'
export const TOOLBAR_DROPDOWN_CLASS = `${TOOLBAR_CONTROL_CLASS} dash-black-border w-[10.5rem]`
export const TOOLBAR_SEARCH_CLASS = 'w-full min-w-0 max-w-[22rem]'
export const SEARCH_CLEAR_LABEL = 'Clear search'

export const LIST_ROW_CLASS = 'rounded-xl bg-dash-primary-dark-blue/4 px-[0.9375rem] py-2.5 transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/6 dark:hover:bg-white/10'

export const LIST_GROUP_LABEL_CLASS = 'block uppercase tracking-[.08em] px-1 pt-2 first:pt-0'

export const NAME_COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export const ROW_OPEN_OVERLAY_CLASS = 'absolute inset-0 rounded-[.875rem] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40'
