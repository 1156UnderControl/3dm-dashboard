import { doc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { BURNING_QUESTIONS, STEPS } from '../threedm/template'
import { createItems } from './items'
import { seasonDoc, seasonsCol, stepDoc } from './paths'

export async function createSeason(db: Firestore, by: string, name: string, year: number): Promise<string> {
  const ref = doc(seasonsCol(db))
  // Season doc first: the step rules check season status with get() on pre-request state,
  // so seeding steps in the same batch would be denied.
  await writeBatch(db).set(ref, { id: ref.id, name, year, status: 'active', createdAt: Date.now() }).commit()
  const batch = writeBatch(db)
  for (const s of STEPS) batch.set(stepDoc(db, ref.id, s.id), { stepId: s.id, status: 'nao_iniciado', conclusion: '' })
  await batch.commit()
  await createItems(db, ref.id, by, BURNING_QUESTIONS.map((pergunta) => ({
    stepId: '1.2', kind: 'question', data: { pergunta, resposta: '', citacao: '' },
  })))
  return ref.id
}

export const archiveSeason = (db: Firestore, sid: string) => updateDoc(seasonDoc(db, sid), { status: 'archived' })
export const reopenSeason = (db: Firestore, sid: string) => updateDoc(seasonDoc(db, sid), { status: 'active' })
