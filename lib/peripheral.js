const EventEmitter = require('bare-events')
const binding = require('../binding')
const Service = require('./service')
const Characteristic = require('./characteristic')
const L2CAPChannel = require('./channel')
const errors = require('./errors')
const { checkBoolean, checkBytes, checkInteger, checkRecord } = require('./check')

module.exports = exports = class Peripheral extends EventEmitter {
  constructor(opts = {}) {
    super()

    checkRecord(opts, 'opts')

    this._scanResult = opts.scanResult || null
    this._device = opts.device || (this._scanResult && this._scanResult.device) || null

    if (!this._device) throw new Error('Peripheral needs a device or a scanResult')

    this._destroyed = false
    this._services = new Map()
    this._characteristics = new Map()
    this._characteristicsByHandle = new Map()
    this._gattHandle = null
    this._handle = null
    this._attached = false
    this._central = null
  }

  get scanResult() {
    return this._scanResult
  }

  get id() {
    return this._device.address
  }

  get name() {
    if (this._device.name) return this._device.name
    if (this._handle === null) return null

    return binding.peripheralName(this._handle) ?? null
  }

  get rssi() {
    return this._scanResult ? this._scanResult.rssi : null
  }

  get connected() {
    return this._attached
  }

  get connecting() {
    return this._gattHandle !== null && !this._attached
  }

  get serviceData() {
    const scanRecord = this._scanResult ? this._scanResult.scanRecord : null
    return scanRecord ? scanRecord.serviceData : null
  }

  get serviceUUIDs() {
    const scanRecord = this._scanResult ? this._scanResult.scanRecord : null
    return scanRecord ? scanRecord.serviceUUIDs : []
  }

  _attach() {
    this._attached = true
    this._handle = binding.peripheralInit(
      this._gattHandle,
      this,
      this._onservicesdiscover,
      this._oncharacteristicsdiscover,
      this._onread,
      this._onwrite,
      this._onnotify,
      this._onnotifystate,
      this._onchannelopen,
      this._onmtuchanged
    )
  }

  _throwIfDestroyed() {
    if (this._handle === null) throw errors.NOT_CONNECTED('Peripheral is not connected')
  }

  discoverServices() {
    this._throwIfDestroyed()

    return binding.peripheralDiscoverServices(this._handle)
  }

  discoverCharacteristics(service) {
    this._throwIfDestroyed()

    binding.peripheralDiscoverCharacteristics(this._handle, service._handle)
  }

  read(characteristic) {
    this._throwIfDestroyed()

    return binding.peripheralRead(this._handle, characteristic._handle)
  }

  write(characteristic, data, withResponse) {
    checkBytes(data, 'data')

    if (withResponse !== undefined) checkBoolean(withResponse, 'withResponse')

    this._throwIfDestroyed()

    if (withResponse === undefined) withResponse = true
    return binding.peripheralWrite(this._handle, characteristic._handle, data, withResponse)
  }

  subscribe(characteristic) {
    this._throwIfDestroyed()

    return binding.peripheralSubscribe(this._handle, characteristic._handle)
  }

  unsubscribe(characteristic) {
    this._throwIfDestroyed()

    return binding.peripheralUnsubscribe(this._handle, characteristic._handle)
  }

  openL2CAPChannel(psm) {
    checkInteger(psm, 0, 0xffff, 'psm')

    this._throwIfDestroyed()

    binding.peripheralOpenL2CAPChannel(this._handle, psm)
  }

  requestMtu(mtu) {
    checkInteger(mtu, 23, 517, 'mtu')

    this._throwIfDestroyed()

    return binding.peripheralRequestMtu(this._handle, mtu)
  }

  destroy() {
    if (this._destroyed) return
    this._destroyed = true

    this._attached = false

    if (this._central) this._central.disconnect(this)

    if (this._handle) {
      binding.peripheralDestroy(this._handle)
      this._handle = null
    }

    this._gattHandle = null
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: Peripheral },
      id: this.id,
      name: this.name,
      serviceData: this.serviceData
    }
  }

  _onservicesdiscover(count, error) {
    if (error) {
      this.emit('error', errors.DISCOVER_FAILED(error))
      return
    }

    const services = []

    for (let i = 0; i < count; i++) {
      const handle = binding.peripheralServiceAtIndex(this._handle, i)
      const serviceKey = binding.serviceKey(handle)
      const uuid = binding.serviceUuid(handle)
      let service = this._services.get(serviceKey)

      if (!service) {
        service = new Service(uuid)
        service._handle = handle
        service._key = serviceKey
        this._services.set(serviceKey, service)
      } else {
        service._handle = handle
      }

      services.push(service)
    }

    this.emit('servicesDiscover', services)
  }

  _oncharacteristicsdiscover(serviceHandle, count, error) {
    const serviceKey = serviceHandle ? binding.serviceKey(serviceHandle) : null
    const service = serviceKey === null ? null : this._services.get(serviceKey) || null

    if (error) {
      this.emit('error', errors.DISCOVER_FAILED(error))
      return
    }

    const characteristics = []

    for (let i = 0; i < count; i++) {
      const handle = binding.serviceCharacteristicAtIndex(serviceHandle, i)
      const handleKey = binding.characteristicKey(handle)
      const characteristicKey = serviceKey + ':' + handleKey
      const uuid = binding.characteristicUuid(handle)
      const properties = binding.characteristicProperties(handle)
      let characteristic = this._characteristics.get(characteristicKey)

      if (!characteristic) {
        characteristic = new Characteristic(uuid)
        characteristic._handle = handle
        characteristic._properties = properties
        characteristic._key = characteristicKey
        characteristic._serviceKey = serviceKey
        characteristic._handleKey = handleKey
        this._characteristics.set(characteristicKey, characteristic)
      } else {
        characteristic._handle = handle
        characteristic._properties = properties
      }

      this._characteristicsByHandle.set(handleKey, characteristic)

      characteristics.push(characteristic)
    }

    if (service) {
      service._characteristics = characteristics
    }

    this.emit('characteristicsDiscover', service, characteristics)
  }

  _onread(charHandle, uuid, data, error) {
    if (error) {
      this.emit('error', errors.READ_FAILED(error))
      return
    }

    const characteristic = this._characteristic(charHandle)
    if (!characteristic) return

    this.emit('read', characteristic, data)
  }

  _onwrite(charHandle, uuid, error) {
    if (error) {
      this.emit('error', errors.WRITE_FAILED(error))
      return
    }

    const characteristic = this._characteristic(charHandle)
    if (!characteristic) return

    this.emit('write', characteristic)
  }

  _onnotify(uuid, data, error) {
    if (error) {
      this.emit('error', errors.NOTIFY_FAILED(error))
      return
    }

    const characteristic = this._characteristicsByHandle.get(uuid)
    if (!characteristic) return

    this.emit('notify', characteristic, data)
  }

  _onnotifystate(charHandle, uuid, isNotifying, error) {
    if (error) {
      this.emit('error', errors.NOTIFY_STATE_FAILED(error))
      return
    }

    const characteristic = this._characteristic(charHandle)
    if (!characteristic) return

    this.emit('notifyState', characteristic, isNotifying)
  }

  _characteristic(charHandle) {
    if (!charHandle) return null
    return this._characteristicsByHandle.get(binding.characteristicKey(charHandle)) || null
  }

  _ondisconnect(error) {
    this._attached = false

    if (this._handle) {
      binding.peripheralDestroy(this._handle)
      this._handle = null
    }

    this._services.clear()
    this._characteristics.clear()
    this._characteristicsByHandle.clear()

    if (error) {
      this.emit('error', errors.DISCONNECT(error))
      return
    }

    this.emit('disconnect')
  }

  _onchannelopen(channelHandle, error) {
    if (error || !channelHandle) {
      this.emit('error', errors.CHANNEL_FAILED(error || 'Channel open failed'))
      return
    }

    const channel = new L2CAPChannel(channelHandle)
    this.emit('channelOpen', channel)
  }

  _onmtuchanged(mtu, error) {
    if (error) {
      this.emit('error', errors.MTU_CHANGE_FAILED(error))
      return
    }

    this.emit('mtuChanged', mtu)
  }
}

exports.PROPERTY_READ = binding.PROPERTY_READ
exports.PROPERTY_WRITE_WITHOUT_RESPONSE = binding.PROPERTY_WRITE_WITHOUT_RESPONSE
exports.PROPERTY_WRITE = binding.PROPERTY_WRITE
exports.PROPERTY_NOTIFY = binding.PROPERTY_NOTIFY
exports.PROPERTY_INDICATE = binding.PROPERTY_INDICATE
