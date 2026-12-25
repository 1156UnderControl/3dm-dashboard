import type { ButtonHTMLAttributes } from 'react'
import Button from './Button'
import type { ButtonSize } from './buttonClass'

/**
 * "Adicionar <label>": lowercases the first letter of a Portuguese label, keeps acronyms (CAD) and
 * English game terms written in title case (Ranking Point).
 */
export function addLabel(label: string): string {
  const titleCaseWord = label.split(/\s+/).slice(1).some((w) => /^[A-Z][a-z]/.test(w))
  const name = titleCaseWord || /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1)
  return `Adicionar ${name}`
}

/** The add action of a list: a tinted button with a plus, so it reads as a button and not a label. */
export default function AddButton({ label, size = 'sm', ...rest }:
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { label: string; size?: ButtonSize }) {
  return (
    <Button variant="tinted" size={size} {...rest}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M8 3v10M3 8h10" />
      </svg>
      {addLabel(label)}
    </Button>
  )
}
