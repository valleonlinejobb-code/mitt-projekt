import { useCallback, useEffect, useRef, useState } from 'react'
import { fromDoc, openCloud, remoteWins, toDoc, type CloudStatus, type DocRef } from './cloud'
import { saveStored, type Saved } from './storage'

const DOC = 'fakeartist'

/**
 * Sparar varje ändring: direkt på enheten, och efter en kort paus i personens privata databas.
 * Vid start jämförs tiden och den senast ändrade versionen vinner, så en ny telefon får tillbaka allt.
 */
export function useCloudSync(opts: {
  data: Saved
  initialSavedAt: number
  onRemote: (data: Saved, at: number) => void
}): CloudStatus {
  const { data, initialSavedAt, onRemote } = opts
  const [status, setStatus] = useState<CloudStatus>('connecting')
  const savedAt = useRef(initialSavedAt)
  // Data som redan är sparad (startdatan, och data som just kom från molnet) ska inte skrivas tillbaka.
  // Jämförs på objektet, så det spelar ingen roll hur många gånger React kör effekten.
  const ignore = useRef<Saved | null>(data)
  const ref = useRef<DocRef | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<{ data: Saved; at: number } | null>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const latest = useRef(data)
  latest.current = data
  const onRemoteRef = useRef(onRemote)
  onRemoteRef.current = onRemote

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    const job = pending.current
    const r = ref.current
    if (!job || !r) return
    pending.current = null
    setStatus('saving')
    // En skrivning i taget per post, i ordning
    chain.current = chain.current.then(async () => {
      try {
        await r.set(toDoc(job.data, job.at))
        setStatus(pending.current ? 'saving' : 'saved')
      } catch {
        setStatus('error')
      }
    })
  }, [])

  // Anslut en gång
  useEffect(() => {
    let alive = true
    void (async () => {
      const r = await openCloud(DOC)
      if (!alive) return
      if (!r) {
        setStatus('off')
        return
      }
      ref.current = r
      try {
        const snap = await r.get()
        const remote = snap.exists ? fromDoc(snap.data()) : null
        if (remote && remoteWins(savedAt.current, remote.at)) {
          ignore.current = remote.data
          savedAt.current = remote.at
          onRemoteRef.current(remote.data, remote.at)
        } else if (pending.current || savedAt.current > 0) {
          pending.current = pending.current ?? { data: latest.current, at: savedAt.current }
          flush()
        }
        if (!pending.current) setStatus('saved')
      } catch {
        if (alive) setStatus('error')
      }
    })()
    return () => {
      alive = false
    }
  }, [flush])

  // Varje ändring
  useEffect(() => {
    if (data === ignore.current) return
    const at = Date.now()
    savedAt.current = at
    saveStored(data, at)
    pending.current = { data, at }
    if (ref.current) {
      setStatus('saving')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(flush, 700)
    }
  }, [data, flush])

  // Skriv direkt när appen lämnas, så inget går förlorat om fliken stängs
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', flush)
    }
  }, [flush])

  return status
}
