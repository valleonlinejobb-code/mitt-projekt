// Molnsparning via artifact-kapaciteten "db": en privat post per person, som ingen annan kan läsa (inte ens ägaren).
// Utanför claude.ai (till exempel npm run dev) finns den inte, och då sparas bara på enheten.
import { sanitize, type Saved } from './storage'

export type CloudStatus = 'connecting' | 'saved' | 'saving' | 'error' | 'off'

type DocSnap = { exists: boolean; data(): Record<string, unknown> | undefined }
export type DocRef = { get(): Promise<DocSnap>; set(data: Record<string, unknown>): Promise<void> }

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> }
  }
}

type DbLike = { doc(path: string): DocRef }
type UserLike = { id(): Promise<string | null> }

const MAX_BYTES = 230_000 // gränsen är 256 KiB per post

/** Öppnar personens egen post. Ger null om det inte går (utloggad, vanlig webbläsare, ingen åtkomst). */
export async function openCloud(docName: string): Promise<DocRef | null> {
  try {
    const c = window.claude
    if (!c || typeof c.use !== 'function') return null
    const [db, user] = (await Promise.all([c.use('db'), c.use('user')])) as [DbLike | null, UserLike | null]
    if (!db || !user) return null
    const id = await user.id()
    if (!id) return null
    return db.doc(`data/users/${id}/${docName}`)
  } catch {
    return null
  }
}

export function toDoc(data: Saved, at: number): Record<string, unknown> {
  const payload = JSON.stringify(data)
  if (payload.length > MAX_BYTES) throw new Error('för stor')
  return { v: 1, savedAt: at, payload }
}

export function fromDoc(d: Record<string, unknown> | undefined): { data: Saved; at: number } | null {
  if (!d || typeof d.payload !== 'string' || typeof d.savedAt !== 'number') return null
  try {
    return { data: sanitize(JSON.parse(d.payload)), at: d.savedAt }
  } catch {
    return null
  }
}

/** Vilken version vinner? Den senast ändrade. Vid lika tid vinner den som redan finns lokalt. */
export function remoteWins(localAt: number, remoteAt: number): boolean {
  return remoteAt > localAt
}
