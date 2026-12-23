// After a new version of the site is deployed, a browser that still has the old
// version open asks for page files that no longer exist. Instead of a blank screen,
// reload once so the browser picks up the new version.
const KEY = 'ampex_chunk_reload_at'

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '')
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk|ChunkLoadError|is not a valid JavaScript MIME type/i.test(msg)
}

// Returns true when a reload was started (at most once every 30 seconds, so it can never loop)
export function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (Date.now() - last < 30000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    // storage blocked: still reload once for this page
    if (window.__ampexChunkReloaded) return false
    window.__ampexChunkReloaded = true
  }
  window.location.reload()
  return true
}

// Wraps a dynamic import: on a missing-file error, reload to the new version
export function retryImport(loader) {
  return () =>
    loader().catch((err) => {
      if (isChunkLoadError(err) && reloadForNewVersion()) return new Promise(() => {})
      throw err
    })
}
