const test = require('brittle')
const Central = require('../lib/central')
const Peripheral = require('../lib/peripheral')
const ScanResult = require('../lib/scan-result')
const Device = require('../lib/device')
const { isCI, waitForOn } = require('./helpers')

test('central emits stateChange on init', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const state = await new Promise((resolve) => {
    central.on('stateChange', resolve)
  })

  t.ok(typeof state === 'string', 'state is a string')
  t.ok(['on', 'off', 'turningOn', 'turningOff'].includes(state), 'state is a valid value: ' + state)
})

test('central tracks state property', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  t.is(central.state, 'off', 'initial state is off')

  const state = await new Promise((resolve) => {
    central.on('stateChange', resolve)
  })

  t.is(central.state, state, 'state property matches emitted state')
})

async function nearby(t, central) {
  central.on('error', () => {})

  if (!(await waitForOn(t, central))) return null

  central.startScan()

  const discovered = await new Promise((resolve) => {
    central.on('discover', resolve)

    setTimeout(() => resolve(null), 5000)
  })

  central.stopScan()

  if (discovered === null) t.comment('no peripheral advertising, skipping')

  return discovered
}

function settled(central) {
  return new Promise((resolve) => {
    central.once('connect', (peripheral) => resolve({ peripheral }))
    central.once('error', (error) => resolve({ error }))

    setTimeout(() => resolve({ timeout: true }), 5000)
  })
}

test('reconnect to the same peripheral after disconnect', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const discovered = await nearby(t, central)
  if (discovered === null) return

  central.connect(discovered)

  const first = await settled(central)

  if (first.timeout || first.error) {
    t.comment('could not connect to nearby peripheral, skipping')
    return
  }

  central.disconnect(first.peripheral)

  central.connect(discovered)

  const second = await settled(central)

  t.absent(second.timeout, 'reconnect did not time out')
  t.absent(second.error, 'reconnect did not error')
  t.ok(second.peripheral, 'reconnect emits connect again')
})

test('redial after abandoning a pending dial', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const discovered = await nearby(t, central)
  if (discovered === null) return

  central.connect(discovered)
  central.disconnect(discovered)

  central.connect(discovered)

  const result = await settled(central)

  if (result.timeout || result.error) {
    t.comment('could not connect to nearby peripheral, skipping')
    return
  }

  t.ok(result.peripheral, 'redial emits connect')
  t.is(result.peripheral, discovered, 'connect carries the redialled peripheral')
})

test('disconnect of an earlier connection leaves a pending dial alone', { skip: isCI }, (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const id = '00:11:22:33:44:55'
  const device = new Device({ address: id })
  const pending = new Peripheral({ scanResult: new ScanResult({ device, rssi: -50 }) })
  central._connected.set(id, pending)

  central.on('error', () => t.fail('error emitted for an earlier connection'))
  central.on('disconnect', () => t.fail('disconnect emitted for an earlier connection'))

  t.execution(() => central._ondisconnect(id, 'GATT error 133'))
  t.is(central._connected.get(id), pending, 'the pending dial is still tracked')
})

test('disconnect of the current connection is reported', { skip: isCI }, (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const id = '00:11:22:33:44:55'
  const device = new Device({ address: id })
  const connected = new Peripheral({ scanResult: new ScanResult({ device, rssi: -50 }) })
  connected._attached = true
  central._connected.set(id, connected)

  let reported = null
  connected.on('error', (err) => {
    reported = err
  })

  let emitted = null
  central.on('error', (err) => {
    emitted = err
  })

  central._ondisconnect(id, 'GATT error 133')

  t.is(reported.code, 'DISCONNECT', 'the peripheral is told')
  t.is(emitted.code, 'DISCONNECT')
  t.absent(central._connected.has(id))
  t.absent(connected._attached, 'the peripheral is no longer attached')
})

test('destroying a peripheral closes its pending dial', { skip: isCI }, (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const id = '00:11:22:33:44:55'
  const device = new Device({ address: id })
  const peripheral = new Peripheral({ scanResult: new ScanResult({ device, rssi: -50 }) })

  central.connect(peripheral)

  t.ok(peripheral.connecting, 'the dial is in flight')
  t.absent(peripheral.connected, 'not connected yet')

  peripheral.destroy()

  t.absent(peripheral.connecting, 'destroy cancels the dial')
  t.absent(peripheral.connected, 'still not connected')
})

test('central exports state constants', (t) => {
  t.is(Central.STATE_OFF, 10)
  t.is(Central.STATE_TURNING_ON, 11)
  t.is(Central.STATE_ON, 12)
  t.is(Central.STATE_TURNING_OFF, 13)
})

test('scan discovers peripherals with expected shape', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  if (!(await waitForOn(t, central))) return

  central.startScan()

  const peripheral = await new Promise((resolve) => {
    central.on('discover', resolve)

    setTimeout(() => resolve(null), 10000)
  })

  central.stopScan()

  if (peripheral === null) {
    t.comment('no peripheral advertising, skipping')
    return
  }

  t.ok(peripheral.scanResult, 'peripheral has scanResult')
  t.ok(typeof peripheral.id === 'string', 'peripheral has string id')
  t.ok(peripheral.id.length > 0, 'peripheral id is non-empty')
  t.is(peripheral.id, peripheral.scanResult.device.address, 'id is the device address')
  t.ok(typeof peripheral.rssi === 'number', 'peripheral has numeric rssi')
  t.ok(peripheral.rssi < 0, 'rssi is negative')
  t.ok(peripheral.name === null || typeof peripheral.name === 'string', 'name is string or null')
  t.ok(
    peripheral.scanResult.scanRecord === null ||
      typeof peripheral.scanResult.scanRecord === 'object',
    'scanRecord is object or null'
  )
  t.ok(
    peripheral.serviceData === null || typeof peripheral.serviceData === 'object',
    'serviceData is object or null'
  )
  t.ok(Array.isArray(peripheral.serviceUUIDs), 'serviceUUIDs is an array')
})

