# Folio

[**Open the live demo**](https://folio-notes-yemyifoo.celestialmanta32.chatgpt.site)

Folio is a small, shared notebook. Write a plain-text note, save it, and open it again from the list. The most recently edited note appears first. On a phone, **Back to notes** returns to the list.

**Shared demo** · Anyone who can reach the app can read, edit or delete notes. Use sample text.

## Run locally

Install Node.js 24 with npm, then open a terminal in the project folder containing `package.json`. Tested with Node 24.24.0 and npm 11.21.3. In Windows PowerShell, use `npm.cmd` for the commands below.

```sh
npm ci
npm test
npm run build
npm start
```

Open [Folio on localhost](http://localhost:3000). Express serves the built Vue app and its API on the same port. Use Ctrl+C to stop it and `npm start` to reopen it. After changing the Vue source, run the build again before starting. The first launch creates an empty SQLite database.

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DB_PATH` | `data/notes.sqlite` in the project | File containing all the saved notes. Its parent directory is created on startup. |

## Run with Docker

From the project folder with Docker running, build the image and start a local container.

```sh
docker build -t folio-notes-local:review .
docker run -d --name folio-notes -p 127.0.0.1:3000:3000 -v folio-notes-data:/data folio-notes-local:review
```

Open the same local URL. Use `docker stop folio-notes` and `docker start folio-notes` for later sessions. The named volume holds `/data/notes.sqlite` and can be attached to a replacement container. The image runs the tests and builds Vue before packaging the server.

## How a save works

1. `src/NoteEditor.vue` displays the title and content. `src/App.vue` keeps the draft separate from the saved list so typing leaves the last saved version available.
2. On Save, `src/api.js` sends the draft to Express. The form and server both use the validation rules in `server/validation.js`.
3. `server/app.js` writes the note using a parameterized SQL statement and returns the saved row. Vue uses its ID and timestamp to update the list. If saving fails, the draft stays in the open editor.

## API

| Method | Path | Successful result |
| --- | --- | --- |
| GET | `/api/health` | 200 · database responds |
| GET | `/api/notes` | 200 · notes ordered by most recent edit |
| GET | `/api/notes/:id` | 200 · one note |
| POST | `/api/notes` | 201 · created note |
| PUT | `/api/notes/:id` | 200 · updated note |
| DELETE | `/api/notes/:id` | 204 · empty response |

POST and PUT take a JSON object such as `{"title":"Weekend market","content":"Buy tea\nBring a bag"}`. The server trims the title (1–100 UTF-16 code units) and preserves content spacing and line breaks (up to 10,000 units, with some nonblank text). The ID and both UTC timestamps come from the server. Errors have a readable `error` field.

Everyone shares the collection, and the last successful save wins if two people edit a note. A draft lives in its open tab until you save or discard it. If a connection drops during a save, use **Refresh list** to check what reached the server before trying again.

## Live deployment

The demo runs on ChatGPT Sites using a Cloudflare Worker and D1, a hosted SQLite database. The Vue app and Express routes are the same as in the local version. Locally, Node opens a file. Online, `hosting/worker.js` sends the same SQL to D1 and adapts the results for Express. The routes use `await` because the hosted database responds asynchronously.

To build the hosted version after `npm ci`, run `node hosting/build.js`. This bundles the Vue assets and Express API in `dist/server/index.js`. The Worker needs Node.js compatibility and a D1 binding named `DB` with the schema in `drizzle/0000_notes.sql`. The local and Docker versions use their own SQLite files and need no cloud account.

## Development Process

The following prompts are two excerpts from one implementation request prepared during AI-assisted planning. The starter tests came from that planning step. Codex generated the implementation, built the image, checked failure cases and ran the verification described here.

### Keeping a draft safe

**Prompt** — “Build a JavaScript Vue notes editor that keeps my draft if saving fails and asks before deleting. Check the phone layout and keyboard flow.”

**Output** — `src/App.vue` keeps editable text separate from the last saved note. Delete opens a confirmation, and the row is removed after the server confirms deletion.

**Change or verification** — Codex tested the production UI in Chrome at desktop width and at 390 and 320 pixels. An interrupted update left the edited text in place. Canceling deletion sent zero DELETE requests and confirming sent one. To repeat the failure check, open a saved note, go offline in browser developer tools, edit and save, then go online and save the retained draft. Tab from Title to Content and press Enter to add a second line.

**Reason** — If a connection drops while someone is writing, they should be able to recover without retyping. Accidental deletion needs a separate decision.

### Keeping saved data intact

**Prompt** — “Build the Express and SQLite notes API. Test that edits survive a restart, invalid input leaves saved notes intact, and deletion returns an empty 204.”

**Output** — `server/db.js` opens the SQLite file. The PUT route validates the complete note before changing its row. DELETE checks whether it removed a row and ends the successful response with status 204.

**Change or verification** — Codex ran `npm test`. All eight API tests passed, including a file reopen, invalid edits and a zero-byte delete response. A separate production check started Node three times against the same file. The edit survived the first restart, and the deletion survived the second. To repeat manually, edit and save, stop and restart the server with the same database, then reopen the note. Delete it and restart once more.

**Reason** — A successful Save should still count tomorrow. A rejected edit should leave the previous text available, and deletion should stay effective after a restart.
