const test = require('brittle')
const Central = require('../lib/central')
const Server = require('../lib/server')
const { isCI, waitForOn } = require('./helpers')

const SETTLE = 500

test('central destroy while scan callbacks are in flight', { skip: isCI }, async (t) => {
  const central = new Central()
  central.on('error', () => {})

  if (!(await waitForOn(t, central))) {
    central.destroy()
    return
  }

  central.startScan()
  central.destroy()

  await new Promise((resolve) => setTimeout(resolve, SETTLE))

  t.pass('survived destroy with queued callbacks')
})

test('server destroy while channel publish is in flight', { skip: isCI }, async (t) => {
  const server = new Server()
  server.on('error', () => {})

  if (!(await waitForOn(t, server))) {
    server.destroy()
    return
  }

  server.publishChannel()
  server.destroy()

  await new Promise((resolve) => setTimeout(resolve, SETTLE))

  t.pass('survived destroy with queued callbacks')
})

test('runtime tears down with live handles', { skip: isCI }, async (t) => {
  const central = new Central()
  central.on('error', () => {})

  const server = new Server()
  server.on('error', () => {})

  if (!(await waitForOn(t, central))) return

  central.startScan()
  server.publishChannel()

  await new Promise((resolve) => setTimeout(resolve, SETTLE))

  t.pass('left central and server to the runtime')
})
