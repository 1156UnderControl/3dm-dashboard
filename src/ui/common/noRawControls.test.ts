import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') && !p.includes('.test.') ? [p] : []
})

/** Index of the `>` that closes a JSX tag, skipping `>` inside {expressions} and strings (e.g. arrow functions). */
function tagEnd(src: string, from: number): number {
  let depth = 0
  let quote = ''
  for (let i = from; i < src.length; i++) {
    const c = src[i]
    if (quote) { if (c === quote) quote = ''; continue }
    if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0) return i
  }
  return src.length - 1
}

/** Raw controls outside the field system: <textarea>/<select>, checkboxes without checkboxClass, other <input>s without fieldClass. */
function offenders(): string[] {
  const out: string[] = []
  for (const file of files(ROOT)) {
    if (file.endsWith(join('ui', 'common', 'fields.tsx'))) continue
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(/<(input|textarea|select)\b/g)) {
      const tag = src.slice(m.index, tagEnd(src, m.index + m[0].length) + 1)
      // Checkboxes share one style too (size, brand color, centered with their neighbours).
      if (m[1] === 'input' && /type="checkbox"/.test(tag) && /className=\{checkboxClass/.test(tag)) continue
      if (m[1] === 'input' && /type="(range|file)"|className=\{fieldClass\(/.test(tag)) continue
      const line = src.slice(0, m.index).split('\n').length
      out.push(`${relative(ROOT, file)}:${line}`)
    }
  }
  return out
}

describe('field system', () => {
  it('no raw text controls outside the field system', () => {
    expect(offenders()).toEqual([])
  })
})
