const { checkArray, checkBoolean, checkRecord, checkUuid } = require('./check')

module.exports = class Service {
  constructor(uuid, characteristics, opts = {}) {
    checkUuid(uuid, 'uuid')

    if (characteristics !== null && characteristics !== undefined) {
      checkArray(characteristics, 'characteristics')
    }

    checkRecord(opts, 'opts')

    const { primary } = opts
    if (primary !== undefined) checkBoolean(primary, 'primary')

    this._uuid = uuid
    this._characteristics = characteristics || []
    this._primary = primary !== false
    this._handle = null
  }

  get uuid() {
    return this._uuid
  }

  get characteristics() {
    return this._characteristics
  }

  get primary() {
    return this._primary
  }

  [Symbol.for('bare.inspect')]() {
    return {
      __proto__: { constructor: Service },
      uuid: this._uuid
    }
  }
}
