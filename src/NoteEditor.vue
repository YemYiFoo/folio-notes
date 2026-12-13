<script setup>
import { ref } from 'vue'
defineProps({ existing: Boolean, dirty: Boolean, busy: Boolean, errors: Object, missing: Boolean })
defineEmits(['save', 'cancel', 'delete'])
const title = defineModel('title', { required: true })
const content = defineModel('content', { required: true })
const titleInput = ref(null)
const contentInput = ref(null)
function focusField(name = 'title') {
  const field = name === 'content' ? contentInput : titleInput
  field.value?.focus()
}
defineExpose({ focusField })
</script>

<template>
  <form @submit.prevent="$emit('save')">
    <div class="editor-heading">
      <h2>{{ existing ? 'Edit note' : 'New note' }}</h2>
      <span v-if="dirty" class="draft-state">Unsaved changes</span>
    </div>
    <div class="writing">
      <label for="title">Title</label>
      <input id="title" ref="titleInput" v-model="title" placeholder="Untitled note"
        :disabled="busy" :aria-invalid="!!errors.title" :aria-describedby="errors.title ? 'title-error' : undefined">
      <p v-if="errors.title" id="title-error" class="error">{{ errors.title }}</p>
      <label for="content">Content</label>
      <textarea id="content" ref="contentInput" v-model="content" placeholder="Start writing here…"
        :disabled="busy" :aria-invalid="!!errors.content" :aria-describedby="errors.content ? 'content-error' : undefined"></textarea>
      <p v-if="errors.content" id="content-error" class="error">{{ errors.content }}</p>
    </div>
    <div class="actions">
      <button type="submit" class="primary" :disabled="busy || (existing && !dirty && !missing)">
        {{ missing ? 'Create as new note' : existing ? 'Save changes' : 'Create note' }}
      </button>
      <button type="button" class="secondary" :disabled="busy" @click="$emit('cancel')">Cancel</button>
      <button v-if="existing && !missing" type="button" class="delete" :disabled="busy" @click="$emit('delete')">Delete</button>
    </div>
  </form>
</template>
