const test = require('brittle')
const Characteristic = require('../lib/characteristic')

const UUID = '00000000-0000-0000-0000-000000000000'

test('characteristic value defaults to null', (t) => {
  const characteristic = new Characteristic(UUID)

  t.is(characteristic.value, null)
})

test('characteristic takes an initial value', (t) => {
  const value = new Uint8Array([1, 2, 3])
  const characteristic = new Characteristic(UUID, { value })

  t.is(characteristic.value, value)
})

test('a local characteristic accepts a value', (t) => {
  const characteristic = new Characteristic(UUID, { read: true })
  const value = new Uint8Array([4, 5, 6])

  characteristic.value = value

  t.is(characteristic.value, value)
})

test('property flags set the properties bitmask', (t) => {
  const characteristic = new Characteristic(UUID, {
    read: true,
    write: true,
    writeWithoutResponse: true,
    notify: true,
    indicate: true
  })

  t.is(
    characteristic.properties,
    Characteristic.PROPERTY_READ |
      Characteristic.PROPERTY_WRITE |
      Characteristic.PROPERTY_WRITE_WITHOUT_RESPONSE |
      Characteristic.PROPERTY_NOTIFY |
      Characteristic.PROPERTY_INDICATE
  )
})

test('property constants are correct', (t) => {
  t.is(Characteristic.PROPERTY_READ, 0x02)
  t.is(Characteristic.PROPERTY_WRITE_WITHOUT_RESPONSE, 0x04)
  t.is(Characteristic.PROPERTY_WRITE, 0x08)
  t.is(Characteristic.PROPERTY_NOTIFY, 0x10)
  t.is(Characteristic.PROPERTY_INDICATE, 0x20)
})

test('rejects a uuid that is not full 128-bit form', (t) => {
  for (const uuid of [null, 180, 'not-a-uuid', 'feaf', '180D']) {
    t.exception.all(() => new Characteristic(uuid), /uuid must be a 128-bit UUID string/)
  }
})

test('rejects a non-object options argument', (t) => {
  t.exception.all(() => new Characteristic(UUID, null), /opts must be an object/)
})

test('rejects non-boolean property options', (t) => {
  for (const opts of [{ read: 1 }, { write: 'yes' }, { notify: 1 }]) {
    const flag = Object.keys(opts)[0]
    t.exception.all(() => new Characteristic(UUID, opts), new RegExp(flag + ' must be a boolean'))
  }
})

test('rejects out-of-range permissions', (t) => {
  for (const permissions of [-1, 0x10, 1.5]) {
    t.exception.all(
      () => new Characteristic(UUID, { permissions }),
      /permissions must be (from 0 to 15|an integer)/
    )
  }
})

test('rejects a value that is not a Uint8Array', (t) => {
  t.exception.all(() => new Characteristic(UUID, { value: 'data' }), /value must be a Uint8Array/)
})

test('value setter rejects a non-Uint8Array value', (t) => {
  const characteristic = new Characteristic(UUID)

  t.exception.all(() => {
    characteristic.value = 'data'
  }, /value must be a Uint8Array/)
})
