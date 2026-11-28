// Second Brain web — sync core. Same file format, encryption and three-way merge as the Android app (Sync.kt).
// Everything runs in your browser; the only server it talks to is api.github.com, with your own token.

const te = new TextEncoder(), td = new TextDecoder();
export const FILE = 'secondbrain.enc.json';
export const ITER = 120000;

// ---------- base64 ----------
export function b64(bytes) {
  let s = ''; const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s) {
  const bin = atob(s.replace(/\s/g, '')); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------- gzip ----------
async function pipe(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(r).arrayBuffer());
}
const gzip = (bytes) => pipe(bytes, new CompressionStream('gzip'));
const gunzip = (bytes) => pipe(bytes, new DecompressionStream('gzip'));

// ---------- keys (PBKDF2-SHA256 → AES-256-GCM), cached per passphrase + salt ----------
const keyCache = new Map();
export async function deriveKey(pass, salt, iter = ITER) {
  const id = pass + '|' + b64(salt) + '|' + iter;
  if (keyCache.has(id)) return keyCache.get(id);
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache.set(id, key);
  return key;
}

export class WrongPassphrase extends Error { constructor() { super('Wrong passphrase — use the same one as on your phone'); } }

/** The synced file: {"app":"secondbrain","v":1,...,"salt","iv","data"} — gzip inside AES-GCM. */
export async function encryptDoc(plain, pass, salt) {
  salt = salt || crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, await gzip(te.encode(plain)));
  return JSON.stringify({ app: 'secondbrain', v: 1, alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: ITER, zip: 'gzip',
    salt: b64(salt), iv: b64(iv), data: b64(data) });
}

export async function decryptDoc(fileText, pass) {
  const o = JSON.parse(fileText);
  if (o.app !== 'secondbrain') throw new Error("The repo file isn't Second Brain data");
  const key = await deriveKey(pass, unb64(o.salt), o.iter || ITER);
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv), tagLength: 128 }, key, unb64(o.data)); }
  catch (e) { throw new WrongPassphrase(); }
  return td.decode(await gunzip(new Uint8Array(plain)));
}
export const saltOf = (fileText) => { try { return unb64(JSON.parse(fileText).salt); } catch { return null; } };

// ---------- small secrets kept in this browser, locked with the passphrase ----------
export async function seal(text, pass, salt) {
  const key = await deriveKey(pass, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(text));
  return b64(iv) + '.' + b64(data);
}
export async function unseal(sealed, pass, salt) {
  const [iv, data] = sealed.split('.');
  const key = await deriveKey(pass, salt);
  try { return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(data))); }
  catch { throw new WrongPassphrase(); }
}

// ---------- GitHub ----------
export class SyncError extends Error { constructor(msg, tokenProblem = false) { super(msg); this.tokenProblem = tokenProblem; } }
export class Conflict extends Error {}

