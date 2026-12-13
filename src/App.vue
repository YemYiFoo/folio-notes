<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import NoteEditor from './NoteEditor.vue'
import NoteList from './NoteList.vue'
import { notesRequest } from './api.js'
import { validateNote } from '../server/validation.js'

const notes = ref([])
const original = ref(null)
const title = ref('')
const content = ref('')
const dirty = computed(() => title.value !== (original.value?.title ?? '')
  || content.value !== (original.value?.content ?? ''))
const ready = ref(false)
const busy = ref(false)
const editorOpen = ref(false)
const missing = ref(false)
const errors = ref({})
const problem = ref('')
const feedback = ref('')
const refreshed = ref(false)
const editor = ref(null)
const newButton = ref(null)

function loadDraft(note) {
  original.value = note
  title.value = note?.title ?? ''
  content.value = note?.content ?? ''
  missing.value = false
  errors.value = {}
  problem.value = ''
  feedback.value = ''
  refreshed.value = false
}

watch([title, content], () => {
  errors.value = {}
  feedback.value = ''
})

async function loadList() {
  if (busy.value) return
  busy.value = true
  try {
    notes.value = await notesRequest()
    if (!ready.value) {
      loadDraft(notes.value[0])
      ready.value = true
    } else {
      refreshed.value = true
      missing.value = !!original.value && !notes.value.some(n => n.id === original.value.id)
      problem.value = missing.value ? 'This note was removed. You can create a new note with this text.' : ''
      feedback.value = 'List refreshed. Your draft is still here.'
    }
  } catch (error) {
    problem.value = error.message
  } finally {
    busy.value = false
  }
}
onMounted(loadList)

function canLeave() {
  return !busy.value && (!dirty.value || window.confirm('Discard your unsaved changes?'))
}

async function open(note) {
  if (!canLeave()) return
  loadDraft(note)
  editorOpen.value = true
  await nextTick()
  editor.value.focusField()
}

async function closeEditor() {
  if (!canLeave()) return
  const saved = notes.value.find(n => n.id === original.value?.id)
  loadDraft(saved || notes.value[0])
  editorOpen.value = false
  await nextTick()
  newButton.value.focus()
}

async function save() {
  if (busy.value || (original.value && !dirty.value && !missing.value)) return
  errors.value = validateNote({ title: title.value, content: content.value })
  const firstError = Object.keys(errors.value)[0]
  if (firstError) {
    await nextTick()
    editor.value.focusField(firstError)
    return
  }

  busy.value = true
  feedback.value = ''
  refreshed.value = false
  const editing = original.value && !missing.value
  try {
    const saved = await notesRequest(editing ? 'PUT' : 'POST', editing ? original.value.id : null,
      { title: title.value, content: content.value })
    const replacedId = missing.value ? original.value.id : saved.id
    notes.value = [saved, ...notes.value.filter(n => n.id !== replacedId)]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)
    loadDraft(saved)
    await nextTick()
    feedback.value = 'Note saved.'
  } catch (error) {
    if (editing && error.status === 404) missing.value = true
    problem.value = missing.value ? 'This note was removed. You can create a new note with this text.'
      : error.message + ' Your draft is still here.'
  } finally {
    busy.value = false
  }
  await nextTick()
  editor.value.focusField()
}

async function deleteNote() {
  if (busy.value || !original.value) return
  const warning = dirty.value ? ' Your unsaved edits will also be lost.' : ''
  if (!window.confirm(`Delete ‘${original.value.title}’? This cannot be undone.${warning}`)) return

  busy.value = true
  feedback.value = ''
  try {
    const id = original.value.id
    await notesRequest('DELETE', id)
    const index = notes.value.findIndex(n => n.id === id)
    notes.value = notes.value.filter(n => n.id !== id)
    loadDraft(notes.value[index] || notes.value.at(-1))
    editorOpen.value = false
    await nextTick()
    feedback.value = 'Note deleted.'
  } catch (error) {
    missing.value = error.status === 404
    problem.value = missing.value ? 'This note was removed. You can create a new note with this text.' : error.message
  } finally {
    busy.value = false
  }
  await nextTick()
  if (problem.value) editor.value.focusField()
  else newButton.value.focus()
}
</script>

<template>
  <main class="shell">
    <header class="masthead">
      <h1><img src="/folio.svg" alt="">Folio</h1>
      <button ref="newButton" type="button" class="primary new" :disabled="!ready || busy" @click="open(null)">
        <span aria-hidden="true">+</span> New note
      </button>
    </header>
    <p class="notice"><span aria-hidden="true" class="info">i</span><span><strong>Shared demo</strong> · Anyone can read, edit or delete notes. Use sample text.</span></p>
    <p class="feedback" role="status">{{ feedback }}</p>
    <div class="workspace" :class="{ 'editor-open': editorOpen }">
      <aside aria-label="Note collection" class="library">
        <div class="list-heading"><h2>Your notes</h2><span v-if="ready" class="count">{{ notes.length }}</span></div>
        <NoteList v-if="ready" :notes="notes" :selected-id="original?.id" :disabled="busy" @open="open" />
        <p v-else-if="busy" class="loading">Loading notes…</p>
        <div v-else-if="problem" class="load-error"><p role="alert">{{ problem }}</p>
          <button type="button" class="secondary" @click="loadList">Retry</button></div>
      </aside>
      <section v-if="ready" class="sheet" aria-label="Writing area" @focusin="editorOpen = true">
        <button type="button" class="back" :disabled="busy" @click="closeEditor">← Back to notes</button>
        <NoteEditor ref="editor" v-model:title="title" v-model:content="content"
          :existing="!!original" :busy="busy" :dirty="dirty" :errors="errors" :missing="missing"
          @save="save" @cancel="closeEditor" @delete="deleteNote" />
        <div v-if="problem" class="recovery">
          <p role="alert">{{ problem }}</p>
          <button type="button" class="secondary" :disabled="busy" @click="loadList">Refresh list</button>
        </div>
        <details v-if="refreshed" class="recovery" open>
          <summary>Saved notes ({{ notes.length }})</summary>
          <p v-for="note in notes" :key="note.id"><strong>{{ note.title }}</strong> · {{ note.content }}</p>
        </details>
      </section>
    </div>
  </main>
</template>
