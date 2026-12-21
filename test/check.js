const test = require('brittle')
const {
  checkArray,
  checkBoolean,
  checkBytes,
  checkInteger,
  checkRecord,
  checkString,
  checkUuid
} = require('../lib/check')

const UUID = '00000000-0000-0000-0000-000000000000'

test('checkBoolean accepts booleans and rejects anything else', (t) => {
  t.execution(() => checkBoolean(true, 'flag'))
  t.execution(() => checkBoolean(false, 'flag'))

  for (const value of [undefined, null, 0, 1, 'true', [], {}]) {
    t.exception.all(() => checkBoolean(value, 'flag'), /flag must be a boolean/)
  }
})

test('checkRecord accepts plain objects and rejects anything else', (t) => {
  t.execution(() => checkRecord({}, 'opts'))

  for (const value of [undefined, null, [], 'opts', 42]) {
    t.exception.all(() => checkRecord(value, 'opts'), /opts must be an object/)
  }
})

test('checkString accepts strings and rejects anything else', (t) => {
  t.execution(() => checkString('', 'name'))

  for (const value of [undefined, null, 0, [], {}]) {
    t.exception.all(() => checkString(value, 'name'), /name must be a string/)
  }
})

test('checkArray accepts arrays and rejects anything else', (t) => {
  t.execution(() => checkArray([], 'uuids'))
  t.execution(() => checkArray([1, 2], 'uuids'))

  for (const value of [undefined, null, {}, 'uuids', 42]) {
    t.exception.all(() => checkArray(value, 'uuids'), /uuids must be an array/)
  }
})

test('checkInteger accepts in-range integers and rejects anything else', (t) => {
  t.execution(() => checkInteger(0, 0, 0xffff, 'psm'))
  t.execution(() => checkInteger(0xffff, 0, 0xffff, 'psm'))
  t.execution(() => checkInteger(-1, -1, 2, 'scanMode'))

  for (const value of [undefined, null, 1.5, '1', {}]) {
    t.exception.all(() => checkInteger(value, 0, 0xffff, 'psm'), /psm must be an integer/)
  }

  for (const value of [-1, 0x10000]) {
    t.exception.all(() => checkInteger(value, 0, 0xffff, 'psm'), /psm must be from 0 to 65535/)
  }

  t.exception.all(() => checkInteger(3, -1, 2, 'scanMode'), /scanMode must be from -1 to 2/)
})

test('checkUuid accepts full UUIDs and rejects anything else', (t) => {
  t.execution(() => checkUuid(UUID, 'uuid'))
  t.execution(() => checkUuid(UUID.toUpperCase(), 'uuid'))

  for (const value of [undefined, null, 180, '180D', 'feaf', 'not-a-uuid', [], {}]) {
    t.exception.all(() => checkUuid(value, 'uuid'), /uuid must be a 128-bit UUID string/)
  }
})

test('checkBytes accepts Uint8Arrays and rejects anything else', (t) => {
  t.execution(() => checkBytes(new Uint8Array(0), 'data'))
  t.execution(() => checkBytes(new Uint8Array([1, 2, 3]), 'data'))

  for (const value of [undefined, null, 'data', [1], new ArrayBuffer(2), new Int8Array(2)]) {
    t.exception.all(() => checkBytes(value, 'data'), /data must be a Uint8Array/)
  }
})
