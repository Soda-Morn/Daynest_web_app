/**
 * Translation checks.
 *
 *   node scripts/check-i18n.mjs              → whole project
 *   node scripts/check-i18n.mjs src/a.vue …  → only those files (keys still checked globally)
 *
 * 1. Every language has the same keys as English (plural objects count as one key).
 * 2. Every literal key used in code — t('ns.key'), $t('ns.key') — exists in English.
 * 3. Heuristic: user-facing English that still looks hard-coded (template text,
 *    placeholder/title/aria-label attributes, toast/dialog/validation strings).
 *    Brand names and technical strings may show up; review, don't blindly "fix".
 * Exits 1 if anything is found.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const localesDir = join(root, 'src', 'locales')
const PLURAL = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])
let problems = 0
const report = (msg) => {
  problems++
  console.log(msg)
}

/* ---------- 1. key parity ---------- */
function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Object.keys(v).every((x) => PLURAL.has(x))) flatten(v, key, out)
    else out.add(key)
  }
  return out
}
const langs = readdirSync(localesDir).filter((d) => statSync(join(localesDir, d)).isDirectory())
const keys = {}
for (const lang of langs) {
  keys[lang] = new Set()
  for (const f of readdirSync(join(localesDir, lang)).filter((f) => f.endsWith('.json'))) {
    const ns = f.slice(0, -5)
    let data
    try {
      data = JSON.parse(readFileSync(join(localesDir, lang, f), 'utf8'))
    } catch (e) {
      report(`✗ ${lang}/${f}: invalid JSON (${e.message})`)
      continue
    }
    for (const k of flatten(data, ns, new Set())) keys[lang].add(k)
  }
}
for (const lang of langs.filter((l) => l !== 'en')) {
  for (const k of keys.en) if (!keys[lang].has(k)) report(`✗ ${lang}: missing ${k}`)
  for (const k of keys[lang]) if (!keys.en.has(k)) report(`✗ ${lang}: extra key not in en: ${k}`)
}

/* ---------- 2 & 3. source scan ---------- */
function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) {
      if (!['locales', 'dev'].includes(f)) walk(p, out)
    } else if (/\.(vue|js)$/.test(f) && !p.includes('service-worker')) out.push(p)
  }
  return out
}
const all = walk(join(root, 'src'))
const only = process.argv.slice(2).map((p) => join(root, p))
const files = only.length ? only : all

const keyUse = /(?:\$t|\bt)\(\s*(['"])([a-zA-Z][\w-]*\.[\w.-]+)\1/g
const ATTRS = /\s(placeholder|title|aria-label|label|confirm-label|text)="([^"{}]*[A-Za-z]{3,}[^"{}]*)"/g
const SCRIPT_STR =
  /(?:toast\.(?:show|error|undoable)\(\s*|new ValidationError\(\s*|\b(?:title|message|confirmLabel|placeholder|label|text|verb):\s*)(['"`])([A-Z][^'"`]*[a-z][^'"`]*)\1/g
const IGNORE_TEXT = /^(Daynest|Sunny|OK|AM|PM|[A-Z]{1,3}|[\W\d_]+)$/

for (const file of all) {
  if (file.includes(join('src', 'i18n'))) continue // docs there show example keys
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(keyUse)) if (!keys.en.has(m[2]) && !keys.en.has(m[2].split('.').slice(0, -1).join('.'))) report(`✗ ${relative(root, file)}: unknown key ${m[2]}`)
}

const lineOf = (src, idx) => src.slice(0, idx).split('\n').length
for (const file of files) {
  const src = readFileSync(file, 'utf8')
  const rel = relative(root, file)
  const isVue = file.endsWith('.vue')
  const tpl = isVue ? (src.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '') : ''
  const tplStart = isVue ? src.indexOf('<template>') + '<template>'.length : 0
  if (isVue) {
    // Text between tags, outside {{ }} (comments and svg text skipped).
    const stripped = tpl.replace(/<!--[\s\S]*?-->/g, (s) => ' '.repeat(s.length))
    for (const m of stripped.matchAll(/>([^<>]*)</g)) {
      const text = m[1].replace(/\{\{[\s\S]*?\}\}/g, ' ').trim()
      if (/[A-Za-z]{2,}/.test(text) && !IGNORE_TEXT.test(text)) report(`? ${rel}:${lineOf(src, tplStart + m.index)} text: "${text.slice(0, 60)}"`)
    }
    for (const m of tpl.matchAll(ATTRS)) if (!IGNORE_TEXT.test(m[2].trim())) report(`? ${rel}:${lineOf(src, tplStart + m.index)} ${m[1]}="${m[2]}"`)
  }
  const script = isVue ? (src.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '') : src
  const scriptStart = isVue ? src.indexOf(script) : 0
  for (const m of script.matchAll(SCRIPT_STR)) report(`? ${rel}:${lineOf(src, scriptStart + m.index)} "${m[2].slice(0, 60)}"`)
}

console.log(problems ? `\n${problems} item(s) to review.` : '✓ translations complete')
process.exit(problems ? 1 : 0)
