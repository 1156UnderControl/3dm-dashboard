import { useId, useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { fieldClass, type FieldSize } from './fieldClass'

interface Extra { label?: string; hint?: string; error?: string; size?: FieldSize }

/** Label above, the control, then the hint or the error (linked with aria-describedby). */
function Frame({ id, label, hint, error, children }: { id: string; label?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      {label && <label htmlFor={id} className="block text-[13px] font-semibold text-label-2">{label}</label>}
      {children}
      {error ? <p id={`${id}-msg`} role="alert" className="text-xs text-danger">{error}</p>
        : hint ? <p id={`${id}-msg`} className="text-xs text-label-2">{hint}</p> : null}
    </div>
  )
}

function useField(props: { id?: string; label?: string; hint?: string; error?: string }) {
  const auto = useId()
  const id = props.id ?? auto
  const described = props.error || props.hint ? `${id}-msg` : undefined
  return { id, aria: { 'aria-invalid': props.error ? true : undefined, 'aria-describedby': described } }
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & Extra

function Input({ label, hint, error, size, className = '', type, ...rest }: InputProps) {
  const { id, aria } = useField({ id: rest.id, label, hint, error })
  const input = <input {...rest} id={id} type={type} {...aria} className={fieldClass({ size, invalid: !!error, extra: className })} />
  return label || hint || error ? <Frame id={id} label={label} hint={hint} error={error}>{input}</Frame> : input
}

export const TextField = (p: InputProps) => <Input type="text" {...p} />
export const DateField = (p: InputProps) => <Input type="date" {...p} />
export const NumberField = ({ className = '', ...p }: InputProps) => <Input type="number" inputMode="decimal" className={`tabular-nums ${className}`} {...p} />

/** Long text that grows with its content (CSS field-sizing where supported, scrollHeight otherwise). */
export function TextArea({ label, hint, error, size, className = '', rows = 3, onInput, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'size'> & Extra) {
  const { id, aria } = useField({ id: rest.id, label, hint, error })
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = () => {
    const el = ref.current
    if (!el || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }
  useLayoutEffect(fit, [rest.value])
  // Without field-sizing (Safari, Firefox), a narrower box wraps into more lines: refit when the width changes.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const ta = (
    <textarea {...rest} ref={ref} id={id} rows={rows} {...aria}
      // field-sizing: content ignores rows, so keep the minimum height of `rows` lines (+ vertical padding).
      style={{ minHeight: `calc(${rows} * 1.375em + 0.75rem)`, ...rest.style }}
      onInput={(e) => { fit(); onInput?.(e) }}
      className={fieldClass({ size, invalid: !!error, extra: `field-grow resize-none py-1.5 leading-snug ${className}` })} />
  )
  return label || hint || error ? <Frame id={id} label={label} hint={hint} error={error}>{ta}</Frame> : ta
}

const CHEVRON = "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%236e6e73' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 4.5 6 7.5 9 4.5'/%3E%3C/svg%3E\")] bg-[length:12px] bg-[right_10px_center] bg-no-repeat"

export function SelectField({ label, hint, error, size, className = '', children, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & Extra) {
  const { id, aria } = useField({ id: rest.id, label, hint, error })
  const select = (
    <select {...rest} id={id} {...aria} className={fieldClass({ size, invalid: !!error, extra: `appearance-none pr-8 ${CHEVRON} ${className}` })}>
      {children}
    </select>
  )
  return label || hint || error ? <Frame id={id} label={label} hint={hint} error={error}>{select}</Frame> : select
}
