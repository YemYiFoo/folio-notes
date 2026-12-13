<script setup>
defineProps({ notes: Array, selectedId: Number, disabled: Boolean })
defineEmits(['open'])
const date = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
})
</script>

<template>
  <div v-if="!notes.length" class="empty">
    <div class="pages" aria-hidden="true"><i></i></div>
    <h3>No notes yet</h3>
    <p>Start a page with <strong>+ New note</strong>.</p>
  </div>
  <ul v-else class="note-list">
    <li v-for="note in notes" :key="note.id">
      <button type="button" class="note-row" :disabled="disabled"
        :aria-current="selectedId === note.id ? 'true' : undefined"
        @click="$emit('open', note)">
        <strong>{{ note.title }}</strong>
        <span class="preview">{{ note.content }}</span>
        <time :datetime="note.updatedAt">{{ date.format(new Date(note.updatedAt)) }}</time>
      </button>
    </li>
  </ul>
</template>
