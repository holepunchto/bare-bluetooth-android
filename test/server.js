const test = require('brittle')
const Server = require('../lib/server')
const Service = require('../lib/service')
const Characteristic = require('../lib/characteristic')
const { isCI, waitForOn } = require('./helpers')

const SERVICE_UUID = '12345678-1234-1234-1234-123456789ABC'
const CHAR_UUID = '87654321-4321-4321-4321-CBA987654321'

test('server emits stateChange on init', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  const state = await new Promise((resolve) => {
    server.on('stateChange', resolve)
  })

  t.ok(typeof state === 'string', 'state is a string')
  t.ok(['on', 'off', 'turningOn', 'turningOff'].includes(state), 'state is a valid value: ' + state)
})

test('server tracks state property', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  t.is(server.state, 'off', 'initial state is off')

  const state = await new Promise((resolve) => {
    server.on('stateChange', resolve)
  })

  t.is(server.state, state, 'state property matches emitted state')
})

test('methods throw after destroy', { skip: isCI }, (t) => {
  const server = new Server()

  server.destroy()

  t.exception(() => server.open(), /DESTROYED: Server is destroyed/)
  t.exception(() => server.stopAdvertising(), /DESTROYED/)
  t.exception(() => server.publishChannel(), /DESTROYED/)
  t.exception(() => server.unpublishChannel(0x1001), /DESTROYED/)
  t.exception(
    () => server.notifyCharacteristicChanged('AA:BB:CC:DD:EE:FF', {}, false, new Uint8Array(1)),
    /DESTROYED/
  )
  t.execution(() => server.destroy())
})

test('argument checks run before the destroyed guard', { skip: isCI }, (t) => {
  const server = new Server()

  t.exception.all(
    () => server.startAdvertising({ serviceUUIDs: 'nope' }),
    /serviceUUIDs must be an array/
  )
  t.exception.all(
    () => server.startAdvertising({ serviceUUIDs: ['not-a-uuid'] }),
    /uuid must be a 128-bit/
  )
  t.exception.all(() => server.publishChannel('nope'), /opts must be an object/)
  t.exception.all(() => server.publishChannel({ encrypted: 1 }), /encrypted must be a boolean/)
  t.exception.all(() => server.unpublishChannel('nope'), /psm must be an integer/)
  t.exception.all(
    () => server.notifyCharacteristicChanged(1, {}, false, new Uint8Array(1)),
    /deviceAddress must be a string/
  )
  t.exception.all(
    () => server.notifyCharacteristicChanged('AA:BB:CC:DD:EE:FF', {}, 1, new Uint8Array(1)),
    /confirm must be a boolean/
  )
  t.exception.all(
    () => server.notifyCharacteristicChanged('AA:BB:CC:DD:EE:FF', {}, false, 'nope'),
    /data must be a Uint8Array/
  )

  server.destroy()
})

test('server exports state constants', (t) => {
  t.is(Server.STATE_OFF, 10)
  t.is(Server.STATE_TURNING_ON, 11)
  t.is(Server.STATE_ON, 12)
  t.is(Server.STATE_TURNING_OFF, 13)
})

test('server exports permission constants', (t) => {
  t.is(Server.PERMISSION_READABLE, 0x01)
  t.is(Server.PERMISSION_WRITEABLE, 0x02)
  t.is(Server.PERMISSION_READ_ENCRYPTED, 0x04)
  t.is(Server.PERMISSION_WRITE_ENCRYPTED, 0x08)
})

test('server exports ATT result constants', (t) => {
  t.is(Server.ATT_SUCCESS, 0x00)
  t.is(Server.ATT_INVALID_HANDLE, 0x01)
  t.is(Server.ATT_READ_NOT_PERMITTED, 0x02)
  t.is(Server.ATT_WRITE_NOT_PERMITTED, 0x03)
  t.is(Server.ATT_INSUFFICIENT_RESOURCES, 0x11)
  t.is(Server.ATT_UNLIKELY_ERROR, 0x0e)
})

test('server add service with static value', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const characteristic = new Characteristic(CHAR_UUID, {
    read: true,
    value: new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f])
  })

  const service = new Service(SERVICE_UUID, [characteristic])

  server.addService(service)

  const [uuid, error] = await new Promise((resolve) => {
    server.on('serviceAdd', (uuid, error) => {
      resolve([uuid, error])
    })
  })

  t.absent(error, 'no error adding service')
  t.is(uuid, SERVICE_UUID.toLowerCase(), 'service uuid matches')
})

