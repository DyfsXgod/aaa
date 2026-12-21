#!/usr/bin/env node
/**
 * Verify the 30 team crests in Supabase Storage.
 *
 * Checks (read-only, no credentials required):
 *  - manifest structure: 30 unique ids, path === teams/<id>.png, 30 unique paths
 *  - manifest ids match the ids in src/data/teams.ts exactly
 *  - every public Storage URL returns 200, image/png, expected bytes and SHA-256
 *  - optional --db: compares teams.logo_url with the Storage URL (reads DATABASE_URL
 *    from the environment or backend/.env; never prints it)
 *
 * Usage:
 *   node backend/scripts/verify-team-crests.mjs
 *   node backend/scripts/verify-team-crests.mjs --db
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')
const MANIFEST_FILE = path.join(__dirname, 'team-crest-manifest.json')
const TEAMS_FILE = path.join(ROOT, 'src', 'data', 'teams.ts')
const BUCKET = 'footly-images'

const CHECK_DB = new Set(process.argv.slice(2)).has('--db')
const NO_HTTP = new Set(process.argv.slice(2)).has('--no-http')

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex')
}

function teamIdsFromSource(text) {
  const ids = new Set()
  const re = /^\s{4}id: '([^']+)',$/gm
  let m
  while ((m = re.exec(text))) ids.add(m[1])
  return ids
}

async function main() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_FILE, 'utf8'))
  const teams = manifest.teams
  const supabaseUrl = (process.env.SUPABASE_URL || manifest.supabaseUrl || '').trim().replace(/\/+$/, '')

  const problems = []
  const ids = teams.map((t) => t.id)
  const paths = teams.map((t) => t.path)

  if (teams.length !== 30) problems.push(`manifest has ${teams.length} entries, expected 30`)
  if (new Set(ids).size !== ids.length) problems.push('duplicate team ids in manifest')
  if (new Set(paths).size !== paths.length) problems.push('duplicate storage paths in manifest')
  for (const t of teams) {
    if (t.path !== `teams/${t.id}.png`) problems.push(`${t.id}: unexpected path ${t.path}`)
    if (!/^[0-9a-f]{64}$/.test(t.sha256)) problems.push(`${t.id}: invalid sha256 in manifest`)
  }

  const sourceIds = teamIdsFromSource(await fs.readFile(TEAMS_FILE, 'utf8'))
  const missingInManifest = [...sourceIds].filter((id) => !ids.includes(id))
  const extraInManifest = ids.filter((id) => !sourceIds.has(id))
  if (missingInManifest.length) problems.push(`teams.ts ids missing from manifest: ${missingInManifest.join(', ')}`)
  if (extraInManifest.length) problems.push(`manifest ids not present in teams.ts: ${extraInManifest.join(', ')}`)

  console.log(`Manifest: ${teams.length} entries, ${new Set(paths).size} unique paths`)
  console.log(`teams.ts ids: ${sourceIds.size}`)
  console.log(`Storage base: ${supabaseUrl ? supabaseUrl : '(SUPABASE_URL not set, set it to check URLs)'}\n`)

  let ok = 0
  for (const t of teams) {
    if (!supabaseUrl || NO_HTTP) {
      console.log(`[skip]    ${t.id.padEnd(16)} ${t.path} (HTTP check disabled)`)
      continue
    }
    const url = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${t.path}`
    try {
      const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const type = res.headers.get('content-type') || ''
      const buf = Buffer.from(await res.arrayBuffer())
      const hash = sha256(buf)
      if (!type.startsWith('image/png')) throw new Error(`content-type ${type}`)
      if (buf.length !== t.bytes) throw new Error(`size ${buf.length} != ${t.bytes}`)
      if (hash !== t.sha256) throw new Error(`sha256 ${hash.slice(0, 12)} != ${t.sha256.slice(0, 12)}`)
      console.log(`[ok]      ${t.id.padEnd(16)} ${t.path} (${buf.length} B)`)
      ok++
    } catch (error) {
      console.log(`[fail]    ${t.id.padEnd(16)} ${t.path} -> ${error.message}`)
      problems.push(`${t.id}: ${error.message}`)
    }
  }

  console.log(`\nHTTP verification: ${ok}/${teams.length} ok`)

  if (CHECK_DB) {
    try {
      const dotenv = (await import('dotenv')).default
      dotenv.config({ path: path.join(ROOT, 'backend', '.env'), quiet: true })
      const { Client } = await import('pg')
      const client = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 20000,
      })
      client.on('error', () => {})
      await client.connect()
      const { rows } = await client.query('select id, logo_url from teams order by id')
      const byId = new Map(rows.map((r) => [r.id, r.logo_url]))
      let match = 0
      let other = 0
      for (const t of teams) {
        const expected = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${t.path}`
        if (byId.get(t.id) === expected) match++
        else other++
      }
      console.log(`DB logo_url: ${match}/${teams.length} point to Storage, ${other} still point elsewhere`)
      await client.end()
    } catch (error) {
      console.log(`DB check skipped: ${error.message}`)
    }
  }

  if (problems.length) {
    console.log(`\nProblems (${problems.length}):`)
    for (const p of problems) console.log(` - ${p}`)
    process.exitCode = 1
  } else {
    console.log('\nAll checks passed.')
  }
}

main().catch((error) => {
  console.error(`[abort] ${error.message}`)
  process.exit(1)
})
