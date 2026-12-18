// java.util.UUID.fromString only accepts the full 128-bit hyphenated form.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

exports.checkBoolean = function checkBoolean(value, name) {
  if (typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`)
}

exports.checkRecord = function checkRecord(value, name) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${name} must be an object`)
  }
}

exports.checkArray = function checkArray(value, name) {
  if (!Array.isArray(value)) throw new TypeError(`${name} must be an array`)
}

exports.checkInteger = function checkInteger(value, min, max, name) {
  if (!Number.isInteger(value)) throw new TypeError(`${name} must be an integer`)
  if (value < min || value > max) throw new RangeError(`${name} must be from ${min} to ${max}`)
}

exports.checkString = function checkString(value, name) {
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
}

exports.checkUuid = function checkUuid(value, name) {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new TypeError(`${name} must be a 128-bit UUID string`)
  }
}

exports.checkBytes = function checkBytes(value, name) {
  if (!(value instanceof Uint8Array)) throw new TypeError(`${name} must be a Uint8Array`)
}
