import type { ButtonHTMLAttributes } from 'react'
import { Spinner } from './Loading'
import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonClass'

/**
 * `busy`: the action is running. The button is disabled and shows a spinner next to its label,
 * for actions that finish in a few seconds; longer work also shows a progress bar nearby.
 */
export default function Button({ variant = 'secondary', size = 'md', busy = false, className = '', type = 'button', disabled, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; busy?: boolean }) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy}
      {...(busy ? { 'aria-busy': true } : {})} {...rest}>
      {busy && <Spinner />}
      {children}
    </button>
  )
}
