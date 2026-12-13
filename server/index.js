import { resolve } from 'node:path'
import { openDb } from './db.js'
import { createApp } from './app.js'

const port = process.env.PORT ?? '3000'
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error('PORT must be a whole number from 1 to 65535.')
}

const file = process.env.DB_PATH || resolve(import.meta.dirname, '../data/notes.sqlite')
const db = openDb(file)
const server = createApp(db).listen(Number(port), '0.0.0.0', () => {
  console.log('Folio listening on port ' + port)
})

function shutdown() {
  server.close(() => db.close())
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
