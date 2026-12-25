export type FieldSize = 'md' | 'sm'

const BASE = 'w-full rounded-control border bg-white px-2.5 text-label placeholder:text-placeholder transition-[border-color,box-shadow] focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/25 disabled:bg-fill disabled:text-label-2'

/** Classes of every text box: one height per size, the same border, focus ring, disabled and invalid states. */
export function fieldClass({ size = 'md', invalid = false, extra = '' }: { size?: FieldSize; invalid?: boolean; extra?: string } = {}): string {
  const sizing = size === 'md' ? 'field-md min-h-9 text-sm' : 'min-h-7 text-[13px]'
  return `${BASE} ${sizing} ${invalid ? 'border-danger' : 'border-separator'} ${extra}`.trim()
}
