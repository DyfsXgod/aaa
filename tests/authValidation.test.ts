import assert from 'node:assert/strict'
import test from 'node:test'
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  checkPasswordStrength,
  validateUsernameInput,
} from '../src/lib/authValidation.ts'

test('username validation accepts trimmed unicode nicknames within bounds', () => {
  assert.deepEqual(validateUsernameInput('  Fan_2026 '), { valid: true, username: 'Fan_2026' })
  assert.deepEqual(validateUsernameInput('Любитель'), { valid: true, username: 'Любитель' })
  assert.equal(USERNAME_MIN_LENGTH, 3)
  assert.equal(USERNAME_MAX_LENGTH, 24)
})

test('username validation rejects empty, short, long and invalid values', () => {
  assert.equal(validateUsernameInput('').valid, false)
  assert.equal(validateUsernameInput('ab').valid, false)
  assert.equal(validateUsernameInput('a'.repeat(USERNAME_MAX_LENGTH + 1)).valid, false)
  assert.equal(validateUsernameInput('bad name!').valid, false)
})

test('password strength requires length, a letter and a number', () => {
  assert.deepEqual(checkPasswordStrength('short1'), {
    length: false,
    letter: true,
    number: true,
    valid: false,
  })
  assert.equal(checkPasswordStrength('onlyletters').valid, false)
  assert.equal(checkPasswordStrength('12345678').valid, false)
  assert.equal(checkPasswordStrength('football2026').valid, true)
})
