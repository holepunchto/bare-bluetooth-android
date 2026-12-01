const test = require('brittle')
const Service = require('../lib/service')
const Characteristic = require('../lib/characteristic')

const UUID = '12345678-1234-1234-1234-123456789ABC'
const CHAR_UUID = '87654321-4321-4321-4321-CBA987654321'

test('service takes a uuid', (t) => {
  const service = new Service(UUID, [])

  t.is(service.uuid, UUID)
  t.alike(service.characteristics, [])
  t.is(service.primary, true)
})

test('service takes characteristics and options', (t) => {
  const characteristic = new Characteristic(CHAR_UUID, { read: true })
  const service = new Service(UUID, [characteristic], { primary: false })

  t.is(service.characteristics.length, 1)
  t.is(service.characteristics[0], characteristic)
  t.is(service.primary, false)
})

test('null characteristics defaults to empty array', (t) => {
  const service = new Service(UUID, null)

  t.alike(service.characteristics, [])
})

test('rejects a uuid that is not full 128-bit form', (t) => {
  for (const uuid of [null, 180, 'not-a-uuid', 'feaf', '180D']) {
    t.exception.all(() => new Service(uuid), /uuid must be a 128-bit UUID string/)
  }
})

test('rejects characteristics that is not an array', (t) => {
  t.exception.all(() => new Service(UUID, 'nope'), /characteristics must be an array/)
})

test('rejects a non-boolean primary option', (t) => {
  t.exception.all(() => new Service(UUID, [], { primary: 1 }), /primary must be a boolean/)
})
