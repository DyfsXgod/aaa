import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiConfigError, resolveApiBaseUrl } from '../src/api/baseUrl.ts'

const DEV_API_URL = 'http://localhost:4000'

test('production/preview uses VITE_API_URL and trims whitespace and trailing slash', () => {
  assert.equal(
    resolveApiBaseUrl({
      VITE_API_URL: ' https://footly-api.onrender.com/ ',
      DEV: false,
    }),
    'https://footly-api.onrender.com',
  )
})

test('development falls back to the local API when VITE_API_URL is missing', () => {
  assert.equal(
    resolveApiBaseUrl({ VITE_API_URL: '', DEV: true, DEV_API_URL }),
    DEV_API_URL,
  )
  assert.equal(DEV_API_URL, 'http://localhost:4000')
})

test('development prefers an explicitly configured API URL', () => {
  assert.equal(
    resolveApiBaseUrl({
      VITE_API_URL: 'https://preview-api.example.com',
      DEV: true,
      DEV_API_URL,
    }),
    'https://preview-api.example.com',
  )
})

test('production/preview never silently falls back to localhost', () => {
  assert.throws(
    () => resolveApiBaseUrl({ VITE_API_URL: '', DEV: false }),
    (error: unknown) =>
      error instanceof ApiConfigError && /VITE_API_URL/.test(error.message),
  )
  assert.throws(
    () => resolveApiBaseUrl({ VITE_API_URL: '   ', DEV: false }),
    ApiConfigError,
  )
})
