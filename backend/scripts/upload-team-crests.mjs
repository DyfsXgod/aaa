#!/usr/bin/env node
/**
 * Upload the 30 team crests to Supabase Storage (bucket: footly-images, folder: teams/).
 *
 * Safety:
 *  - No credentials live in this file. They are read from the environment only:
 *      SUPABASE_URL
 *      SUPABASE_SERVICE_ROLE_KEY
 *  - Dry-run by default. Nothing is written unless you pass --confirm.
 *  - Retries source downloads and transient upload errors up to 3 times, with a pause.
 *  - Never overwrites: checks the public URL first and refuses to replace a file
 *    whose SHA-256 differs from the manifest.
 *  - Verifies the downloaded source against the manifest SHA-256 before uploading,
 *    and re-downloads the public URL after uploading.
 *  - A failure on one club does not stop the remaining clubs; failed ids are listed
 *    in the final summary.
 *
 * Usage (PowerShell, current session only; nothing is written to disk):
 *   $env:SUPABASE_URL="https://<project-ref>.supabase.co"
 *   $secure = Read-Host "Service role key" -AsSecureString
 *   $cred = New-Object System.Net.NetworkCredential('', $secure)
 *   $env:SUPABASE_SERVICE_ROLE_KEY = $cred.Password
 *   Remove-Variable secure, cred
 *   node backend/scripts/upload-team-crests.mjs              # dry-run
 *   node backend/scripts/upload-team-crests.mjs --confirm    # upload
 *   Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY                # when finished
 *
 * Optional:
 *   --only=arsenal,barcelona     upload a subset
 *   --no-cache                   omit the long Cache-Control header
 *
 * The script prints only ids, paths, HTTP statuses and byte counts. It never
 * prints the key, the request headers or the Authorization value.
 */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MANIFEST_FILE = path.join(__dirname, 'team-crest-manifest.json')
const BUCKET = 'footly-images'
const CACHE_CONTROL = 'public, max-age=31536000, immutable'
const LOCAL_CACHE_DIR = process.env.FOOTLY_CREST_CACHE || path.join(os.tmpdir(), 'footly-crests-fd')
const RETRIES = 3
const MAX_ATTEMPTS = RETRIES + 1

const args = new Set(process.argv.slice(2))
const CONFIRM = args.has('--confirm')
const NO_CACHE = args.has('--no-cache')
const onlyArg = [...args].find((a) => a.startsWith('--only='))
const ONLY = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '')
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

function fail(message) {
  console.error(`\n[abort] ${message}\n`)
  process.exit(1)
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex')
}

class StageError extends Error {
  constructor(stage, message, cause) {
    super(message)
    this.name = 'StageError'
    this.stage = stage
    this.cause = cause
  }
}

function describeError(error) {
  const cause = error?.cause?.code || error?.cause?.message
  if (cause && !String(error?.message || '').includes(cause)) return `${error.message} (${cause})`
  return error?.message || String(error)
}

async function fetchWithTimeout(url, options = {}, ms = 45000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) })
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function withRetry(work, label, attempts = MAX_ATTEMPTS) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await work(attempt)
    } catch (error) {
      lastError = error
      if (attempt < attempts) {
        const delay = 500 * 2 ** (attempt - 1)
        console.log(`[retry]   ${label} attempt ${attempt}/${attempts} failed: ${describeError(error)}; retrying in ${delay}ms`)
        await sleep(delay)
      }
    }
  }
  throw lastError
}

