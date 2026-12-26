import type { StepDef } from '../../threedm/template'

const Mark = ({ good }: { good: boolean }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={`mt-0.5 h-4 w-4 shrink-0 ${good ? 'text-[#248a3d]' : 'text-danger'}`}>
    {good ? <path d="M3 8.5l3 3 7-7" /> : <path d="M4 4l8 8M12 4l-8 8" />}
  </svg>
)

/** "O que deve conter": the step's guidance and, when it has them, bad and good examples side by side. */
export default function Guidance({ step, large = false }: { step: StepDef; large?: boolean }) {
  if (!step.guidance) return null
  return (
    <div className={`rounded-card border-l-4 border-brand bg-white shadow-card ${large ? 'p-6' : 'p-4'}`}>
      <div className={`mb-1 font-semibold uppercase tracking-wide text-brand ${large ? 'text-sm' : 'text-xs'}`}>O que deve conter</div>
      <p className={large ? 'text-label' : 'text-sm text-label'}>{step.guidance}</p>
      {!!step.examples?.length && (
        <ul aria-label="Exemplos" className={`mt-3 divide-y divide-black/5 rounded-control bg-grouped ${large ? '' : 'text-sm'}`}>
          {step.examples.map((ex) => (
            <li key={ex.ruim} className="grid gap-2 px-3 py-2.5 sm:grid-cols-2 sm:gap-4">
              <div className="flex gap-2">
                <Mark good={false} />
                <span><span className="font-semibold text-danger">Ruim</span><span className="sr-only">:</span> <span className="text-label-2">{ex.ruim}</span></span>
              </div>
              <div className="flex gap-2">
                <Mark good />
                <span><span className="font-semibold text-[#248a3d]">Bom</span><span className="sr-only">:</span> <span className="text-label">{ex.bom}</span></span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
