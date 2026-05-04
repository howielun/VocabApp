// ============================================================
// app.js — VocabApp
//
// VocabApp is a personal English vocabulary database.
// Words are stored locally in localStorage. No network requests
// are made — there are no APIs, no translation services, no Docker.
//
// Responsibilities:
//   1. Add new words to the database
//   2. Edit word metadata (translation, part of speech, notes)
//   3. Toggle word status between "pending" and "completed"
//   4. Delete words
//   5. Persist everything in localStorage across page refreshes
// ============================================================


// ===== Configuration =====

// Key used to store all word data in localStorage
const STORAGE_KEY = 'vocabapp_words';


// ===== State =====

// When non-null, the word card with this id renders in edit mode.
// Only one card can be in edit mode at a time.
let editingId = null;


// ===== DOM References =====

const wordInput      = document.getElementById('wordInput');
const addWordBtn     = document.getElementById('addWordBtn');
const errorMessage   = document.getElementById('errorMessage');
const pendingList    = document.getElementById('pendingList');
const completedList  = document.getElementById('completedList');
const pendingCount   = document.getElementById('pendingCount');
const completedCount = document.getElementById('completedCount');


// ============================================================
// Data Model
//
// Every word is stored as a plain object with this shape:
// {
//   id:           string  — unique identifier (UUID or fallback)
//   word:         string  — the English word
//   status:       "pending" | "completed"
//   translation:  string  — optional; e.g. Chinese translation
//   partOfSpeech: string  — optional; e.g. "noun", "verb"
//   notes:        string  — optional; example sentences, memory aids, etc.
//   createdAt:    string  — ISO 8601 timestamp
//   updatedAt:    string  — ISO 8601 timestamp
// }
// ============================================================


// ============================================================
// Storage
// ============================================================

