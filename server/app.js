import express from 'express'
import { resolve } from 'node:path'
import { validateNote } from './validation.js'

export function createApp(db, serveFiles = true) {
  const app = express()
  const fields = 'id, title, content, created_at AS createdAt, updated_at AS updatedAt'
  const list = db.prepare(`SELECT ${fields} FROM notes ORDER BY updated_at DESC, id DESC`)
  const read = db.prepare(`SELECT ${fields} FROM notes WHERE id = ?`)
  const insert = db.prepare(`INSERT INTO notes (title, content, created_at, updated_at)
    VALUES (?, ?, ?, ?) RETURNING ${fields}`)
  const update = db.prepare(`UPDATE notes SET title = ?, content = ?, updated_at = ?
    WHERE id = ? RETURNING ${fields}`)
  const remove = db.prepare('DELETE FROM notes WHERE id = ?')
  const missing = (res) => res.status(404).json({ error: 'This note no longer exists.' })

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.param('id', (req, res, next, id) => {
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      return res.status(400).json({ error: 'Use a positive whole-number note ID.' })
    }
    next()
  })
  app.get('/api/health', async (req, res) => {
    await db.prepare('SELECT id FROM notes LIMIT 1').get()
    res.json({ ok: true })
  })
  app.get('/api/notes', async (req, res) => res.json(await list.all()))
  app.get('/api/notes/:id', async (req, res) => {
    const note = await read.get(req.params.id)
    return note ? res.json(note) : missing(res)
  })

  function requireJson(req, res, next) {
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Send this note as application/json.' })
    }
    next()
  }
  function validate(req, res, next) {
    const [error] = Object.values(validateNote(req.body))
    if (error) return res.status(400).json({ error })
    next()
  }
  const parseNote = [requireJson, express.json({ limit: '128kb' }), validate]
  app.post('/api/notes', parseNote, async (req, res) => {
    const now = new Date().toISOString()
    const note = await insert.get(req.body.title.trim(), req.body.content, now, now)
    res.location('/api/notes/' + note.id).status(201).json(note)
  })
  app.put('/api/notes/:id', parseNote, async (req, res) => {
    const now = new Date().toISOString()
    const note = await update.get(req.body.title.trim(), req.body.content, now, req.params.id)
    return note ? res.json(note) : missing(res)
  })
  app.delete('/api/notes/:id', async (req, res) => {
    if (!(await remove.run(req.params.id)).changes) return missing(res)
    res.status(204).end()
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }))
  if (serveFiles) app.use(express.static(resolve(import.meta.dirname, '../dist')))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    const messages = {
      400: 'The request could not be read.',
      413: 'The request is too large.',
      415: 'Unsupported request encoding.'
    }
    const status = Object.hasOwn(messages, err.status) ? err.status : 500
    res.status(status).json({ error: messages[status] || 'The server could not complete the request.' })
  })
  return app
}
