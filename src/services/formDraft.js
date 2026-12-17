/**
 * Unsaved form drafts, kept in this browser (localStorage) so nothing typed is lost when
 * someone leaves the tab, closes it or the phone drops the page. Drafts never go to the
 * Google Sheet. A draft is removed when the form is submitted, cleared or discarded, and
 * after DRAFT_DAYS without changes.
 *
 * Kinds: 'employee' (the employee form) and 'hr-new' (HR's Add Employee form).
 */
const PREFIX = 'employee_info_draft_v1:';
const DRAFT_DAYS = 7;
const DRAFT_MS = DRAFT_DAYS * 24 * 60 * 60 * 1000;

const hasContent = (data) =>
  Object.values(data || {}).some((v) => String(v ?? '').trim() !== '');

function removeExpiredDrafts() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(PREFIX)) continue;
      let draft = null;
      try {
        draft = JSON.parse(localStorage.getItem(key));
      } catch {
        // unreadable: removed below
      }
      if (!draft || !(draft.savedAt > Date.now() - DRAFT_MS)) localStorage.removeItem(key);
    }
  } catch {
    // storage unavailable (private mode, blocked): nothing to clean
  }
}

/** The saved draft ({ data, savedAt }) or null. */
export function loadDraft(kind) {
  removeExpiredDrafts();
  try {
    const draft = JSON.parse(localStorage.getItem(PREFIX + kind) || 'null');
    if (draft && draft.data && hasContent(draft.data)) return draft;
  } catch {
    // unreadable: treat as no draft
  }
  return null;
}

/** Saves the form as a draft and returns when it was saved; an empty form removes the draft (returns null). */
export function saveDraft(kind, data) {
  try {
    if (!hasContent(data)) {
      localStorage.removeItem(PREFIX + kind);
      return null;
    }
    const savedAt = Date.now();
    localStorage.setItem(PREFIX + kind, JSON.stringify({ data, savedAt }));
    return savedAt;
  } catch {
    return null; // storage full or blocked: the form still works, just without a draft
  }
}

export function clearDraft(kind) {
  try {
    localStorage.removeItem(PREFIX + kind);
  } catch {
    // storage unavailable
  }
}

/** "17 Dec, 3:42 pm" (today: just the time) */
export function formatDraftTime(savedAt) {
  const when = new Date(savedAt);
  const sameDay = when.toDateString() === new Date().toDateString();
  return sameDay
    ? when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : when.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
