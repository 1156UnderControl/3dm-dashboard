import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Button from './Button'
import { ProgressBar, SkeletonList } from './Loading'

describe('ProgressBar', () => {
  it('determinate: exposes the percentage', () => {
    render(<ProgressBar label="Lendo o manual" value={3} max={12} />)
    const bar = screen.getByRole('progressbar', { name: 'Lendo o manual' })
    expect(bar).toHaveAttribute('aria-valuenow', '25')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
  })
  it('indeterminate: no value', () => {
    render(<ProgressBar label="Salvando" />)
    expect(screen.getByRole('progressbar', { name: 'Salvando' })).not.toHaveAttribute('aria-valuenow')
  })
})

describe('SkeletonList', () => {
  it('is announced as loading and hides the placeholder shapes', () => {
    const { container } = render(<SkeletonList rows={3} />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})

describe('Button', () => {
  it('busy: disabled, aria-busy, keeps its label', () => {
    render(<Button busy>Perguntar</Button>)
    const b = screen.getByRole('button', { name: 'Perguntar' })
    expect(b).toBeDisabled()
    expect(b).toHaveAttribute('aria-busy', 'true')
  })
})
