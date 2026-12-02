const EventEmitter = require('bare-events')
const binding = require('../binding')
const Peripheral = require('./peripheral')
const Device = require('./device')
const ScanRecord = require('./scan-record')
const ScanResult = require('./scan-result')
const errors = require('./errors')
const { checkArray, checkInteger, checkRecord, checkUuid } = require('./check')

const STATES = {
  [binding.STATE_OFF]: 'off',
  [binding.STATE_TURNING_ON]: 'turningOn',
  [binding.STATE_ON]: 'on',
  [binding.STATE_TURNING_OFF]: 'turningOff'
}

module.exports = exports = class Central extends EventEmitter {
  constructor() {
    super()

    this._peripherals = new Map()
    this._connected = new Map()
    this._state = 'off'
    this._scanning = false
    this._destroyed = false

    try {
      this._handle = binding.centralInit(
        this,
        this._onstatechange,
        this._ondiscover,
        this._onconnect,
        this._ondisconnect,
        this._onconnectfail,
        this._onscanfail
      )
    } catch (err) {
      if (err.code !== 'ADAPTER_UNAVAILABLE') throw err

      throw errors.ADAPTER_UNAVAILABLE(err.message)
    }
  }

  get state() {
    return this._state
  }

  startScan(serviceUUIDs, opts = {}) {
    if (serviceUUIDs !== null && serviceUUIDs !== undefined) {
      checkArray(serviceUUIDs, 'serviceUUIDs')
      for (const uuid of serviceUUIDs) checkUuid(uuid, 'uuid')
    }

    checkRecord(opts, 'opts')

    const { scanMode, callbackType } = opts
    if (scanMode !== undefined) checkInteger(scanMode, -1, 2, 'scanMode')
    if (callbackType !== undefined) checkInteger(callbackType, 1, 7, 'callbackType')

    this._throwIfDestroyed()

    const uuids = serviceUUIDs ? serviceUUIDs.map((s) => binding.createUUID(s)) : undefined
    binding.centralStartScan(this._handle, uuids, scanMode, callbackType)
    this._scanning = true
  }

  stopScan() {
    this._throwIfDestroyed()

    if (!this._scanning) return
    this._scanning = false
    binding.centralStopScan(this._handle)
    this._peripherals.clear()
  }

  getBondedDevices() {
    this._throwIfDestroyed()

    return binding.centralGetBondedDevices(this._handle).map((device) => new Device(device))
  }

  connect(peripheral) {
    this._throwIfDestroyed()

    peripheral._central = this
    peripheral._gattHandle = binding.centralConnect(this._handle, peripheral.id)
    this._connected.set(peripheral.id, peripheral)
  }

  disconnect(peripheral) {
    this._throwIfDestroyed()

    if (peripheral._gattHandle) {
      binding.centralDisconnect(this._handle, peripheral._gattHandle)
      peripheral._gattHandle = null
    }

    this._connected.delete(peripheral.id)
  }

  destroy() {
    if (this._destroyed) return

    if (this._scanning) {
      this._scanning = false
      binding.centralStopScan(this._handle)
      this._peripherals.clear()
    }

    for (const peripheral of this._connected.values()) {
      peripheral.destroy()
    }
    this._connected.clear()

    binding.centralDestroy(this._handle)

    this._destroyed = true
  }

  _throwIfDestroyed() {
    if (this._destroyed) throw errors.DESTROYED('Central is destroyed')
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: Central },
      state: this._state
    }
  }

  _onstatechange(state) {
    this._state = STATES[state] || 'off'
    this.emit('stateChange', this._state)
  }

  _ondiscover(id, name, rssi, scanRecordData) {
    const device = new Device({ address: id, name })
    const scanRecord = scanRecordData ? new ScanRecord(scanRecordData) : null
    const scanResult = new ScanResult({ device, rssi, scanRecord })

    let peripheral = this._peripherals.get(id)

    if (peripheral) {
      peripheral._scanResult = scanResult
      peripheral._device = device
    } else {
      peripheral = new Peripheral({ scanResult })
      this._peripherals.set(id, peripheral)
    }

    this.emit('discover', peripheral)
  }

  _onconnect(id) {
    const peripheral = this._connected.get(id)

    if (!peripheral) return

    peripheral._attach()

    this.emit('connect', peripheral)
  }

  _ondisconnect(id, error) {
    const peripheral = this._connected.get(id) || null

    if (peripheral && !peripheral._attached) return

    if (peripheral) peripheral._ondisconnect(error)

    this._connected.delete(id)

    if (error) {
      this.emit('error', errors.DISCONNECT(error, id))
      return
    }

    this.emit('disconnect', peripheral)
  }

  _onconnectfail(id, error) {
    this.emit('error', errors.CONNECTION_FAILED(error, id))
  }

  _onscanfail(errorCode) {
    this.emit('error', errors.SCAN_FAILED('Scan failed with error code ' + errorCode))
  }
}

exports.STATE_OFF = binding.STATE_OFF
exports.STATE_TURNING_ON = binding.STATE_TURNING_ON
exports.STATE_ON = binding.STATE_ON
exports.STATE_TURNING_OFF = binding.STATE_TURNING_OFF

exports.SCAN_MODE_OPPORTUNISTIC = binding.SCAN_MODE_OPPORTUNISTIC
exports.SCAN_MODE_LOW_POWER = binding.SCAN_MODE_LOW_POWER
exports.SCAN_MODE_BALANCED = binding.SCAN_MODE_BALANCED
exports.SCAN_MODE_LOW_LATENCY = binding.SCAN_MODE_LOW_LATENCY

exports.CALLBACK_TYPE_ALL_MATCHES = binding.CALLBACK_TYPE_ALL_MATCHES
exports.CALLBACK_TYPE_FIRST_MATCH = binding.CALLBACK_TYPE_FIRST_MATCH
exports.CALLBACK_TYPE_MATCH_LOST = binding.CALLBACK_TYPE_MATCH_LOST