async function download(url, label) {
  return withRetry(async () => {
    const res = await fetchWithTimeout(url)
    if (!res.ok) throw new Error(`GET -> HTTP ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  }, label)
}

async function loadSource(entry) {
  const cacheFile = path.join(LOCAL_CACHE_DIR, `${entry.id}.png`)
  try {
    const cached = await fs.readFile(cacheFile)
    if (sha256(cached) === entry.sha256) return { buffer: cached, origin: 'local cache' }
  } catch {
    // No local cache on this machine; fall through to the public source.
  }

  try {
    const downloaded = await download(entry.sourceUrl, `source ${entry.id}`)
    return { buffer: downloaded, origin: 'CDN' }
  } catch (error) {
    throw new StageError('source', `source download failed after ${RETRIES} retries: ${describeError(error)}`, error)
  }
}

async function headObject(url, label) {
  return withRetry(() => fetchWithTimeout(url, { method: 'HEAD' }), label)
}

// Strict check used before uploading: a storage/network problem is reported,
// not silently treated as "file missing".
async function readExisting(publicUrl, entry) {
  let head
  try {
    head = await headObject(publicUrl, `storage check ${entry.id}`)
  } catch (error) {
    throw new StageError('storage', `storage check failed: ${describeError(error)}`, error)
  }

  if (!head.ok) {
    if (head.status === 400 || head.status === 404) return 'missing'
    throw new StageError('storage', `storage check returned HTTP ${head.status}`)
  }

  let existing
  try {
    existing = await download(publicUrl, `existing ${entry.id}`)
  } catch (error) {
    throw new StageError('storage', `existing object download failed: ${describeError(error)}`, error)
  }

  return sha256(existing) === entry.sha256 ? 'same' : 'conflict'
}

// Best-effort check between upload retries. It must never overwrite anything;
// it only detects whether a timed-out attempt actually landed.
async function existingState(publicUrl, entry) {
  try {
    const head = await headObject(publicUrl, `retry check ${entry.id}`)
    if (!head.ok) return 'unknown'
    const existing = await download(publicUrl, `retry existing ${entry.id}`)
    return sha256(existing) === entry.sha256 ? 'same' : 'conflict'
  } catch {
    return 'unknown'
  }
}

async function uploadObject(entry, source) {
  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${entry.path}`
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${entry.path}`
  const headers = {
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'x-upsert': 'false',
    'content-type': entry.contentType,
  }
  if (!NO_CACHE) headers['cache-control'] = CACHE_CONTROL

  let lastError
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetchWithTimeout(uploadUrl, { method: 'POST', headers, body: source }, 60000)

      if (res.ok) return

      if (res.status === 409) {
        const state = await existingState(publicUrl, entry)
        if (state === 'same') return
        throw new StageError('conflict', 'object already exists with different content; refusing to overwrite')
      }

      const text = await res.text().catch(() => '')
      if (res.status >= 500) throw new Error(`POST -> HTTP ${res.status} ${text.slice(0, 200)}`)
      throw new StageError('upload', `upload returned HTTP ${res.status} ${text.slice(0, 200)}`)
    } catch (error) {
      if (error instanceof StageError) throw error
      lastError = error
      if (attempt < MAX_ATTEMPTS) {
        const delay = 1000 * attempt
        console.log(`[retry]   upload ${entry.id} attempt ${attempt}/${MAX_ATTEMPTS} failed: ${describeError(error)}; retrying in ${delay}ms`)
        await sleep(delay)
        const state = await existingState(publicUrl, entry)
        if (state === 'same') return
        if (state === 'conflict') {
          throw new StageError('conflict', 'object exists with different content; refusing to overwrite')
        }
      }
    }
  }

  throw new StageError('upload', `Supabase upload failed after ${RETRIES} retries: ${describeError(lastError)}`, lastError)
}

async function verifyStored(entry) {
  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${entry.path}`
  let stored
  try {
    stored = await download(publicUrl, `verify ${entry.id}`)
  } catch (error) {
    throw new StageError('verify', `post-upload download failed: ${describeError(error)}`, error)
  }

  const storedHash = sha256(stored)
  if (storedHash !== entry.sha256) {
    throw new StageError('verify', `post-upload SHA-256 mismatch (${storedHash.slice(0, 12)} != ${entry.sha256.slice(0, 12)})`)
  }
  return stored.length
}

async function main() {
  if (!SUPABASE_URL) fail('SUPABASE_URL is not set in the environment.')
  if (!SUPABASE_KEY) fail('SUPABASE_SERVICE_ROLE_KEY is not set in the environment.')

  const manifest = JSON.parse(await fs.readFile(MANIFEST_FILE, 'utf8'))
  const entries = manifest.teams.filter((e) => !ONLY || ONLY.has(e.id))

  console.log(`Mode: ${CONFIRM ? 'UPLOAD' : 'DRY-RUN'}${CONFIRM ? '' : ' (pass --confirm to upload)'}`)
  console.log(`Bucket: ${BUCKET} | entries: ${entries.length}`)
  console.log(`Cache-Control: ${NO_CACHE ? '(omitted)' : CACHE_CONTROL}\n`)

  const summary = { uploaded: 0, skipped: 0, failed: 0 }
  const failedTeams = []

  for (const entry of entries) {
    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${entry.path}`

    try {
      // 1. Source integrity against the manifest. Prefer the verified local
      // cache (same bytes as the CDN) and fall back to the public source.
      const { buffer: source, origin } = await loadSource(entry)
      const sourceHash = sha256(source)
      if (sourceHash !== entry.sha256) {
        throw new StageError('source', `source SHA-256 mismatch (${sourceHash.slice(0, 12)} != ${entry.sha256.slice(0, 12)})`)
      }

      // 2. Existing object check: identical = skip, different = refuse.
      const existing = await readExisting(publicUrl, entry)
      if (existing === 'same') {
        console.log(`[skip]    ${entry.id.padEnd(16)} ${entry.path} (already identical)`)
        summary.skipped++
        continue
      }
      if (existing === 'conflict') {
        throw new StageError('conflict', 'object already exists with different content; refusing to overwrite')
      }

      if (!CONFIRM) {
        console.log(`[dry-run] ${entry.id.padEnd(16)} ${entry.path} -> would upload ${entry.bytes} B (source: ${origin})`)
        continue
      }

      // 3. Upload without upsert, with retries for transient network errors.
      await uploadObject(entry, source)

      // 4. Post-upload verification.
      const storedBytes = await verifyStored(entry)
      console.log(`[upload]  ${entry.id.padEnd(16)} ${entry.path} (${storedBytes} B, sha256 ok)`)
      summary.uploaded++
    } catch (error) {
      const stage = error instanceof StageError ? error.stage : 'unknown'
      const message = error instanceof StageError ? error.message : describeError(error)
      console.log(`[${stage}-error] ${entry.id.padEnd(16)} ${entry.path} -> ${message}`)
      summary.failed++
      failedTeams.push({ id: entry.id, name: entry.name, stage, message })
    }
  }

  console.log('\nSummary:', JSON.stringify({ ...summary, failedTeams: failedTeams.map((item) => item.id) }))
  if (failedTeams.length) {
    console.log('\nFailed teams:')
    for (const item of failedTeams) console.log(` - ${item.id} [${item.stage}]: ${item.message}`)
  }
  if (summary.failed > 0) process.exitCode = 1
  if (!CONFIRM) console.log('Nothing was uploaded (dry-run). Re-run with --confirm after reviewing the output.')
}

main().catch((error) => fail(error.message))
