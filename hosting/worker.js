import { httpServerHandler } from 'cloudflare:node'
import { env } from 'cloudflare:workers'
import { createApp } from '../server/app.js'
import { assets } from './assets.js'

// D1 runs SQLite remotely. Adapt its result format to the local database methods.
const db = {
  prepare(sql) {
    const statement = () => env.DB.prepare(sql)
    return {
      async all() { return (await statement().all()).results },
      get(...args) { return args.length ? statement().bind(...args).first() : statement().first() },
      async run(...args) { return (await statement().bind(...args).run()).meta }
    }
  }
}

createApp(db, false).listen(3000)
const api = httpServerHandler({ port: 3000 })

export default {
  fetch(request, env, ctx) {
    const path = new URL(request.url).pathname
    if (Object.hasOwn(assets, path) && ['GET', 'HEAD'].includes(request.method)) {
      const [type, body] = assets[path]
      return new Response(request.method === 'HEAD' ? null : body, {
        headers: { 'Content-Type': type + '; charset=utf-8' }
      })
    }
    return api.fetch(request, env, ctx)
  }
}
