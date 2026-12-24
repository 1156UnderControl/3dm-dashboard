import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { getStep, type ColumnDef } from '../../threedm/template'
import type { Item } from '../../threedm/types'
import { FieldEditor } from './FieldEditor'
import { formatValue, splitTags } from './fieldFormat'

const col = (type: ColumnDef['type'], key = 'k'): ColumnDef => ({ key, label: 'K', type })
const item = (data: Record<string, unknown>): Item => ({
  id: 'i1', stepId: '3', kind: 'prototype', data, origin: 'human', state: 'active', order: 1, createdBy: 'a', updatedBy: 'a', updatedAt: 1,
})

describe('formatValue', () => {
  it('formats bool, date, person and empty values', () => {
    expect(formatValue(col('bool'), true)).toBe('Sim')
    expect(formatValue(col('bool'), false)).toBe('Não')
    expect(formatValue(col('date'), '2027-01-10')).toBe('10/01/2027')
    expect(formatValue(col('person'), 'a@x', [{ email: 'a@x', role: 'member', displayName: 'Ana' }])).toBe('Ana')
    expect(formatValue(col('text'), undefined)).toBe('')
    expect(formatValue(col('number'), 17)).toBe('17')
  })
})

describe('splitTags', () => {
  it('splits on ; , and new lines', () => {
    expect(splitTags('Precisão; Tempo de alinhamento\nCOG,')).toEqual(['Precisão', 'Tempo de alinhamento', 'COG'])
    expect(splitTags(undefined)).toEqual([])
  })
})

describe('FieldEditor', () => {
  it('Esc discards the draft', async () => {
    const onSave = vi.fn(); const onDone = vi.fn()
    render(<FieldEditor item={item({ k: 'a' })} col={col('text')} members={[]} disabled={false}
      onSave={onSave} onFocus={() => {}} onBlur={() => {}} onDone={onDone} autoFocus />)
    await userEvent.type(screen.getByRole('textbox'), 'bc{Escape}')
    expect(onSave).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledTimes(1)
  })
  it('shows the column placeholder', () => {
    const pergunta = getStep('3').kinds[0].columns.find((c) => c.key === 'pergunta')!
    render(<FieldEditor item={item({})} col={pergunta} members={[]} disabled={false} onSave={() => {}} onFocus={() => {}} onBlur={() => {}} />)
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toMatch(/^Ex\.:/)
  })
  it('saves the changed value on blur and calls onDone', async () => {
    const onSave = vi.fn(); const onDone = vi.fn()
    render(<FieldEditor item={item({ k: 'a' })} col={col('text')} members={[]} disabled={false}
      onSave={onSave} onFocus={() => {}} onBlur={() => {}} onDone={onDone} autoFocus />)
    await userEvent.type(screen.getByRole('textbox'), 'b')
    await userEvent.tab()
    expect(onSave).toHaveBeenCalledWith({ k: 'ab' })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
