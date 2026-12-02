const { checkBoolean, checkBytes, checkInteger, checkRecord, checkUuid } = require('./check')

module.exports = exports = class Characteristic {
  constructor(uuid, opts = {}) {
    checkUuid(uuid, 'uuid')
    checkRecord(opts, 'opts')

    const { permissions, value, read, write, writeWithoutResponse, notify, indicate } = opts

    if (permissions !== undefined) checkInteger(permissions, 0, 0xf, 'permissions')
    if (value !== null && value !== undefined) checkBytes(value, 'value')
    if (read !== undefined) checkBoolean(read, 'read')
    if (write !== undefined) checkBoolean(write, 'write')
    if (writeWithoutResponse !== undefined) {
      checkBoolean(writeWithoutResponse, 'writeWithoutResponse')
    }
    if (notify !== undefined) checkBoolean(notify, 'notify')
    if (indicate !== undefined) checkBoolean(indicate, 'indicate')

    this._uuid = uuid
    this._properties = 0
    this._permissions = permissions === undefined ? null : permissions
    this._handle = null
    this._value = value || null

    if (read) this._properties |= Characteristic.PROPERTY_READ
    if (write) this._properties |= Characteristic.PROPERTY_WRITE
    if (writeWithoutResponse) {
      this._properties |= Characteristic.PROPERTY_WRITE_WITHOUT_RESPONSE
    }
    if (notify) this._properties |= Characteristic.PROPERTY_NOTIFY
    if (indicate) this._properties |= Characteristic.PROPERTY_INDICATE
  }

  get uuid() {
    return this._uuid
  }

  get properties() {
    return this._properties
  }

  get permissions() {
    return this._permissions
  }

  get value() {
    return this._value
  }

  set value(val) {
    if (this._handle !== null) {
      throw new Error('Cannot set the value of a discovered characteristic')
    }

    if (val !== null && val !== undefined) checkBytes(val, 'value')

    this._value = val
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: Characteristic },
      uuid: this._uuid
    }
  }
}

exports.PROPERTY_READ = 0x02
exports.PROPERTY_WRITE_WITHOUT_RESPONSE = 0x04
exports.PROPERTY_WRITE = 0x08
exports.PROPERTY_NOTIFY = 0x10
exports.PROPERTY_INDICATE = 0x20
