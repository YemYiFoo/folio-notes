import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app.js'
import { openDb } from '../server/db.js'

// Exercise real HTTP and SQLite, without touching the running app or its data.
async function start(t, file = ':memory:') {
  const db = openDb(file)
  let server
  let closed = false
  async function stop() {
    if (closed) return
    closed = true
    try {
      if (server?.listening) {
        await new Promise((resolve, reject) => {
          server.close(err => err ? reject(err) : resolve())
        })
      }
    } finally {
      db.close()
    }
  }
  t.after(stop)
  server = createApp(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api'

  async function request(method, path, status, body, type = 'application/json') {
    const res = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': type },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    })
    const text = await res.text()
    assert.equal(res.status, status, method + ' ' + path + ' returned ' + res.status + ' ' + text.slice(0, 140))
    if (status === 204) return assert.equal(text, '')
    assert.match(res.headers.get('content-type') ?? '', /^application\/json\b/i)
    const value = JSON.parse(text)
    if (status >= 400) {
      assert.equal(typeof value.error, 'string')
      assert.ok(value.error.trim())
      assert.equal('stack' in value, false)
    }
    return value
  }
  return { request, stop }
}

const sample = { title: '  Weekend  ', content: "  你好 👋\nO'Brien & <b>tea</b>\n  " }

test('health and an empty collection are JSON', async t => {
  const { request } = await start(t)
  assert.equal((await request('GET', '/health', 200)).ok, true)
  assert.deepEqual(await request('GET', '/notes', 200), [])
  await request('GET', '/unknown', 404)
})

test('create and read keep plain text and ignore client-owned metadata', async t => {
  const { request } = await start(t)
  const saved = await request('POST', '/notes', 201, { ...sample, id: 77, createdAt: 'wrong', updatedAt: 'wrong' })
  assert.ok(Number.isSafeInteger(saved.id) && saved.id > 0 && saved.id !== 77)
  assert.equal(saved.title, 'Weekend')
  assert.equal(saved.content, sample.content)
  for (const stamp of [saved.createdAt, saved.updatedAt]) {
    assert.equal(new Date(stamp).toISOString(), stamp)
  }
  assert.deepEqual(await request('GET', '/notes/' + saved.id, 200), saved)
  assert.deepEqual(await request('GET', '/notes', 200), [saved])
})

test('duplicate titles stay separate and the most recent edit sorts first', async t => {
  const { request } = await start(t)
  const a = await request('POST', '/notes', 201, sample)
  const b = await request('POST', '/notes', 201, sample)
  assert.notEqual(a.id, b.id)
  assert.deepEqual(await request('GET', '/notes', 200), [b, a])
  // Ensure a later clock tick even on systems with coarse timer resolution.
  await new Promise(resolve => setTimeout(resolve, 40))
  const edit = { title: 'Monday', content: 'New line\nSecond line' }
  const updated = await request('PUT', '/notes/' + a.id, 200, edit)
  assert.deepEqual(updated, { ...a, ...edit, updatedAt: updated.updatedAt })
  assert.ok(updated.updatedAt > b.updatedAt)
  assert.deepEqual(await request('GET', '/notes', 200), [updated, b])
})

test('invalid writes leave the saved note unchanged', async t => {
  const { request } = await start(t)
  const saved = await request('POST', '/notes', 201, sample)
  const bad = [{}, [], null, { title: 'Title' }, { content: 'Body' },
    { ...sample, title: ' \t' }, { ...sample, content: '\n  ' },
    { ...sample, title: 9 }, { ...sample, content: ['text'] },
    { ...sample, title: 't'.repeat(101) }, { ...sample, content: 'x'.repeat(10001) }]
  for (const input of bad) {
    await request('POST', '/notes', 400, input)
    await request('PUT', '/notes/' + saved.id, 400, input)
  }
  assert.deepEqual(await request('GET', '/notes', 200), [saved])
})

test('at-limit strings are accepted and request parsing errors stay JSON', async t => {
  const { request } = await start(t)
  const max = { title: 't'.repeat(100), content: 'x'.repeat(10000) }
  const saved = await request('POST', '/notes', 201, max)
  assert.equal(saved.content, max.content)
  await request('POST', '/notes', 400, '{"title":')
  await request('POST', '/notes', 415, 'plain text', 'text/plain')
  await request('POST', '/notes', 413, { ...sample, content: 'z'.repeat(140000) })
  assert.deepEqual(await request('GET', '/notes', 200), [saved])
})

test('invalid IDs and absent notes have different responses', async t => {
  const { request } = await start(t)
  for (const id of ['0', '01', '-1', '3abc', '1.5', '9007199254740992']) {
    await request('GET', '/notes/' + id, 400)
    await request('PUT', '/notes/' + id, 400, sample)
    await request('DELETE', '/notes/' + id, 400)
  }
  await request('GET', '/notes/42', 404)
  await request('PUT', '/notes/42', 404, sample)
  await request('DELETE', '/notes/42', 404)
  assert.deepEqual(await request('GET', '/notes', 200), [])
})

test('delete returns 204, removes only its target and cannot delete it twice', async t => {
  const { request } = await start(t)
  const a = await request('POST', '/notes', 201, sample)
  const b = await request('POST', '/notes', 201, sample)
  await request('DELETE', '/notes/' + a.id, 204)
  await request('GET', '/notes/' + a.id, 404)
  await request('DELETE', '/notes/' + a.id, 404)
  assert.deepEqual(await request('GET', '/notes', 200), [b])
  await request('DELETE', '/notes/' + b.id, 204)
  assert.deepEqual(await request('GET', '/notes', 200), [])
})

test('an edit survives closing and reopening the SQLite file', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-test-'))
  const file = join(dir, 'nested', 'notes.sqlite')
  let first, second
  try {
    first = await start(t, file)
    const note = await first.request('POST', '/notes', 201, sample)
    const path = '/notes/' + note.id
    const edited = await first.request('PUT', path, 200, { ...sample, content: 'Keep this' })
    await first.stop()
    second = await start(t, file)
    assert.deepEqual(await second.request('GET', path, 200), edited)
  } finally {
    await first?.stop()
    await second?.stop()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
})
