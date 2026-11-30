// Saves the board (widget list, order, sizes, settings, state) in localStorage.
// Every access is wrapped: storage can be missing or blocked (private mode, previews).
const KEY = 'morningboard:v1';

export function loadBoard() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.widgets)) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveBoard(board) {
  try {
    localStorage.setItem(KEY, JSON.stringify(board));
    return true;
  } catch {
    // Storage unavailable or full: the board still works for this visit.
    return false;
  }
}