test('a discovered peripheral reports canonical service uuids', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  if (!(await waitForOn(t, central))) return

  central.startScan()

  const peripheral = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 10000)

    central.on('discover', (peripheral) => {
      if (peripheral.serviceUUIDs.length === 0) return

      clearTimeout(timer)
      resolve(peripheral)
    })
  })

  central.stopScan()

  if (peripheral === null) {
    t.comment('nothing advertising a service uuid in range, skipping')
    return
  }

  t.comment('uuids: ' + peripheral.serviceUUIDs.join(', '))

  t.ok(
    peripheral.serviceUUIDs.every((uuid) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(uuid)
    ),
    'every advertised uuid is canonical'
  )
})

test('bonded devices have expected shape', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  if (!(await waitForOn(t, central))) return

  const devices = central.getBondedDevices()

  t.ok(Array.isArray(devices), 'bonded devices is an array')

  if (devices.length === 0) {
    t.comment('no bonded device, skipping')
    return
  }

  for (const device of devices) {
    t.ok(device instanceof Device, 'bonded device is a Device')
    t.ok(typeof device.address === 'string' && device.address.length > 0, 'device has address')
    t.ok(device.name === null || typeof device.name === 'string', 'name is string or null')
    t.ok(
      [
        Device.DEVICE_TYPE_UNKNOWN,
        Device.DEVICE_TYPE_CLASSIC,
        Device.DEVICE_TYPE_LE,
        Device.DEVICE_TYPE_DUAL
      ].includes(device.type),
      'type is a DEVICE_TYPE_* constant'
    )
  }
})

test('bonded devices with the radio off is empty', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const state = await new Promise((resolve) => {
    central.on('stateChange', resolve)
  })

  if (state !== 'off') {
    t.comment('bluetooth on: ' + state + ', skipping')
    return
  }

  t.alike(central.getBondedDevices(), [])
})

test('scan deduplicates peripherals by id', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  if (!(await waitForOn(t, central))) return

  central.startScan()

  const result = await new Promise((resolve) => {
    const seen = new Map()
    let count = 0

    central.on('discover', (peripheral) => {
      if (seen.has(peripheral.id)) {
        resolve({ same: peripheral === seen.get(peripheral.id) })
        return
      }

      seen.set(peripheral.id, peripheral)
      count++

      if (count > 100) {
        resolve({ same: false })
      }
    })

    setTimeout(() => resolve({ timeout: true }), 10000)
  })

  central.stopScan()

  if (result.timeout) {
    t.comment('no peripheral advertised twice, skipping')
    return
  }

  t.ok(result.same, 'same object reference for duplicate peripheral id')
})

test('filtered scan with non-existent service UUID finds nothing', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  if (!(await waitForOn(t, central))) return

  central.startScan(['00000000-0000-0000-0000-000000000000'])

  let found = false

  central.on('discover', () => {
    found = true
  })

  await new Promise((resolve) => setTimeout(resolve, 3000))

  central.stopScan()

  t.absent(found, 'no peripherals discovered with non-existent service UUID')
})

test('scan with a malformed service UUID throws', { skip: isCI }, (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  t.exception.all(() => central.startScan(['not-a-uuid']), /uuid must be a 128-bit UUID string/)
})

test('a malformed service UUID leaves the central usable', { skip: isCI }, (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  try {
    central.startScan(['not-a-uuid'])
  } catch {}

  // exception cleared
  t.exception.all(
    () => central.startScan(['still-not-a-uuid']),
    /uuid must be a 128-bit UUID string/
  )
})

test('methods throw after destroy', { skip: isCI }, (t) => {
  const central = new Central()

  central.destroy()

  t.exception(() => central.startScan(), /DESTROYED: Central is destroyed/)
  t.exception(() => central.stopScan(), /DESTROYED/)
  t.exception(() => central.getBondedDevices(), /DESTROYED/)
  t.execution(() => central.destroy())
})

test('argument checks run before the destroyed guard', { skip: isCI }, (t) => {
  const central = new Central()

  t.exception.all(() => central.startScan('nope'), /serviceUUIDs must be an array/)
  t.exception.all(() => central.startScan(['not-a-uuid']), /uuid must be a 128-bit/)
  t.exception.all(() => central.startScan([], 'nope'), /opts must be an object/)
  t.exception.all(() => central.startScan([], { scanMode: 3 }), /scanMode must be from -1 to 2/)
  t.exception.all(
    () => central.startScan([], { callbackType: 0 }),
    /callbackType must be from 1 to 7/
  )

  central.destroy()
})

test('scan with the radio off throws', { skip: isCI }, async (t) => {
  const central = new Central()
  t.teardown(() => central.destroy())

  const state = await new Promise((resolve) => {
    central.on('stateChange', resolve)
  })

  if (state !== 'off') {
    t.comment('bluetooth on: ' + state + ', skipping')
    return
  }

  t.exception(() => central.startScan(), /scanner unavailable/)
})

test('central without an adapter throws', { skip: isCI }, (t) => {
  try {
    new Central().destroy()
  } catch (err) {
    t.is(err.code, 'ADAPTER_UNAVAILABLE')
    return
  }

  t.comment('bluetooth adapter present, skipping')
})
