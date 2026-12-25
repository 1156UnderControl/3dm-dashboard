/**
 * "Adicionar <label>": lowercases the first letter of a Portuguese label, keeps acronyms (CAD) and
 * English game terms written in title case (Ranking Point).
 */
export function addLabel(label: string): string {
  const titleCaseWord = label.split(/\s+/).slice(1).some((w) => /^[A-Z][a-z]/.test(w))
  const name = titleCaseWord || /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1)
  return `Adicionar ${name}`
}
