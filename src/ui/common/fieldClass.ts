export type FieldSize = 'md' | 'sm'

const BASE = 'rounded-control border bg-white px-2.5 text-label placeholder:text-placeholder transition-[border-color,box-shadow] focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/25 disabled:bg-fill disabled:text-label-2'

/** Classes of every text box: one height per size, the same border, focus ring, disabled and invalid states. */
export function fieldClass({ size = 'md', invalid = false, extra = '' }: { size?: FieldSize; invalid?: boolean; extra?: string } = {}): string {
  const sizing = size === 'md' ? 'field-md min-h-9 text-sm' : 'min-h-7 text-[13px]'
  // Full width unless the caller sets a width (w-16, w-auto, w-40…); min-w-* doesn't count as a width.
  const width = /(^|\s)w-/.test(extra) ? '' : 'w-full'
  return `${BASE} ${width} ${sizing} ${invalid ? 'border-danger' : 'border-separator'} ${extra}`.trim()
}

/** Every checkbox: 16px, brand color, never shrinking, so it lines up the same way everywhere. */
export const checkboxClass = 'h-4 w-4 shrink-0 cursor-pointer rounded accent-brand disabled:cursor-not-allowed'
