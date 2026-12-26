// Writes the finished video straight to the device's own storage, so a long video never has to fit in memory. Works the same in Safari, Chrome, Edge, Samsung Internet and Firefox.
let h = null; onmessage = async ({ data: m }) => { try {
  if (m.do === 'open') { const root = await navigator.storage.getDirectory(), f = await root.getFileHandle(m.name, { create: true }); h = await f.createSyncAccessHandle(); await h.truncate(0); }
  else if (m.do === 'write') { const d = new Uint8Array(m.data); if (h.write(d, { at: m.at }) !== d.length) throw new DOMException('short write', 'QuotaExceededError'); }
  else if (m.do === 'close') { const n = await h.getSize(); await h.flush(); await h.close(); h = null; postMessage({ n: m.n, size: n }); return; }
  postMessage({ n: m.n }); } catch (e) { postMessage({ n: m.n, error: String(e?.message ?? e), name: e?.name }); } };