test('server add service with dynamic characteristic', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const dynamicUuid = 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'

  const characteristic = new Characteristic(dynamicUuid, {
    read: true,
    write: true
  })

  const serviceUuid = 'BBBBBBBB-CCCC-DDDD-EEEE-FFFFFFFFFFFF'
  const service = new Service(serviceUuid, [characteristic])

  server.addService(service)

  const [uuid, error] = await new Promise((resolve) => {
    server.on('serviceAdd', (uuid, error) => {
      resolve([uuid, error])
    })
  })

  t.absent(error, 'no error adding dynamic service')
  t.is(uuid, serviceUuid.toLowerCase(), 'dynamic service uuid matches')
})

test('server start and stop advertising', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const characteristic = new Characteristic(CHAR_UUID, {
    read: true,
    value: new Uint8Array([0x01])
  })

  const service = new Service(SERVICE_UUID, [characteristic])

  server.addService(service)

  await new Promise((resolve) => {
    server.on('serviceAdd', () => resolve())
  })

  t.execution(() => {
    server.startAdvertising({ serviceUUIDs: [SERVICE_UUID] })
  })

  t.execution(() => {
    server.stopAdvertising()
  })
})

test('server multiple characteristics in one service', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const charA = new Characteristic('11111111-1111-1111-1111-111111111111', {
    read: true,
    value: new Uint8Array([0x01])
  })

  const charB = new Characteristic('22222222-2222-2222-2222-222222222222', {
    read: true,
    write: true,
    notify: true
  })

  const serviceUuid = 'CCCCCCCC-CCCC-CCCC-CCCC-CCCCCCCCCCCC'
  const service = new Service(serviceUuid, [charA, charB])

  server.addService(service)

  const [uuid, error] = await new Promise((resolve) => {
    server.on('serviceAdd', (uuid, error) => {
      resolve([uuid, error])
    })
  })

  t.absent(error, 'no error adding multi-characteristic service')
  t.is(uuid, serviceUuid.toLowerCase(), 'multi-characteristic service uuid matches')
})

test('notifyCharacteristicChanged', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const characteristic = new Characteristic(CHAR_UUID, { notify: true })

  server.addService(new Service(SERVICE_UUID, [characteristic]))

  await new Promise((resolve) => server.once('serviceAdd', resolve))

  const data = new Uint8Array([1])

  t.is(server.notifyCharacteristicChanged('AA:BB:CC:DD:EE:FF', characteristic, false, data), false)
  t.exception(
    () => server.notifyCharacteristicChanged('nope', characteristic, false, data),
    /nope is not a valid Bluetooth address/
  )
})

test('add service with a malformed service UUID throws', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  const characteristic = new Characteristic(CHAR_UUID, { read: true })

  t.exception.all(
    () => new Service('not-a-uuid', [characteristic]),
    /uuid must be a 128-bit UUID string/
  )
})

test('add service with a malformed characteristic UUID throws', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  t.exception.all(
    () => new Characteristic('not-a-uuid', { read: true }),
    /uuid must be a 128-bit UUID string/
  )
})

test('advertising with a malformed service UUID throws', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  t.exception.all(
    () => server.startAdvertising({ serviceUUIDs: ['not-a-uuid'] }),
    /uuid must be a 128-bit UUID string/
  )
})

test('add service before open throws', { skip: isCI }, (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  const characteristic = new Characteristic(CHAR_UUID, { read: true })
  const service = new Service(SERVICE_UUID, [characteristic])

  t.exception(() => server.addService(service), /GATT server unavailable/)
})

test('add service after close throws', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()
  server.close()

  const characteristic = new Characteristic(CHAR_UUID, { read: true })
  const service = new Service(SERVICE_UUID, [characteristic])

  t.exception(() => server.addService(service), /GATT server unavailable/)
})

test('open twice throws', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()

  t.exception(() => server.open(), /GATT server already open/)
})

test('close without open is a no-op', { skip: isCI }, (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  t.execution(() => server.close())
})

test('reopen after close works', { skip: isCI }, async (t) => {
  const server = new Server()
  t.teardown(() => server.destroy())

  if (!(await waitForOn(t, server))) return

  server.open()
  server.close()
  server.open()

  const characteristic = new Characteristic(CHAR_UUID, { read: true })
  const service = new Service(SERVICE_UUID, [characteristic])

  server.addService(service)

  const [uuid, error] = await new Promise((resolve) => {
    server.on('serviceAdd', (uuid, error) => {
      resolve([uuid, error])
    })
  })

  t.absent(error, 'no error adding service after reopen')
  t.is(uuid, SERVICE_UUID.toLowerCase(), 'service uuid matches')
})

test('server without an adapter throws', { skip: isCI }, (t) => {
  try {
    new Server().destroy()
  } catch (err) {
    t.is(err.code, 'ADAPTER_UNAVAILABLE')
    return
  }

  t.comment('bluetooth adapter present, skipping')
})
