// What one sync with Dropbox does, from the file's revision there and what this browser knows.

export type SyncStep = 'none' | 'upload' | 'download' | 'conflict'

/**
 * @param remoteRev revision of the file on Dropbox now (null: there is none)
 * @param syncedRev revision this browser last uploaded or downloaded (null: never synced)
 * @param dirty this browser changed something since then
 * @param localEmpty this browser has no sessions, plans or routes (nothing to lose)
 */
export function decide(remoteRev: string | null, syncedRev: string | null, dirty: boolean, localEmpty: boolean): SyncStep {
  // No file yet (or it was deleted on Dropbox): this browser's data becomes it.
  if (remoteRev === null) return 'upload'
  if (remoteRev === syncedRev) return dirty ? 'upload' : 'none'
  // First sync on a browser with data while Dropbox already has a file: ask which to keep.
  if (syncedRev === null) return localEmpty ? 'download' : 'conflict'
  // Another device changed the file since this one last synced.
  return dirty ? 'conflict' : 'download'
}
