// Renders dark_mode.svg: an ASCII portrait (portrait.txt) beside a neofetch-style
// info card (neofetch.json) plus live GitHub stats.
//   node render.mjs                     -> fetches real stats from the GitHub API
//   node render.mjs sample-stats.json   -> offline preview with made-up numbers
import {readFileSync, writeFileSync} from 'node:fs'

const read = p => readFileSync(p, 'utf8')
const cfg = JSON.parse(read('neofetch.json'))
const username = cfg.username
const headers = {'User-Agent': username, Accept: 'application/vnd.github+json'}
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN

async function api(path) {
  const res = await fetch('https://api.github.com' + path, {headers})
  if (!res.ok) throw Error('GitHub HTTP ' + res.status + ' for ' + path)
  return res.json()
}

async function stats() {
  const user = await api('/users/' + username)
  let stars = 0
  for (let page = 1; ; page++) {
    const list = await api('/users/' + username + '/repos?per_page=100&page=' + page)
    stars += list.reduce((s, r) => s + r.stargazers_count, 0)
    if (list.length < 100) break
  }
  // Actual count of public commits authored by this account (not an estimate)
  const commits = (await api('/search/commits?q=author:' + username + '&per_page=1')).total_count

  const start = new Date(user.created_at), now = new Date()
  let m = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth()
  if (now.getUTCDate() < start.getUTCDate()) m--
  const mark = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, start.getUTCDate()))
  const days = Math.floor((now - mark) / 86400000)
  const uptime = Math.floor(m / 12) + ' years, ' + (m % 12) + ' months, ' + days + ' days'
  return {repos: user.public_repos, followers: user.followers, stars, commits, uptime}
}

const data = process.argv[2] ? JSON.parse(read(process.argv[2])) : await stats()
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Catppuccin Mocha colours
const C = {base: '#1e1e2e', text: '#cdd6f4', muted: '#585b70', key: '#cba6f7', value: '#a6e3a1'}
const W = 985, CW = 9.35            // card width; approx. width of one 15.5px mono character
const L = 390, R = 966              // left/right edges of the info column

const body = []
const label = (x, y, s, c = C.text, anchor = 'start') =>
  body.push(`<text x="${x}" y="${y}" fill="${c}" text-anchor="${anchor}">${esc(s)}</text>`)

let y = 31
function title(t) {
  label(L, y, t)
  body.push(`<path d="M${(L + 12 + t.length * CW).toFixed(1)} ${y - 5}H${R}" stroke="${C.muted}"/>`)
  y += 20
}
function field(k, v, x = L, end = R) {
  v = String(v)
  const a = x + 30 + k.length * CW, b = end - v.length * CW - 9
  if (b - a < 10) throw Error(`"${k}: ${v}" is too long for the card, shorten it`)
  label(x, y, '·', C.muted)
  label(x + 17, y, k + ':', C.key)
  label(end, y, v, C.value, 'end')
  body.push(`<path d="M${a.toFixed(1)} ${y - 3}H${b.toFixed(1)}" stroke="${C.muted}" stroke-width="2" stroke-dasharray="2 7"/>`)
}

for (const section of cfg.sections) {
  if (section.title) title(section.title)
  for (const f of section.fields) { field(f.key, f.value.replace('{{uptime}}', data.uptime)); y += 20 }
  y += 20
}
title('- GitHub Stats')
field('Repos', data.repos, L, 685); field('Stars', data.stars, 708); y += 20
field('Commits', data.commits, L, 685); field('Followers', data.followers, 708)

// Card height grows with the content; the portrait is centred vertically
const portrait = read('portrait.txt').replace(/\n+$/, '').split('\n')
const PX = 3.14, PY = 6.56
const H = Math.ceil(Math.max(y + 22, portrait.length * PY + 36))
const top = (H - portrait.length * PY) / 2 + 5
// Denser characters are drawn brighter, so the face reads at small sizes
const RAMP = " .'`^,:;-~+=*xoaX#%&@"
const art = []
portrait.forEach((line, i) => Array.from(line).forEach((ch, j) => {
  if (ch === ' ') return
  const k = RAMP.indexOf(ch), op = k < 0 ? 1 : (0.3 + 0.7 * k / (RAMP.length - 1)).toFixed(2)
  art.push(`<text x="${(14 + j * PX).toFixed(2)}" y="${(top + i * PY).toFixed(2)}" fill-opacity="${op}">${esc(ch)}</text>`)
}))

const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans Mono,Menlo,Consolas,monospace" font-size="15.5" fill="${C.text}">`,
  `<rect width="${W}" height="${H}" rx="15" fill="${C.base}"/>`,
  `<g font-size="5.22" fill="${C.text}" xml:space="preserve">`, ...art, '</g>',
  ...body, '</svg>', ''
]
writeFileSync('dark_mode.svg', svg.join('\n'))
console.log('Wrote dark_mode.svg (' + W + 'x' + H + ')')