export function repoOf(input) {
  const s = (input || '').trim().replace(/\/+$/, '').replace(/\.git$/, '');
  const m = s.match(/(?:github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

export class GitHubRemote {
  constructor(token, repo) { this.token = token; this.repo = repo; }
  async call(method, path, body) {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${this.repo}${path}`, {
        method, cache: 'no-store',
        headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new SyncError('No connection to GitHub — will try again'); }
    const text = await r.text();
    return { code: r.status, json: text ? (() => { try { return JSON.parse(text); } catch { return {}; } })() : {} };
  }
  async get() {
    const { code, json } = await this.call('GET', `/contents/${FILE}`);
    if (code === 200) {
      let content = (json.content || '').replace(/\n/g, '');
      if (!content) content = ((await this.call('GET', `/git/blobs/${json.sha}`)).json.content || '').replace(/\n/g, '');
      return { text: td.decode(unb64(content)), version: json.sha };
    }
    if (code === 404) {
      const repo = await this.call('GET', '');
      if (repo.code === 200) return null;
      throw new SyncError(`Can't see the repo “${this.repo}”. Check the name, and that the token was given access to it.`, true);
    }
    if (code === 401) throw new SyncError('Your GitHub token has expired or was revoked. Regenerate it on GitHub and paste the new one.', true);
    if (code === 403) throw new SyncError('GitHub refused access — the token needs Contents: Read and write on this repo.', true);
    throw new SyncError(`GitHub error ${code} — will try again`);
  }
  async put(text, version) {
    const body = { message: `Second Brain sync (web) · ${new Date().toISOString().slice(0, 19)}`, content: b64(te.encode(text)) };
    if (version) body.sha = version;
    const { code, json } = await this.call('PUT', `/contents/${FILE}`, body);
    if (code === 200 || code === 201) return json.content.sha;
    if (code === 409 || code === 422) throw new Conflict();
    if (code === 401) throw new SyncError('Your GitHub token has expired or was revoked. Regenerate it on GitHub and paste the new one.', true);
    if (code === 403 || code === 404) throw new SyncError('The token can read but not write — give it Contents: Read and write.', true);
    throw new SyncError(`GitHub error ${code} — will try again`);
  }
}

// ---------- three-way merge (mirror of JsonMerge in Sync.kt) ----------
const MISSING = Symbol('missing');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function canon(v) {
  if (v === undefined || v === null || v === MISSING) return 'null';
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return JSON.stringify(v);
}
export const same = (a, b) => canon(a) === canon(b);
const idOf = (v) => (isObj(v) && v.id !== undefined && v.id !== null ? canon(v.id) : null);

export function merge(base, local, remote) {
  const b = base === undefined ? MISSING : base, l = local === undefined ? MISSING : local, r = remote === undefined ? MISSING : remote;
  if (same(l, r)) return local;
  if (same(l, b)) return remote;
  if (same(r, b)) return local;
  if (isObj(l) && isObj(r)) {
    const bo = isObj(b) ? b : null, out = {};
    for (const k of [...new Set([...Object.keys(r), ...Object.keys(l)])]) {
      const m = merge(bo && k in bo ? bo[k] : undefined, k in l ? l[k] : undefined, k in r ? r[k] : undefined);
      if (m !== undefined && m !== MISSING) out[k] = m;
    }
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) return mergeArrays(Array.isArray(b) ? b : null, l, r);
  return local;
}

function mergeArrays(base, local, remote) {
  const bl = base || [], all = [...bl, ...local, ...remote];
  if (all.length && all.every((x) => idOf(x) !== null)) {
    const bm = new Map(bl.map((x) => [idOf(x), x])), lm = new Map(local.map((x) => [idOf(x), x])), rm = new Map(remote.map((x) => [idOf(x), x]));
    const out = [];
    for (const id of [...new Set([...remote.map(idOf), ...local.map(idOf)])]) {
      const bv = bm.get(id), lv = lm.get(id), rv = rm.get(id);
      let v;
      if (lv === undefined && rv === undefined) v = undefined;
      else if (lv === undefined) v = bv === undefined ? rv : same(rv, bv) ? undefined : rv;
      else if (rv === undefined) v = bv === undefined ? lv : same(lv, bv) ? undefined : lv;
      else v = merge(bv, lv, rv);
      if (v !== undefined) out.push(v);
    }
    return out;
  }
  const bc = new Set(bl.map(canon)), lc = new Set(local.map(canon)), seen = new Set(), res = [];
  for (const v of remote) { const c = canon(v); if ((lc.has(c) || !bc.has(c)) && !seen.has(c)) { seen.add(c); res.push(v); } }
  for (const v of local) { const c = canon(v); if (!bc.has(c) && !seen.has(c)) { seen.add(c); res.push(v); } }
  const tKey = ['t', 'time', 's'].find((k) => res.length && res.every((x) => isObj(x) && typeof x[k] === 'number'));
  return tKey ? res.map((x, i) => [x, i]).sort((a, b) => a[0][tKey] - b[0][tKey] || a[1] - b[1]).map((p) => p[0]) : res;
}

export function mergeDocs(base, local, remote) { return merge(base, local, remote); }

/** Pull, merge, push. Docs are plain objects. Returns {merged, pushed, changedHere}. */
export async function runSync(remote, pass, local, base, preferRemote = false) {
  for (let i = 0; i < 4; i++) {
    const got = await remote.get();
    const remoteDoc = got ? JSON.parse(await decryptDoc(got.text, pass)) : null;
    const merged = !remoteDoc ? local : preferRemote ? remoteDoc : mergeDocs(base, local, remoteDoc);
    const changedHere = !same(merged, local);
    if (remoteDoc && same(merged, remoteDoc)) return { merged, pushed: false, changedHere };
    try {
      await remote.put(await encryptDoc(JSON.stringify(merged), pass, got ? saltOf(got.text) : null), got ? got.version : null);
      return { merged, pushed: true, changedHere };
    } catch (e) { if (!(e instanceof Conflict)) throw e; }
  }
  throw new SyncError('Too many changes at once from other devices — will try again shortly');
}
