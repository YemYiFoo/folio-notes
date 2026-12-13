export async function notesRequest(method = 'GET', id = null, draft = null) {
  const path = id === null ? '/api/notes' : '/api/notes/' + id
  let response
  try {
    response = await fetch(path, {
      method,
      headers: draft ? { 'Content-Type': 'application/json' } : {},
      body: draft ? JSON.stringify({ title: draft.title, content: draft.content }) : undefined
    })
  } catch {
    throw new Error('Could not reach Folio. Check your connection and try again.')
  }
  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const error = new Error(data?.error || 'Folio returned an unexpected response.')
    error.status = response.status
    throw error
  }
  return data
}
