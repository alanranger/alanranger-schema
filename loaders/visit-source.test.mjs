import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('./visit-source.js', import.meta.url), 'utf8')

function load(search, opts) {
  const store = Object.assign({}, opts.stored || {})
  const cookies = opts.cookies || ''
  const sandbox = {
    window: {},
    location: { search, pathname: opts.path || '/workshops/lake-district', href: 'https://www.alanranger.com/' },
    document: {
      cookie: cookies,
      documentElement: { classList: { contains() { return false }, add() {}, remove() {} } },
      addEventListener() {},
      querySelector() { return null; },
      createElement() { return { style: {} }; },
      getElementsByTagName() { return [{ appendChild() {} }]; },
      head: { appendChild() {} }
    },
    localStorage: {
      getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null },
      setItem(key, value) { store[key] = String(value) }
    },
    sessionStorage: { getItem() { return null }, setItem() {} },
    URLSearchParams,
    setInterval() { return 0 },
    setTimeout() { return 0 },
    fetch() { return Promise.resolve({ ok: false, text() { return Promise.resolve('') }, json() { return Promise.resolve({}) } }) },
    Promise, Date, JSON, Object, String, Array, Math, Error, parseInt, isNaN, encodeURIComponent, decodeURIComponent, TextEncoder,
    console
  }
  sandbox.window = sandbox
  sandbox.globalThis = sandbox
  vm.runInNewContext(source, sandbox, { filename: 'visit-source.js' })
  const raw = store.arp_signup_source_v1
  return { stored: raw ? JSON.parse(raw) : null, cookie: sandbox.document.cookie }
}

const campaign = 'ar_lake_jan_48h_20261129'
const consent = 'ss_performanceCookiesAllowed=true'

const paid = load('?utm_source=chatgpt&utm_medium=paid&utm_campaign=' + campaign, { cookies: consent })
assert.equal(paid.stored.src, 'chatgpt-ads', 'paid medium is an ad visit')
assert.equal(paid.stored.utm_campaign, campaign)

const cpc = load('?utm_source=chatgpt&utm_medium=cpc&utm_campaign=coventry', { cookies: consent })
assert.equal(cpc.stored.src, 'chatgpt-ads', 'cpc medium is an ad visit')

const mixed = load('?utm_source=chatgpt&utm_medium=Paid&utm_campaign=' + campaign, { cookies: consent })
assert.equal(mixed.stored.src, 'chatgpt-ads', 'mixed-case paid medium is an ad visit')

const declined = load('?utm_source=chatgpt&utm_medium=paid&utm_campaign=' + campaign, { cookies: '' })
assert.equal(declined.stored, null, 'decline stores nothing')

const organicThenAd = load('?utm_source=chatgpt&utm_medium=paid&utm_campaign=' + campaign, {
  cookies: consent,
  stored: {
    arp_signup_source_v1: JSON.stringify({
      src: 'chatgpt', utm_source: 'chatgpt', utm_medium: null, utm_campaign: null,
      utm_content: null, landing_path: '/blog', at: '2026-11-01T00:00:00.000Z'
    })
  }
})
assert.equal(organicThenAd.stored.src, 'chatgpt-ads', 'a later ad replaces an organic visit')
assert.equal(organicThenAd.stored.previous.src, 'chatgpt')
assert.equal(organicThenAd.stored.previous.at, '2026-11-01T00:00:00.000Z')

const adThenOrganic = load('?utm_source=chatgpt&utm_medium=organic', {
  cookies: consent,
  stored: {
    arp_signup_source_v1: JSON.stringify({
      src: 'chatgpt-ads', utm_source: 'chatgpt', utm_medium: 'cpc', utm_campaign: 'coventry',
      utm_content: null, landing_path: '/coventry', at: '2026-11-20T00:00:00.000Z'
    })
  }
})
assert.equal(adThenOrganic.stored.src, 'chatgpt-ads', 'a later organic visit does not replace an ad')
assert.equal(adThenOrganic.stored.utm_campaign, 'coventry')
assert.equal(adThenOrganic.stored.previous, undefined)

console.log('visit-source tests: OK')