// Returns the full word list from localStorage, sorted newest first.
// Returns an empty array if nothing is stored yet.
function loadVocabList() {
    const stored = localStorage.getItem(STORAGE_KEY);
    const list = stored ? JSON.parse(stored) : [];
    // Sort by createdAt descending so newest words appear at the top
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

// Writes the full word list back to localStorage.
function persistVocabList(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}


// ============================================================
// Word Operations
// ============================================================

// Creates a new word entry with default/empty metadata and saves it.
// Shows an error and does nothing if the word is empty or already exists.
function addWord(wordText) {
    const list = loadVocabList();

    const duplicate = list.some(
        item => item.word.toLowerCase() === wordText.toLowerCase()
    );
    if (duplicate) {
        showError(`"${wordText}" is already in your list.`);
        return;
    }

    const now = new Date().toISOString();
    const newEntry = {
        id:           generateId(),
        word:         wordText,
        status:       'pending',   // all words start as pending
        translation:  '',
        partOfSpeech: '',
        notes:        '',
        createdAt:    now,
        updatedAt:    now,
    };

    list.unshift(newEntry);        // add to front so it appears at the top
    persistVocabList(list);
    renderVocabList();
    wordInput.value = '';          // clear the input after adding
    hideError();
}

// Reads values from the currently-open edit form and saves them to localStorage.
// Called by the Save button's onclick inside renderEditForm().
function saveEdit(id) {
    const wordValue = document.getElementById(`edit-word-${id}`).value.trim();

    if (!wordValue) {
        showEditError(id, 'Word cannot be empty.');
        return;
    }

    const list = loadVocabList();

    // Check for duplicate, but ignore the entry currently being edited
    const duplicate = list.some(
        item => item.id !== id && item.word.toLowerCase() === wordValue.toLowerCase()
    );
    if (duplicate) {
        showEditError(id, `"${wordValue}" is already in your list.`);
        return;
    }

    const index = list.findIndex(item => item.id === id);
    if (index === -1) return; // entry was deleted while editing — just bail

    list[index] = {
        ...list[index],
        word:         wordValue,
        translation:  document.getElementById(`edit-translation-${id}`).value.trim(),
        partOfSpeech: document.getElementById(`edit-pos-${id}`).value.trim(),
        notes:        document.getElementById(`edit-notes-${id}`).value.trim(),
        updatedAt:    new Date().toISOString(),
    };

    persistVocabList(list);
    editingId = null;
    renderVocabList();
}

// Flips a word's status between "pending" and "completed" and saves.
// Called by the toggle button's onclick inside renderWordCard().
function toggleStatus(id) {
    const list = loadVocabList();
    const index = list.findIndex(item => item.id === id);
    if (index === -1) return;

    list[index].status    = list[index].status === 'pending' ? 'completed' : 'pending';
    list[index].updatedAt = new Date().toISOString();

    persistVocabList(list);
    renderVocabList();
}

// Permanently removes a word from the list.
// Called by the Delete button's onclick inside renderWordCard().
function deleteWord(id) {
    const list = loadVocabList().filter(item => item.id !== id);
    persistVocabList(list);
    if (editingId === id) editingId = null; // clear edit state if we deleted the open card
    renderVocabList();
}

// Switches a card to edit mode.
// Called by the Edit button's onclick inside renderWordCard().
function startEdit(id) {
    editingId = id;
    hideError();
    renderVocabList();
}

// Cancels an open edit without saving changes.
// Called by the Cancel button's onclick inside renderEditForm().
function cancelEdit() {
    editingId = null;
    hideError();
    renderVocabList();
}


// ============================================================
// Rendering
// ============================================================

// Splits the list into pending / completed and rebuilds both list sections.
// Called after every data change.
function renderVocabList() {
    const list      = loadVocabList();
    const pending   = list.filter(item => item.status === 'pending');
    const completed = list.filter(item => item.status === 'completed');

    // Update word count badges in section headers
    pendingCount.textContent   = `${pending.length} word${pending.length   !== 1 ? 's' : ''}`;
    completedCount.textContent = `${completed.length} word${completed.length !== 1 ? 's' : ''}`;

    pendingList.innerHTML = pending.length
        ? pending.map(renderWordCard).join('')
        : '<p class="empty-state">No pending words. Add a word above to get started.</p>';

    completedList.innerHTML = completed.length
        ? completed.map(renderWordCard).join('')
        : '<p class="empty-state">No completed words yet.</p>';
}

// Returns the HTML string for a single word card.
// If this card's id matches editingId, renders the edit form instead of the view.
function renderWordCard(item) {
    if (item.id === editingId) {
        return renderEditForm(item);
    }

    // Only render optional fields if they have content
    const posBadge = item.partOfSpeech
        ? `<span class="vocab-pos">${escapeHTML(item.partOfSpeech)}</span>`
        : '';
    const translation = item.translation
        ? `<div class="vocab-translation">${escapeHTML(item.translation)}</div>`
        : '';
    const notes = item.notes
        ? `<div class="vocab-notes">${escapeHTML(item.notes)}</div>`
        : '';

    // Completed words show "Mark Pending" to revert; pending words show "Mark Complete"
    const toggleLabel = item.status === 'pending' ? 'Mark Complete' : 'Mark Pending';
    const toggleMod   = item.status === 'pending' ? '' : ' btn-toggle--revert';

    return `
        <div class="vocab-item">
            <div class="vocab-item-main">
                <div class="vocab-item-header">
                    <span class="vocab-english">${escapeHTML(item.word)}</span>
                    ${posBadge}
                </div>
                ${translation}
                ${notes}
            </div>
            <div class="vocab-item-footer">
                <span class="vocab-timestamp">${formatDate(item.createdAt)}</span>
                <div class="vocab-actions">
                    <button class="btn-action btn-toggle${toggleMod}" onclick="toggleStatus('${item.id}')">${toggleLabel}</button>
                    <button class="btn-action btn-edit"              onclick="startEdit('${item.id}')">Edit</button>
                    <button class="btn-action btn-delete"            onclick="deleteWord('${item.id}')">Delete</button>
                </div>
            </div>
        </div>
    `;
}

// Returns the HTML string for a word card in edit mode.
// Each input/textarea has a unique id so saveEdit() can read values by id.
function renderEditForm(item) {
    return `
        <div class="vocab-item vocab-item--editing">
            <div class="edit-form">

                <div class="form-row">
                    <label class="form-label" for="edit-word-${item.id}">Word</label>
                    <input
                        class="form-input"
                        id="edit-word-${item.id}"
                        type="text"
                        value="${escapeHTML(item.word)}"
                        placeholder="English word"
                    >
                </div>

                <div class="form-row">
                    <label class="form-label" for="edit-translation-${item.id}">Translation</label>
                    <input
                        class="form-input"
                        id="edit-translation-${item.id}"
                        type="text"
                        value="${escapeHTML(item.translation)}"
                        placeholder="e.g. 苹果"
                    >
                </div>

                <div class="form-row">
                    <label class="form-label" for="edit-pos-${item.id}">Part of Speech</label>
                    <input
                        class="form-input"
                        id="edit-pos-${item.id}"
                        type="text"
                        value="${escapeHTML(item.partOfSpeech)}"
                        placeholder="noun, verb, adjective…"
                    >
                </div>

                <div class="form-row">
                    <label class="form-label" for="edit-notes-${item.id}">Notes</label>
                    <textarea
                        class="form-input form-textarea"
                        id="edit-notes-${item.id}"
                        placeholder="Example sentence, memory aid, related words…"
                    >${escapeHTML(item.notes)}</textarea>
                </div>

                <!-- Inline error shown when save validation fails -->
                <div class="error-message edit-error" id="edit-error-${item.id}" hidden></div>

                <div class="form-actions">
                    <button class="btn btn-primary"   onclick="saveEdit('${item.id}')">Save</button>
                    <button class="btn btn-secondary" onclick="cancelEdit()">Cancel</button>
                </div>

            </div>
        </div>
    `;
}


// ============================================================
// Helpers
// ============================================================

// Generates a unique id for a new word entry.
// Uses the browser's built-in crypto.randomUUID() when available (all modern browsers).
function generateId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    // Fallback for older browsers: combine timestamp + random suffix
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Formats an ISO 8601 date string as a human-readable relative label.
// Returns "Today", "Yesterday", or a short date like "May 3".
function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const itemDay = new Date(date);
    itemDay.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today - itemDay) / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Safely encodes user-provided text for insertion into innerHTML.
// Prevents XSS by encoding characters like < > & into HTML entities.
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Shows an error below the Add Word input.
function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
}

function hideError() {
    errorMessage.hidden = true;
}

// Shows an error inside a specific edit form (below the fields).
// The element is rendered by renderEditForm() with id="edit-error-{id}".
function showEditError(id, message) {
    const el = document.getElementById(`edit-error-${id}`);
    if (el) {
        el.textContent = message;
        el.hidden = false;
    }
}


// ============================================================
// Event Listeners
// ============================================================

addWordBtn.addEventListener('click', () => {
    const word = wordInput.value.trim();
    if (!word) {
        showError('Please enter a word first.');
        return;
    }
    addWord(word);
});

// Allow pressing Enter in the input to add a word
wordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addWordBtn.click();
});

// Clear the error banner as soon as the user starts typing
wordInput.addEventListener('input', hideError);


// ============================================================
// Initialization
// ============================================================

// Render any words saved in a previous session on page load
renderVocabList();
