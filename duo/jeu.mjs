import { randomInt, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('./index.html', import.meta.url))
export function creerPartie(readyAt = Date.now()) {
  const players = new Map()
  const room = randomUUID().slice(0, 8).toUpperCase()
  let round = 0,
    seq = [],
    input = [],
    mistakes = 0,
    version = 0
  function next() {
    seq = Array.from({ length: 4 }, () => randomInt(4))
    input = []
    version++
  }
  next()
  function clean() {
    for (const [key, p] of players) if (Date.now() - p.last > 30000) players.delete(key)
  }
  return function jouer(req, res, path) {
    function send(status, data) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(data))
    }
    if (Date.now() < readyAt) return send(503, { message: 'Salle en préparation' })
    if (req.method === 'GET' && path === '/health') return send(200, { pret: true, salle: room })
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      return res.end(page)
    }
    if (path === '/favicon.ico') {
      res.writeHead(204)
      return res.end()
    }
    if (req.method !== 'POST' || req.headers['x-duo'] !== '1')
      return send(404, { message: 'Opération inconnue' })
    clean()
    let key = req.headers['x-player'],
      p = players.get(key)
    if (path === '/join' && !p) {
      if (players.size === 2)
        return send(409, { message: 'Salle complète. Une place se libère après 30 s sans activité.' })
      key = randomUUID()
      p = { id: [...players.values()].some((q) => q.id === 0) ? 1 : 0 }
      players.set(key, p)
    }
    if (!p) return send(401, { message: 'Connexion à renouveler' })
    p.last = Date.now()
    const keypress = path.match(/^\/press\/([0-3])\/(\d+)$/)
    if (
      keypress &&
      players.size === 2 &&
      round < 5 &&
      p.id !== round % 2 &&
      Number(keypress[2]) === version
    ) {
      const value = Number(keypress[1])
      if (value !== seq[input.length]) {
        mistakes++
        input = []
        version++
      } else {
        input.push(value)
        version++
        if (input.length === 4) {
          round++
          next()
        }
      }
    }
    if (path === '/restart' && round === 5) {
      round = 0
      mistakes = 0
      next()
    }
    if (path === '/leave') {
      players.delete(key)
      return send(200, {})
    }
    return send(200, {
      key,
      room,
      player: p.id,
      count: players.size,
      round,
      version,
      mistakes,
      input,
      seq: p.id === round % 2 ? seq : null,
    })
  }
}
