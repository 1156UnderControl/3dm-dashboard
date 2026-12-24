export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'plain'
export type ButtonSize = 'md' | 'sm' | 'icon'

const BASE = 'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'

/** Hit areas: md 36px, sm and icon 28px (the minimum comfortable pointer target). */
const SIZE: Record<ButtonSize, string> = {
  md: 'min-h-9 px-3 text-sm',
  sm: 'min-h-7 px-2 text-xs',
  icon: 'h-7 w-7 text-base',
}

/** One primary action per view; secondary for the rest; destructive only for removing things. */
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 disabled:hover:bg-blue-600',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:hover:bg-white',
  destructive: 'text-red-700 hover:bg-red-50 disabled:hover:bg-transparent',
  plain: 'text-slate-700 hover:bg-slate-100 disabled:hover:bg-transparent',
}

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra = ''): string {
  return `${BASE} ${SIZE[size]} ${VARIANT[variant]} ${extra}`.trim()
}
