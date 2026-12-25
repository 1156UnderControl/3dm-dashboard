import { useState } from 'react'
import type { PresenceMap } from '../../data/presence'
import type { ItemKindDef } from '../../threedm/template'
import type { Item, Member } from '../../threedm/types'
import AiBadge from './AiBadge'
import { FieldEditor } from './FieldEditor'
import Button from '../common/Button'
import { fieldClass } from '../common/fieldClass'

export interface RowActions {
  onSave: (item: Item, patch: Record<string, unknown>) => void
  onFocusField: (field: string) => void
  onBlurField: () => void
  onAccept: (item: Item) => void
  onReject: (item: Item, reason?: string) => void
  onDelete: (item: Item) => void
  onHistory?: (item: Item) => void
}

export default function ItemRow({ item, kindDef, members, disabled, presence, selfUid, actions }: {
  item: Item; kindDef: ItemKindDef; members: Member[]; disabled: boolean
  presence: PresenceMap; selfUid?: string; actions: RowActions
}) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const isAi = item.origin !== 'human'
  const pending = item.origin === 'ai' && item.state === 'active'
  const rejected = item.state === 'rejected'

  return (
    <tr data-testid="item-row" data-item={item.id} className={rejected ? 'bg-slate-50 opacity-60' : ''}>
      <td className="whitespace-nowrap px-2 py-1 align-top">
        {isAi && <AiBadge citation={item.citation} />}
        {rejected && <span className="ml-1 text-xs text-slate-500">rejeitado</span>}
      </td>
      {kindDef.columns.map((col) => {
        const field = `${item.id}.${col.key}`
        const editor = Object.entries(presence).find(([uid, p]) => uid !== selfUid && p.field === field)?.[1]
        return (
          <td key={col.key} className="px-2 py-1 align-top">
            <FieldEditor item={item} col={col} members={members} disabled={disabled || rejected} size="sm"
              onSave={(patch) => actions.onSave(item, patch)} onFocus={() => actions.onFocusField(field)} onBlur={actions.onBlurField} />
            {editor && <div className="text-xs text-amber-700">{editor.name} está editando</div>}
          </td>
        )
      })}
      <td className="whitespace-nowrap px-2 py-1 align-top">
        {!disabled && pending && !rejecting && (
          <span className="flex gap-1">
            <Button size="icon" variant="plain" aria-label="Aceitar" title="Aceitar" className="text-green-700 hover:bg-green-50" onClick={() => actions.onAccept(item)}>✓</Button>
            <Button size="icon" variant="destructive" aria-label="Rejeitar" title="Rejeitar" onClick={() => setRejecting(true)}>✗</Button>
            <Button size="icon" variant="plain" aria-label="Editar" title="Editar (edite qualquer célula)"
              onClick={(e) => e.currentTarget.closest('tr')?.querySelector<HTMLElement>('input,textarea,select')?.focus()}>✎</Button>
          </span>
        )}
        {!disabled && rejecting && (
          <span className="flex items-center gap-1">
            <input aria-label="Motivo (opcional)" placeholder="Motivo (opcional)" value={reason}
              onChange={(e) => setReason(e.target.value)} className={fieldClass({ size: 'sm', extra: 'w-32' })} />
            <Button size="sm" variant="destructive" onClick={() => { actions.onReject(item, reason.trim() || undefined); setRejecting(false); setReason('') }}>Rejeitar</Button>
            <Button size="sm" variant="plain" onClick={() => setRejecting(false)}>Cancelar</Button>
          </span>
        )}
        {!disabled && !isAi && (
          <Button size="sm" variant="destructive" onClick={() => actions.onDelete(item)}>Excluir</Button>
        )}
        {actions.onHistory && (
          <Button size="sm" variant="plain" className="ml-1" onClick={() => actions.onHistory?.(item)}>Histórico</Button>
        )}
      </td>
    </tr>
  )
}
