/**
 * public/js/commandPalette.js — Accessible Ctrl+K / Cmd+K Command Palette
 */
import { TOPICS } from './feeds.js';

export function initCommandPalette({ getItems, onClose }) {
  const backdrop = document.getElementById('cmdPaletteBackdrop');
  const input = document.getElementById('cmdPaletteInput');
  const listEl = document.getElementById('cmdPaletteList');
  if (!backdrop || !input || !listEl) return null;

  let filtered = [];
  let activeIdx = 0;
  let prevFocus = null;

  function renderList() {
    listEl.textContent = '';
    if (filtered.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'cmd-palette-empty';
      empty.textContent = 'No matching commands, sections, sources, or saved articles.';
      listEl.appendChild(empty);
      input.removeAttribute('aria-activedescendant');
      return;
    }

    if (activeIdx >= filtered.length) activeIdx = 0;
    if (activeIdx < 0) activeIdx = filtered.length - 1;

    filtered.forEach((item, idx) => {
      const li = document.createElement('li');
      li.id = `cmd-item-${idx}`;
      li.role = 'option';
      li.className = `cmd-palette-item${idx === activeIdx ? ' active' : ''}`;
      li.setAttribute('aria-selected', String(idx === activeIdx));

      const title = document.createElement('span');
      title.className = 'cmd-palette-title';
      title.textContent = item.label;

      const kind = document.createElement('span');
      kind.className = 'cmd-palette-kind';
      kind.textContent = item.kind;

      li.append(title, kind);
      li.addEventListener('click', () => {
        close();
        item.action();
      });
      listEl.appendChild(li);
    });

    const activeEl = listEl.querySelector(`#cmd-item-${activeIdx}`);
    if (activeEl) {
      input.setAttribute('aria-activedescendant', activeEl.id);
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function updateFilter() {
    const q = input.value.trim().toLowerCase();
    const all = getItems();
    filtered = q
      ? all.filter((it) => it.label.toLowerCase().includes(q) || it.kind.toLowerCase().includes(q) || (it.keywords || '').toLowerCase().includes(q)).slice(0, 40)
      : all.slice(0, 30);
    activeIdx = 0;
    renderList();
  }

  function open() {
    prevFocus = document.activeElement;
    backdrop.classList.remove('hidden');
    input.value = '';
    updateFilter();
    requestAnimationFrame(() => input.focus());
  }

  function close() {
    backdrop.classList.add('hidden');
    if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    if (onClose) onClose();
  }

  function isOpen() {
    return !backdrop.classList.contains('hidden');
  }

  input.addEventListener('input', updateFilter);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx + 1) % filtered.length;
        renderList();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderList();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIdx]) {
        const chosen = filtered[activeIdx];
        close();
        chosen.action();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  return { open, close, isOpen };
}

export function buildPaletteItems({ state, actions }) {
  const items = [];

  // Sections
  items.push({ kind: 'Section', label: 'Front Page (Today)', keywords: 'home today', action: () => actions.goSection('today', 'all') });
  TOPICS.forEach((t) => {
    items.push({ kind: 'Section', label: `Topic: ${t.label}`, keywords: t.id, action: () => actions.goSection('today', t.id) });
  });
  items.push({ kind: 'Section', label: 'Video', keywords: 'youtube video', action: () => actions.goSection('video', 'all') });
  items.push({ kind: 'Section', label: 'Trends', keywords: 'google trends', action: () => actions.goHash('#trends') });
  items.push({ kind: 'Section', label: 'Social', keywords: 'reddit telegram youtube', action: () => actions.goHash('#social') });
  items.push({ kind: 'Section', label: 'Saved Articles', keywords: 'bookmarks', action: () => actions.goHash('#saved') });
  items.push({ kind: 'Section', label: 'Sources & Rules (Settings)', keywords: 'settings opml mute', action: () => actions.goHash('#settings') });

  // Quick Actions
  items.push({ kind: 'Action', label: 'Refresh feeds', keywords: 'update reload', action: actions.refresh });
  items.push({ kind: 'Action', label: 'Theme: Paper', keywords: 'light theme', action: () => actions.setTheme('paper') });
  items.push({ kind: 'Action', label: 'Theme: Dark', keywords: 'night theme', action: () => actions.setTheme('dark') });
  items.push({ kind: 'Action', label: 'Theme: Sepia', keywords: 'warm theme', action: () => actions.setTheme('sepia') });
  items.push({ kind: 'Action', label: 'Theme: System Default', keywords: 'auto theme', action: () => actions.setTheme('auto') });
  items.push({ kind: 'Action', label: 'Language: All Languages', keywords: 'lang all', action: () => actions.setLang('all') });
  items.push({ kind: 'Action', label: 'Language: العربية (Arabic)', keywords: 'lang ar rtl', action: () => actions.setLang('ar') });
  items.push({ kind: 'Action', label: 'Language: English', keywords: 'lang en', action: () => actions.setLang('en') });
  items.push({ kind: 'Action', label: 'Language: Français (French)', keywords: 'lang fr', action: () => actions.setLang('fr') });
  items.push({ kind: 'Action', label: 'Toggle Hide Read', keywords: 'unread read', action: actions.toggleHideRead });

  // Sources
  (state.sources || []).forEach((s) => {
    items.push({
      kind: 'Source',
      label: s.name,
      keywords: `${s.topic || ''} ${s.region || ''}`,
      action: () => actions.filterBySource(s.name),
    });
  });

  // Saved Articles
  (state.profile?.bookmarks || []).forEach((b) => {
    items.push({
      kind: 'Saved',
      label: b.title || b.url,
      keywords: `${b.sourceName || ''} ${b.note || ''}`,
      action: () => actions.openArticle(b),
    });
  });

  return items;
}
