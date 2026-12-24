import type { ColumnDef } from '../../threedm/template'
import type { Member } from '../../threedm/types'

/** Display text of a stored value: '' when empty; Sim/Não; DD/MM/YYYY; a member's name. */
export function formatValue(col: ColumnDef, value: unknown, members: Member[] = []): string {
  if (value === undefined || value === null || value === '') return ''
  if (col.type === 'bool') return value === true ? 'Sim' : 'Não'
  if (col.type === 'date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('/')
  if (col.type === 'person') {
    const m = members.find((x) => x.email === value)
    return m?.displayName ?? String(value)
  }
  return String(value)
}

/** Chips from a free-text list: split on ; , or new line. */
export function splitTags(value: unknown): string[] {
  return String(value ?? '').split(/[;,\n]/).map((s) => s.trim()).filter(Boolean)
}
