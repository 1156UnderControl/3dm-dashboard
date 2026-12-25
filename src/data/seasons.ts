import { doc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { BURNING_QUESTIONS, STEPS } from '../threedm/template'
import { createItems } from './items'
import { DEFAULT_ATTRIBUTES } from '../threedm/rubric'
import { seasonDoc, seasonsCol, stepDoc } from './paths'

export async function createSeason(db: Firestore, by: string, name: string, year: number): Promise<string> {
  const ref = doc(seasonsCol(db))
  // Season doc first: the step rules check season status with get() on pre-request state,
  // so seeding steps in the same batch would be denied.
  await writeBatch(db).set(ref, { id: ref.id, name, year, status: 'active', createdAt: Date.now() }).commit()
  const batch = writeBatch(db)
  for (const s of STEPS) batch.set(stepDoc(db, ref.id, s.id), { stepId: s.id, status: 'nao_iniciado', conclusion: '' })
  await batch.commit()
  // The template's burning questions (1.2) and the default attributes with their weights (4.2).
  await createItems(db, ref.id, by, [
    ...BURNING_QUESTIONS.map((pergunta) => ({ stepId: '1.2', kind: 'question', data: { pergunta, resposta: '', citacao: '' } })),
    ...DEFAULT_ATTRIBUTES.map(([atributo, peso]) => ({ stepId: '4.2', kind: 'attribute', data: { atributo, peso } })),
  ])
  return ref.id
}

export const archiveSeason = (db: Firestore, sid: string) => updateDoc(seasonDoc(db, sid), { status: 'archived' })
export const reopenSeason = (db: Firestore, sid: string) => updateDoc(seasonDoc(db, sid), { status: 'active' })
