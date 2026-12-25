import { useState } from 'react'
import { z } from 'zod'
import { useCurrentMember } from '../../auth/context'
import { clearKey, getKey, keyHint, resolveKey, setKey, setTeamKey, useTeamKeys, type ProviderId } from '../../ai/keys'
import { AiError, aiErrorMessage, aiErrorText, getProviderWithKey } from '../../ai/provider'
import { DEFAULT_MODELS, MODEL_OPTIONS, setAppConfig, useAppConfig } from '../../data/config'
import { db } from '../../firebase'
import Button from '../common/Button'
import { SelectField } from '../common/fields'
import { fieldClass } from '../common/fieldClass'

const PROVIDER_LABEL: Record<ProviderId, string> = { anthropic: 'Anthropic', openai: 'OpenAI' }
const OTHER = '__other__'
const pingSchema = z.object({ ok: z.boolean() })

async function ping(provider: ProviderId, model: string, key: string | null): Promise<string> {
  if (!key) return aiErrorMessage('no-key')
  try {
    await getProviderWithKey({ aiProvider: provider, model }, key).generate({
      system: 'Responda com ok=true.',
      content: [{ type: 'text', text: 'ping' }],
      schema: pingSchema, schemaName: 'ping', maxTokens: 1024,
    })
    return 'Chave funcionando.'
  } catch (e) {
    // invalid-output (e.g. reasoning model ran out of tokens) means the key itself was accepted.
    if (e instanceof AiError && (e.code === 'invalid-output' || e.code === 'truncated')) return 'Chave funcionando.'
    return e instanceof AiError ? aiErrorText(e) : aiErrorMessage('network')
  }
}

export default function AiSettings() {
  const { user, member } = useCurrentMember()
  const isAdmin = member?.role === 'admin'
  const config = useAppConfig()
  const team = useTeamKeys()
  const [, bump] = useState(0)
  const [draft, setDraft] = useState('')
  const [teamDraft, setTeamDraft] = useState('')
  const [model, setModel] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [teamMsg, setTeamMsg] = useState('')
  const [testing, setTesting] = useState<'personal' | 'team' | null>(null)
  const p = config.aiProvider
  const options = MODEL_OPTIONS[p]
  // Show the free-text field when "Outro…" was picked or the saved model isn't in the list.
  const custom = model !== null || !options.some((o) => o.id === config.model)
  const personal = getKey(p)
  const active = resolveKey(p, team)
  const by = user?.email ?? ''

  const savePersonal = () => { if (draft.trim()) { setKey(p, draft.trim()); setDraft(''); setMsg(''); bump((n) => n + 1) } }
  const removePersonal = () => { clearKey(p); setMsg(''); bump((n) => n + 1) }
  const changeConfig = (aiProvider: ProviderId, m: string) => setAppConfig(db, { aiProvider, model: m })
  const test = async (which: 'personal' | 'team', key: string | null, show: (m: string) => void) => {
    setTesting(which); show('')
    try { show(await ping(p, config.model, key)) } finally { setTesting(null) }
  }

  return (
    <div className="max-w-xl space-y-8">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">IA</h2>
        <p className="text-sm text-slate-700">Provedor: {PROVIDER_LABEL[p]} · Modelo: <span className="font-mono">{config.model}</span></p>
        {isAdmin && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">Provedor
              <SelectField size="md" className="ml-2" value={p}
                onChange={(e) => { const np = e.target.value as ProviderId; setModel(null); void changeConfig(np, DEFAULT_MODELS[np]) }}>
                <option value="anthropic">Anthropic</option><option value="openai">OpenAI</option>
              </SelectField>
            </label>
            <label className="text-sm">Modelo
              <SelectField size="md" className="ml-2" value={custom ? OTHER : config.model}
                onChange={(e) => {
                  if (e.target.value === OTHER) { setModel(config.model); return }
                  setModel(null); void changeConfig(p, e.target.value)
                }}>
                {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                <option value={OTHER}>Outro…</option>
              </SelectField>
            </label>
            {custom && (
              <label className="text-sm">ID do modelo
                <input className={fieldClass({ size: 'md', extra: 'ml-2 font-mono' })} value={model ?? config.model} onChange={(e) => setModel(e.target.value)}
                  onBlur={() => { if (model?.trim() && model.trim() !== config.model) void changeConfig(p, model.trim()) }} />
              </label>
            )}
          </div>
        )}
        <p className="text-sm font-medium" data-testid="active-key">
          {active ? `Usando: chave ${active.source === 'pessoal' ? 'pessoal' : 'da equipe'}` : aiErrorMessage('no-key')}
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Chave pessoal ({PROVIDER_LABEL[p]})</h3>
        <p className="text-sm text-slate-600">A chave fica salva só neste navegador. Use uma chave com limite de gasto baixo.</p>
        {personal && <p className="font-mono text-sm" data-testid="personal-hint">{keyHint(personal)}</p>}
        <div className="flex gap-2">
          <input type="password" autoComplete="off" aria-label="Chave pessoal" className={fieldClass({ size: 'md', extra: 'flex-1' })}
            value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={personal ? 'Substituir chave' : 'Colar chave'} />
          <Button variant="primary" disabled={!draft.trim()} onClick={savePersonal}>Salvar</Button>
        </div>
        <div className="flex gap-2">
          <Button busy={testing === 'personal'} disabled={!active}
            onClick={() => void test('personal', personal ?? team[p] ?? null, setMsg)}>Testar chave</Button>
          <Button variant="destructive" disabled={!personal} onClick={removePersonal}>Remover chave</Button>
        </div>
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </section>

      {isAdmin && (
        <section className="space-y-2">
          <h3 className="font-semibold">Chave da equipe ({PROVIDER_LABEL[p]})</h3>
          <p className="text-sm text-slate-600">Todos os membros da 1156 poderão usar a IA com esta chave. Use uma chave com limite de gasto e troque se alguém sair da equipe.</p>
          {team[p] && <p className="font-mono text-sm" data-testid="team-hint">{keyHint(team[p]!)}</p>}
          <div className="flex gap-2">
            <input type="password" autoComplete="off" aria-label="Chave da equipe" className={fieldClass({ size: 'md', extra: 'flex-1' })}
              value={teamDraft} onChange={(e) => setTeamDraft(e.target.value)} placeholder={team[p] ? 'Substituir chave da equipe' : 'Colar chave da equipe'} />
            <Button variant="primary" disabled={!teamDraft.trim()}
              onClick={async () => { if (teamDraft.trim()) { await setTeamKey(db, by, p, teamDraft.trim()); setTeamDraft(''); setTeamMsg('Chave da equipe salva.') } }}>Salvar chave da equipe</Button>
          </div>
          <div className="flex gap-2">
            <Button busy={testing === 'team'} disabled={!team[p]}
              onClick={() => void test('team', team[p] ?? null, setTeamMsg)}>Testar chave da equipe</Button>
            <Button variant="destructive" disabled={!team[p]}
              onClick={async () => {
                if (!window.confirm('Remover a chave da equipe? Os membros sem chave pessoal ficam sem IA.')) return
                await setTeamKey(db, by, p, null); setTeamMsg('')
              }}>Remover chave da equipe</Button>
          </div>
          {teamMsg && <p role="status" className="text-sm">{teamMsg}</p>}
        </section>
      )}
    </div>
  )
}
