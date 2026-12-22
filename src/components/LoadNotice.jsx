import { useFailures, retryAll, isTimeout } from '../lib/netStatus.js'

// Floats over the skeletons when something couldn't be loaded, so nothing on the page moves.
export default function LoadNotice() {
  const failures = useFailures()
  if (!failures.length) return null
  const other = failures.find((f) => !isTimeout(f.error))
  return (
    <div className="load-notice" role="alert">
      <span>{other ? `Couldn’t load: ${other.error}` : 'Request timed out'}</span>
      <button type="button" onClick={retryAll}>
        Try again
      </button>
    </div>
  )
}
