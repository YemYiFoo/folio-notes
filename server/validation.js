// The form and API use the same rules. Spaces inside the note are meaningful.
export function validateNote(note) {
  const errors = {}
  if (typeof note?.title !== 'string' || !note.title.trim()) {
    errors.title = 'Enter a title.'
  } else if (note.title.trim().length > 100) {
    errors.title = 'Keep the title within 100 characters.'
  }
  if (typeof note?.content !== 'string' || !note.content.trim()) {
    errors.content = 'Write something in the note.'
  } else if (note.content.length > 10000) {
    errors.content = 'Keep the content within 10,000 characters.'
  }
  return errors
}
