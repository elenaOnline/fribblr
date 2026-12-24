import {tip, setTip, tipOuter} from './tips.js';
import {segmentedHTML, setSegmented, onSegmented} from './ui-segmented.js';
import {capLabel} from './keycaps.js';
import {isMacPlatform} from './reader-keys.js';
import {WorkspaceClient} from './workspace.js';
import {navigationGraph} from './navigator-graph.js';
import {reconcileChildren} from './reconcile.js';
import {everyMinute} from './relative-dates.js';
import {ageLabels} from './age-tags.js';
import {PictureFrames} from './navigator-pictures.js';
import {svg, ICON, recentMarkup, hereMarkup, resultsMarkup, nothingMarkup, failedMarkup, treeMarkup} from './navigator-rows.js';
import './vendor/ui-sdk/web/dialog.js';
import './vendor/ui-sdk/web/command.js';
import './vendor/ui-sdk/web/tree.js';
// Left is where: one panel for what changed last, what is on this board, every board, and search.
//   closed  nothing shows
//   peek    opened by resting the pointer on the icon; leaving closes it; it never takes the focus
//   held    someone clicked the icon, clicked search or typed; it stays until Escape, a pick or a click elsewhere
//   docked  the pin: a remembered preference; the board makes room and the panel stays
// UI SDK behaviour (ui-sdk.md § Navigator): the panel is a non-modal Dialog; the search field and its rows are a Command
// (the caret never leaves the field: ↑ ↓ move the highlight, ↵ opens it); the views are a segmented control; All boards
// is a Tree. The pointer's part (peek, hold, the way from the icon to the panel) is ours.
const DOCK_WIDTH = 400, PAGE = 100, SHOW = 30, HERE_MAX = 500;
const OPEN_MS = 160, LEAVE_MS = 320, AIM_MS = 700, SEARCH_MS = 140;
// Printed as the header's keycaps print it (keycaps.js): ⌘K on Apple platforms, Ctrl+K elsewhere.
const SHORTCUT = capLabel(isMacPlatform() ? 'Meta+K' : 'Control+K'), NAME = 'Recent and find';
const LISTS = ['recent', 'here', 'find'];
const narrow = () => globalThis.matchMedia?.('(max-width: 719px)').matches ?? false;
const read = (store, key, fallback) => { try { return JSON.parse(store.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
const write = (store, key, value) => { try { value == null ? store.removeItem(key) : store.setItem(key, JSON.stringify(value)); } catch {} };
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const EDITING = 'input,textarea,select,[contenteditable]:not([contenteditable=false])';
// Where typing already belongs to someone: a text field, an editor or a menu.
const TYPING = 'input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=button],[type=submit],[type=file]),textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],[role=menu],[role=menubar],[role=listbox]';
const MODAL = 'dialog:modal,ui-dialog-content[data-open][aria-modal=true]:not(.quick-jot),ui-alert-dialog-content[data-open]';
const POPUP = '[data-slot$="-content"][data-open]:not([data-slot^="tooltip"],[data-slot^="dialog"])';
// Asked before any board shortcut: this module loads first, so its window listener runs first.
let current = null;
globalThis.addEventListener?.('keydown', event => { current?.typed(event); }, true);

export class ProjectNavigator {
  // board: what the open board offers the panel, or null on Home:
  //   {reveal(id), revealRun(ids), revealDrawing(id), fit(), dim(ids|null), point(id|null), busy(), selection()}
  constructor(config, {boardId = null, beforeNavigate = async () => {}, board = null} = {}) {
    this.config = config; this.boardId = boardId; this.beforeNavigate = beforeNavigate; this.board = board;
    this.client = new WorkspaceClient(config); this.state = 'closed';
    const prefix = `tinka/${config.workspaceId}`;
    this.storageKey = `${prefix}/navigator`; this.dockKey = `${prefix}/navigator-docked`; this.runKey = `${prefix}/reveal-run`;
    this.docked = read(localStorage, this.dockKey, false) === true;
    this.data = {}; this.expanded = new Set(); this.selected = new Set(); this.token = {}; this.reset();
  }
  get isOpen() { return this.state !== 'closed'; }
  // Recent is always the opening view, with nothing unfolded and nothing typed.
  reset() { this.view = 'recent'; this.filter = 'all'; this.openRuns = new Set(); this.unfolded = new Set(); this.results = null; this.shown = SHOW; }

  mount(anchor) {
    const button = this.button = document.createElement('button');
    button.id = 'project-navigator-toggle'; button.type = 'button'; button.className = 'project-navigator-toggle tk-btn tk-icon';
    button.innerHTML = svg(ICON.sidebar); button.setAttribute('aria-controls', 'project-navigator'); button.setAttribute('aria-keyshortcuts', 'Meta+K Control+K');
    tipOuter(anchor).before(button); this.bindToggle(button);
    const dialog = this.dialog = document.createElement('ui-dialog');
    dialog.id = 'navigator-dialog'; dialog.setAttribute('modal', 'false'); dialog.setAttribute('close-on-outside-press', '');
    dialog.innerHTML = `<ui-dialog-content id="project-navigator" class="project-navigator" inline hidden data-state="closed" initial-focus="#navigator-query" aria-label="${NAME}" data-tip-zone>
      <ui-command class="navigator-command" filter="false">
      <div class="navigator-head"><label class="navigator-search">${svg(ICON.search)}<ui-command-input><input id="navigator-query" class="tk-field" type="text" maxlength="500" placeholder="Find a board or item" aria-label="Find a board or item by name, description or place" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></ui-command-input><kbd class="tk-kbd" aria-hidden="true">${SHORTCUT}</kbd></label><button type="button" class="tk-btn tk-icon navigator-pin" data-nav-pin aria-pressed="false" aria-label="Keep open" data-tip="Keep open beside the board">${svg(ICON.pin)}</button></div>
      <div class="navigator-views"></div><p class="sr-only navigator-status" role="status"></p>
      <div class="navigator-content" id="navigator-content"><ui-command-list class="navigator-list" aria-label="Boards and items">${LISTS.map(name => `<div data-nav-list="${name}"${name === 'recent' ? '' : ' hidden'}></div>`).join('')}</ui-command-list><div data-nav-list="tree" hidden></div></div>
      </ui-command></ui-dialog-content>`;
    document.body.append(dialog); current = this;
    const panel = this.panel = dialog.querySelector('#project-navigator');
    this.command = panel.querySelector('ui-command'); this.query = panel.querySelector('#navigator-query'); this.views = panel.querySelector('.navigator-views');
    this.content = panel.querySelector('.navigator-content'); this.status = panel.querySelector('[role=status]'); this.pin = panel.querySelector('[data-nav-pin]');
    this.lists = Object.fromEntries([...panel.querySelectorAll('[data-nav-list]')].map(el => [el.dataset.navList, el]));
    // Lists that are not showing wait here, out of the Command: ↑ and ↓ reach only what shows, and pictures stay loaded.
    this.commands = panel.querySelector('.navigator-list'); this.aside = document.createElement('div'); this.aside.hidden = true; this.content.append(this.aside);
    this.pictures = new PictureFrames(this.content);
    everyMinute(() => { if (this.isOpen) { this.render(); if (this.dockedNow() && !document.hidden) this.changed(); } });
    this.bindDialog(); this.bindPanel(); this.bindPointer(); this.bindKeys();
    document.addEventListener('tinka:navigator-open', event => { if (!this.modalOpen()) void this.focusSearch({opener:event.detail?.opener}); });
    document.addEventListener('tinka:selection', event => {
      const {boardId, placementIds} = event.detail || {};
      if (!this.boardId || boardId != null && boardId !== this.boardId) return;
      this.selected = new Set(Array.isArray(placementIds) ? placementIds : []);
      this.syncSelection({scroll:true});
    });
    this.media = globalThis.matchMedia?.('(max-width: 719px)');
    this.media?.addEventListener?.('change', () => this.applyDock());
    addEventListener('pagehide', () => this.keep());
    if (this.docked && !narrow()) { this.restore(); void this.open({focus:false}); }
    else { write(sessionStorage, this.storageKey, null); this.applyDock(); }
    return this;
  }

  // ---- Opening, leaving, holding ----
  bindToggle(button) {
    if (!button) return;
    button.setAttribute('aria-expanded', String(this.isOpen)); button.setAttribute('aria-haspopup', 'dialog');
    // A click while it is only showing keeps it; a click on a panel already kept puts it away.
    let touch = false;
    button.onclick = () => {
      if (this.state === 'held' || this.isOpen && this.dockedNow()) { this.quiet = true; this.close(); }
      else if (touch) { touch = false; void this.open({focus:false, opener:button}); }
      else void this.focusSearch({opener:button});
    };
    if (button.tinkaPanel) return;
    button.tinkaPanel = true; button.setAttribute('aria-label', NAME); tip(button, NAME);
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch' || event.buttons || this.quiet || this.isOpen || this.blocked()) return;
      void this.load('recent').catch(() => {});
      this.openTimer = setTimeout(() => { if (!this.isOpen && !this.blocked()) void this.open({peek:true}); }, OPEN_MS);
    });
    button.addEventListener('pointerleave', () => { clearTimeout(this.openTimer); this.quiet = false; });
    button.addEventListener('pointerdown', event => { clearTimeout(this.openTimer); touch = event.pointerType === 'touch'; });
  }
  // Showing by itself never interrupts a gesture, an open menu or a dialog.
  blocked() { return !!this.board?.busy?.() || this.modalOpen() || [...document.querySelectorAll(POPUP)].some(popup => !this.panel.contains(popup)); }
  bindPointer() {
    const leave = zone => {
      if (zone === 'in') { clearTimeout(this.leaveTimer); this.leaveTimer = null; }
      else if (!this.leaveTimer || this.zoneNow !== zone) { clearTimeout(this.leaveTimer); this.leaveTimer = setTimeout(() => { this.leaveTimer = null; if (this.state === 'peek') this.hide(); }, zone === 'aim' ? AIM_MS : LEAVE_MS); }
      this.zoneNow = zone;
    };
    const track = event => {
      if (this.state !== 'peek' || event.pointerType === 'touch') return;
      // A page inside the board swallows the pointer from here on, so its edge counts as leaving.
      const swallowed = event.target.tagName === 'IFRAME' && !this.panel.contains(event.target);
      leave(swallowed ? 'out' : this.zone(event.clientX, event.clientY));
    };
    document.addEventListener('pointermove', track, true); document.addEventListener('pointerover', track, true);
    // Off the window's edge is not leaving: only a pointer already on its way out closes it.
    document.documentElement.addEventListener('pointerleave', () => { if (this.zoneNow !== 'out') { clearTimeout(this.leaveTimer); this.leaveTimer = null; } });
    document.addEventListener('pointerdown', () => clearTimeout(this.openTimer), true);
  }
  // Where the pointer may be without closing a peek: the panel, the strip out to the window's
  // edge, and ("aim", with more time) the path from the icon down to the panel.
  zone(x, y) {
    const p = this.panel.getBoundingClientRect(), b = (this.hostButton || this.button).getBoundingClientRect();
    if (x <= p.right + 14 && y >= p.top - 4 || x <= b.right + 6 && y <= p.top) return 'in';
    const along = (y - b.top) / (p.top - b.top);
    return y >= b.top - 4 && y < p.top && x <= b.right + 6 + (p.right - b.right) * Math.max(.25, along) + 14 ? 'aim' : 'out';
  }
  hold() { clearTimeout(this.leaveTimer); this.leaveTimer = null; if (this.state === 'peek') this.setState('held'); }
  setState(state) { this.state = this.panel.dataset.state = state; }
  toggles() { return [this.button, this.hostButton].filter(Boolean); }
  // Everything that opens the panel: its toggles and the Find buttons in the board and reader headers.
  openers() { return [...this.toggles(), ...document.querySelectorAll('#chrome-search,#reader-search')]; }
  // An opened item is a modal page of its own; the panel then lives inside it (see host) and
  // counts only other modal dialogs as blocking.
  modalOpen() { try { return [...document.querySelectorAll(MODAL)].some(dialog => !dialog.contains(this.panel)); } catch { return false; } }
  // Move the panel into an opened item (container) with its own toggle, or back to the page (null).
  // While hosted it floats rather than docks; a docked panel returns when the item closes.
  host(container, button = null) {
    if (!this.panel || (this.hostEl || null) === (container || null)) return;
    if (container && this.isOpen) { this.keep(); this.hide({restoreFocus:false}); }
    this.hostEl = container || null; this.hostButton = container ? button : null; this.bindToggle(this.hostButton);
    const home = container || document.body;
    try { home.moveBefore(this.dialog, null); } catch { home.append(this.dialog); }
    this.applyDock();
    if (!container && this.dockedNow() && !this.isOpen) { this.restore(); void this.open({focus:false}); }
  }
  dockedNow() { return this.docked && !narrow() && !this.hostEl; }
  setDocked(value) {
    this.docked = !!value; write(localStorage, this.dockKey, this.docked || null);
    if (this.docked) { if (!this.isOpen) void this.open({focus:false}); else this.setState('held'); }
    else if (this.isOpen) this.setState(this.query.value || this.panel.querySelector(':focus-visible') ? 'held' : 'peek');  // with the pointer, leaving closes it again
    this.applyDock();
  }
  applyDock() {
    if (!this.panel) return;
    const docked = this.isOpen && this.dockedNow(), was = document.body.classList.contains('navigator-docked');
    this.pin.setAttribute('aria-pressed', String(this.docked)); setTip(this.pin, this.docked ? 'Stop keeping it open' : 'Keep open beside the board');
    // Docked, it is part of the layout: Escape and a click elsewhere no longer close it (its toggle does).
    if (this.dockedNow()) this.dialog.setAttribute('dismissible', 'false'); else this.dialog.removeAttribute('dismissible');
    this.panel.classList.toggle('is-docked', docked); document.body.classList.toggle('navigator-docked', docked);
    if (docked) document.body.style.setProperty('--navigator-dock-width', `${DOCK_WIDTH}px`); else document.body.style.removeProperty('--navigator-dock-width');
    // While the panel shows, the icon's hint would only repeat it.
    for (const toggle of this.toggles()) { toggle.setAttribute('aria-expanded', String(this.isOpen)); setTip(toggle, this.isOpen ? '' : NAME); }
    if (was !== docked) globalThis.dispatchEvent?.(new Event('resize'));
  }
  focusSearch({opener = null} = {}) {
    if (!this.isOpen) return this.open({opener});
    this.hold(); this.returnTo(opener); this.query.focus({preventScroll:true}); this.query.select();
  }
  // Where focus goes when the panel closes: the button that opened it, else (the SDK's rule) what had focus before.
  returnTo(opener) { if (opener?.id) this.panel.setAttribute('final-focus', `#${CSS.escape(opener.id)}`); }
  async open({focus = true, peek = false, opener = null} = {}) {
    const typing = focus && !peek;
    if (!this.isOpen) {
      this.zoneNow = 'in'; this.setState(peek ? 'peek' : 'held');
      this.panel.removeAttribute('final-focus'); this.returnTo(opener); this.before = document.activeElement;
      this.panel.setAttribute('initial-focus', typing ? '#navigator-query' : 'none');
      this.dialog.api?.open?.(); if (!this.dialog.open) this.dialog.open = true;
      this.applyDock(); this.pictures.start();
      this.selected = new Set(this.board?.selection?.() || []);
    } else if (typing) this.query.focus({preventScroll:true});
    this.render();
    return this.fill();
  }
  // hide() keeps the pin's preference; close() is the explicit choice to put the panel away.
  // Focus that was never in the panel stays where it is.
  hide({restoreFocus = true} = {}) {
    if (!this.isOpen) return;
    // Nothing had focus before (it was open with the page, or opened under the pointer): its toggle takes it, not the page.
    if (restoreFocus && this.panel.contains(document.activeElement) && !this.panel.hasAttribute('final-focus') && (!this.before?.isConnected || this.before === document.body))
      (this.hostButton || this.button).focus({preventScroll:true});
    if (!restoreFocus || !this.panel.contains(document.activeElement)) this.panel.setAttribute('final-focus', 'none');
    this.dialog.api?.close?.();
    if (this.isOpen) { this.dialog.open = false; this.closed(); }
  }
  // After the dialog closed, however it closed.
  closed() {
    if (!this.isOpen) return;
    for (const timer of [this.openTimer, this.leaveTimer, this.searchTimer]) clearTimeout(timer);
    this.leaveTimer = this.searchTimer = null; this.token = {}; this.runWhenReady = false;
    this.setState('closed'); this.fresh = true; this.pictures.stop(); this.write(''); this.reset(); this.board?.dim?.(null); this.board?.point?.(null); this.pointed = null;
    this.applyDock();
  }
  close() { if (this.dockedNow()) { this.docked = false; write(localStorage, this.dockKey, null); write(sessionStorage, this.storageKey, null); } this.hide(); this.applyDock(); }
  // A docked panel keeps its place from page to page; an undocked one always opens fresh.
  keep() { write(sessionStorage, this.storageKey, this.isOpen && this.dockedNow() ? {view:this.view, query:this.query.value, filter:this.filter, unfolded:[...this.unfolded], runs:[...this.openRuns], scroll:this.content.scrollTop} : null); }
  restore() {
    const saved = read(sessionStorage, this.storageKey, null);
    if (!saved || typeof saved !== 'object') return;
    this.view = ['recent', 'tree'].includes(saved.view) || saved.view === 'here' && this.boardId ? saved.view : 'recent';
    this.write(typeof saved.query === 'string' ? saved.query : ''); this.filter = ['boards', 'items'].includes(saved.filter) || saved.filter === 'here' && this.boardId ? saved.filter : 'all';
    if (Array.isArray(saved.unfolded)) this.unfolded = new Set(saved.unfolded); if (Array.isArray(saved.runs)) this.openRuns = new Set(saved.runs);
    this.scrollTo = Number(saved.scroll) || 0;
  }
  bindDialog() {
    this.dialog.addEventListener('openchange', event => {
      const {value, reason, event:cause} = event.detail || {};
      if (value) return;
      // Pressing a toggle or a Find button while it is open is theirs to handle, not a click elsewhere.
      if (reason === 'outside-press' && cause?.target && this.openers().some(el => el.contains(cause.target))) { event.preventDefault(); return; }
      // The SDK keeps a closing popup until its animations end; the slide-in has no exit, so closing is immediate.
      for (const animation of this.panel.getAnimations?.() || []) animation.finish();
      this.closed();
    });
    // Docked, Escape leaves the panel for its toggle and keeps it open.
    this.dialog.addEventListener('dismissattempt', event => {
      if (event.detail?.reason === 'escape-key' && this.panel.contains(document.activeElement)) (this.hostButton || this.button).focus({preventScroll:true});
    });
  }

  // ---- Data ----
  async pages(params, max) {
    const key = params.group ? 'entries' : 'results';
    for (let attempt = 0; ; attempt++) {
      try {
        let page = await this.client.get(`/api/search?${new URLSearchParams({view:'list', ...params})}`); const first = page, rows = [...(page[key] || [])];
        while (page.nextCursor && rows.length < max) { page = await this.client.get(`/api/search?${new URLSearchParams({view:'list', ...params, cursor:page.nextCursor})}`); rows.push(...(page[key] || [])); }
        return {...first, [key]:rows};
      } catch (error) { if (error.status !== 409 || attempt > 1) throw error; }
    }
  }
  // Boards kept outside the shared workspace only have a name and their last save.
  async legacy() {
    const {boards = []} = await this.client.get('/api/boards');
    return this.data.legacy = boards.filter(board => board.schemaVersion !== 2).map(board => ({...board, legacy:true, changed:board.updatedAt || board.createdAt ? {at:board.updatedAt || board.createdAt, what:[], basis:'atMost'} : null}));
  }
  load(view) {
    this.loading ||= {};
    return this.loading[view] ||= (async () => {
      try {
        if (view === 'recent') {
          const [list, legacy] = await Promise.all([this.pages({group:'board', limit:PAGE}, 2000), this.legacy()]);
          const older = legacy.map(board => ({board:{id:board.id, title:board.title, trail:[], drawnCount:0}, changed:board.changed || {}, total:0, rows:[], placementIds:[]}));
          this.data.recent = older.length ? [...(list.entries || []), ...older].sort((a, b) => (Date.parse(b.changed.at) || 0) - (Date.parse(a.changed.at) || 0)) : list.entries || [];
        } else if (view === 'here') this.data.here = (await this.pages({kind:'here', boardId:this.boardId, limit:PAGE}, HERE_MAX)).results.filter(row => !(row.type === 'board' && row.id === this.boardId));
        else {
          const [snapshot, legacy] = await Promise.all([this.client.get('/api/workspace?view=graph&covers=0'), this.legacy()]);
          const graph = navigationGraph(snapshot, legacy), name = id => graph.boards.get(id)?.title || '', by = (a, b) => name(a).localeCompare(name(b), undefined, {numeric:true, sensitivity:'base'});
          graph.roots.sort(by); for (const list of graph.children.values()) list.sort(by);
          const from = new URLSearchParams(location.search).get('from');
          this.path = (graph.parents.get(this.boardId) || []).includes(from) ? [...(graph.paths.get(from) || [from]), this.boardId] : graph.paths.get(this.boardId);
          if (!this.data.graph) for (const id of this.path || []) this.expanded.add(id);
          this.data.graph = graph;
        }
      } finally { delete this.loading[view]; }
    })();
  }
  /** Fetch what is showing, then draw it. A slower answer to an older question is dropped. */
  async fill() {
    if (this.query.value.trim()) return this.search();
    const token = this.token = {}, view = this.view;
    try { await this.load(view); this.failure = null; } catch (error) { this.failure = error; }
    if (token === this.token && this.isOpen) this.render();
  }
  // Something changed in the project. Rows never shift under a pointer or the keyboard.
  changed() {
    if (!this.isOpen) return;
    clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => { if (!this.isOpen) return; if (this.inUse()) this.waiting = true; else { this.waiting = false; void this.fill(); } }, 500);
  }
  inUse() { return this.content.matches(':hover') || this.content.contains(document.activeElement) || document.activeElement === this.query && this.moved; }
  async search({more = false} = {}) {
    clearTimeout(this.searchTimer); this.searchTimer = null;
    const query = this.query.value.trim(), token = this.token = {};
    if (!query) { this.results = null; this.shown = SHOW; this.runWhenReady = false; this.render(); return this.fill(); }
    this.command.setAttribute('status', 'loading');
    try {
      if (!this.data.legacy) await this.legacy();
      const ask = kind => this.pages({query, kind, limit:kind === 'here' ? PAGE : SHOW, ...(this.boardId ? {boardId:this.boardId} : {})}, kind === 'here' ? HERE_MAX : this.shown);
      let kind = this.filter, found = await ask(kind);
      if (kind !== 'all' && !found.results.length) { kind = 'all'; if (found.counts?.all) found = await ask(kind); }
      if (token !== this.token || !this.isOpen) return;
      const old = this.data.legacy.filter(board => query.toLowerCase().split(/\s+/).every(word => board.title.toLowerCase().includes(word)))
        .map(board => ({type:'board', id:board.id, title:board.title, legacy:true, changed:board.changed, trail:[], match:{name:true}}));
      const counts = {...found.counts, all:(found.counts?.all || 0) + old.length, boards:(found.counts?.boards || 0) + old.length};
      const rows = [...(['all', 'boards'].includes(kind) ? old : []), ...found.results];
      this.filter = kind; this.failure = null;
      this.results = {query, rows, counts, terms:found.terms || [], words:found.words || [], more:Math.max(0, (counts[kind] || 0) - rows.length)};
    } catch (error) { if (token !== this.token) return; this.failure = error; }
    finally { if (token === this.token) this.command.setAttribute('status', 'idle'); }
    if (!this.isOpen) return;
    const first = more ? this.lists.find.querySelectorAll('a[data-nav-board]').length : 0;
    this.render({top:!more});
    // Enter pressed while the search was on its way opens the first result; more rows are gone on from where they start.
    if (this.runWhenReady) { this.runWhenReady = false; this.lists.find.querySelector('a[data-nav-board]')?.click(); }
    else this.highlight(this.lists.find.querySelectorAll('.navigator-go')[first]);
  }
  highlight(row) {
    const value = row?.closest('ui-command-item')?.getAttribute('value') ?? row?.getAttribute('value');
    if (value) requestAnimationFrame(() => { if (this.isOpen) { this.command.api?.setValue?.(value); this.moved = false; } });
  }

  // ---- Drawing ----
  render({top = false} = {}) {
    const finding = !!this.query.value.trim() && !!this.results, name = finding ? 'find' : this.view, list = this.lists[name], moved = this.showing !== name;
    this.showing = name;
    for (const [key, el] of Object.entries(this.lists)) this.place(key, el, key === name);
    this.drawViews(finding);
    const base = {boardId:this.boardId, unfolded:this.unfolded, open:this.openRuns, lit:this.selected};
    let html = null, said = '';
    if (this.failure) { html = failedMarkup(); said = 'The list could not be loaded.'; }
    else if (finding) { const {rows, terms, more, query, words, counts} = this.results; html = rows.length ? resultsMarkup(rows, {boardId:this.boardId, terms, more, listing:this.filter === 'here'}) : nothingMarkup(query, words); said = `${count(counts[this.filter] || 0, 'match', 'matches')}, last changed first`; }
    else if (name === 'recent' && this.data.recent) { html = recentMarkup(this.data.recent, base); said = `${count(this.data.recent.length, 'board')}, last changed first`; }
    else if (name === 'here' && this.data.here) { html = hereMarkup(this.data.here, base); said = `${this.data.here.length} on this board, last changed first`; }
    else if (name === 'tree' && this.data.graph) said = `${count(this.data.graph.boards.size, 'board')}, by name`;
    if (html !== null) this.draw(name === 'tree' ? this.lists.tree : list, html);
    if (name === 'tree') { if (html !== null) this.treeOf = null; else this.drawTree(); }
    this.pictures.watch();
    if (this.status.textContent !== said) this.status.textContent = said;
    const drawn = html !== null || name === 'tree' && !!this.data.graph;
    // A list that has just come up starts on its first row, as search results do.
    if (top || moved) this.fresh = true;
    if (drawn && this.fresh && !finding) { this.fresh = false; if (name !== 'tree') this.highlight(list.querySelector('.navigator-go')); }
    if (drawn && this.scrollTo != null) { this.content.scrollTop = this.scrollTo; this.scrollTo = null; }
    else if (top || moved) { this.content.scrollTop = 0; if (name === 'tree') list.querySelector('[data-current]')?.scrollIntoView({block:'nearest'}); }
    const here = finding && this.filter === 'here' && !this.failure;
    if (here || this.dimmed) this.board?.dim?.(here ? this.results.rows.flatMap(row => [row.id, row.match?.decorationId]).filter(Boolean) : null);
    this.dimmed = here;
  }
  // Only the list that shows is in the Command; the others keep their rows and pictures aside.
  place(name, el, shows) {
    el.hidden = !shows; if (name === 'tree') { this.commands.hidden = shows; return; }
    const home = shows ? this.commands : this.aside;
    if (el.parentNode !== home) try { home.moveBefore(el, null); } catch { home.append(el); }
  }
  // Keyed, so pictures, the highlight and the pointer's row stay put while the list changes around them.
  draw(el, html) { const template = document.createElement('template'); template.innerHTML = html; reconcileChildren(el, template.content); }
  // One segmented control: the views, or while finding, what to show of the matches with their counts.
  drawViews(finding) {
    const options = finding ? [['all', 'All'], ['boards', 'Boards'], ['items', 'Items'], ...(this.boardId ? [['here', 'This board']] : [])] : [['recent', 'Recent'], ...(this.boardId ? [['here', 'This board']] : []), ['tree', 'All boards']];
    const value = finding ? this.filter : this.view, off = key => finding && key !== 'all' && !this.results.counts[key];
    if (this.viewsFor !== finding) {
      this.viewsFor = finding;
      this.views.innerHTML = segmentedHTML({label:finding ? 'Show matches' : 'Show', value, items:options.map(([key, label]) => ({value:key, html:`${label}${finding ? '<span></span>' : ''}`, disabled:off(key), attrs:{[finding ? 'data-nav-filter' : 'data-nav-view']:key}}))});
      onSegmented(this.views.firstElementChild, next => {
        if (finding) { this.filter = next; this.shown = SHOW; void this.search(); }
        else { this.view = next; this.failure = null; this.render({top:true}); void this.fill(); }
      });
    }
    const control = this.views.firstElementChild;
    if (finding) for (const [key] of options) {
      const cell = control.querySelector(`[data-nav-filter="${key}"]`), text = String(this.results.counts[key] || 0), number = cell.querySelector('span');
      if (number.textContent !== text) number.textContent = text;
      cell.toggleAttribute('disabled', off(key));
    }
    setSegmented(control, value);
  }
  // The tree keeps its own state between draws; it is built again only when the boards themselves changed.
  drawTree() {
    const graph = this.data.graph, el = this.lists.tree; if (!graph) return;
    if (this.treeOf !== graph) {
      this.treeOf = graph; el.innerHTML = treeMarkup(graph, {expanded:this.expanded, currentId:this.boardId});
      this.tree = el.querySelector('ui-tree');
      this.tree?.addEventListener('valuechange', event => event.preventDefault());
      this.tree?.addEventListener('expandedchange', event => {
        const open = new Set(Array.isArray(event.detail?.value) ? event.detail.value : []);
        for (const item of this.tree.querySelectorAll('ui-tree-item[data-branch]')) { const value = item.getAttribute('value'); if (value?.startsWith('b:')) open.has(value) ? this.expanded.add(value.slice(2)) : this.expanded.delete(value.slice(2)); }
      });
    } else for (const time of el.querySelectorAll('time[datetime]')) { const text = ageLabels([time.dateTime])[0]?.main || ''; if (time.textContent !== text) time.textContent = text; }
  }
  // The board's selection lights its rows in This board; the first scrolls into view inside the panel only.
  syncSelection({scroll = false} = {}) {
    if (!this.isOpen || this.showing !== 'here') return;
    let first = null;
    for (const row of this.lists.here.querySelectorAll('[data-nav-point]')) { const on = this.selected.has(row.dataset.navPoint); row.classList.toggle('is-selected', on); if (on) first ||= row; }
    if (!scroll || !first || this.inUse()) return;
    const box = this.content.getBoundingClientRect(), rect = first.getBoundingClientRect();
    if (rect.top < box.top + 28) this.content.scrollTop += rect.top - box.top - 32; else if (rect.bottom > box.bottom) this.content.scrollTop += rect.bottom - box.bottom + 8;
  }

  // ---- Using it ----
  // Put words in the field from code.
  write(text) { this.setting = true; try { this.command.query = text; if (this.query.value !== text) this.query.value = text; } finally { this.setting = false; } }
  point(id) { if (id !== this.pointed) this.board?.point?.(this.pointed = id); }
  bindPanel() {
    this.pin.onclick = () => this.setDocked(!this.docked);
    // Our status line announces counts; the Command's own count announcement would say it twice.
    this.command.announcement = () => null;
    // While it is only showing, pressing something in it leaves the typing focus where it was.
    this.panel.addEventListener('mousedown', event => { if (this.state === 'peek' && !event.target.closest('.navigator-search')) event.preventDefault(); });
    this.query.addEventListener('focus', () => this.hold()); this.query.addEventListener('pointerdown', () => this.hold());
    this.command.addEventListener('querychange', event => {
      if (this.setting) return;
      this.hold(); this.moved = false;
      const text = String(event.detail?.value ?? '').trim();
      if (!this.results && text) this.filter = this.view === 'here' ? 'here' : 'all';
      this.shown = SHOW; this.token = {}; clearTimeout(this.searchTimer);
      // The field shows the new words once this event is over.
      if (text) this.searchTimer = setTimeout(() => this.search(), SEARCH_MS); else queueMicrotask(() => this.search());
    });
    this.command.addEventListener('valuechange', event => {
      this.moved = event.detail?.index > 0;
      // ↑ and ↓ through This board point its cards out, as the pointer does.
      if (document.activeElement === this.query && !this.content.matches(':hover')) requestAnimationFrame(() => this.point(this.commands.querySelector('[data-highlighted]')?.closest('[data-nav-point]')?.dataset.navPoint || null));
    });
    // Rows that open boards and items are links (follow); the others say here what they do.
    this.command.addEventListener('action', event => {
      const value = String(event.detail?.value ?? ''), at = value.indexOf(':'), kind = value.slice(0, at), id = value.slice(at + 1);
      const toggle = (set, key) => { set.has(key) ? set.delete(key) : set.add(key); this.render(); };
      if (kind === 'runs') { toggle(this.openRuns, id); if (this.openRuns.has(id)) this.showRun(id); }
      else if (kind === 'fold') { const before = this.commands.querySelector(`[data-nav-key="${CSS.escape(value)}"]`)?.previousElementSibling; toggle(this.unfolded, id); this.highlight(before?.isConnected ? before.nextElementSibling?.querySelector('.navigator-go') : this.commands.querySelector(`[data-nav-key="${CSS.escape(`section-${id}`)}"] .navigator-go`)); }
      else if (kind === 'try') { this.write(id); this.filter = 'all'; void this.search(); }
      else if (value === 'nav:more') { this.shown += SHOW * 2; void this.search({more:true}); }
      else if (value === 'nav:clear') { this.write(''); this.view = 'recent'; void this.search(); }
      else if (value === 'nav:retry') void this.fill();
    });
    this.content.addEventListener('click', event => {
      // The date sits above the row's link for its own hover text; a click there is still the row's.
      if (event.target.closest('.navigator-when')) { event.target.closest('.navigator-row').querySelector('.navigator-go').click(); return; }
      const link = event.target.closest('a[data-nav-board]');
      if (!link || event.target.closest('ui-tree-item-indicator') || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); void this.follow(link).catch(error => { this.status.textContent = error.message; });
    });
    this.content.addEventListener('pointerover', event => this.point(event.target.closest('[data-nav-point]')?.dataset.navPoint || null));
    this.content.addEventListener('pointerleave', () => { this.point(null); if (this.waiting) this.changed(); });
  }
  // Typing over a peek, with nothing else to type into, searches from the first character, and
  // no key acts on the board underneath. Space first does nothing; chords keep their meaning.
  // Also called for keys pressed in an opened item's own pages, which keep all but text.
  typed(event, {frame = false} = {}) {
    if (this.state !== 'peek' || event.metaKey || event.ctrlKey || event.altKey) return false;
    const target = frame ? event.target : document.activeElement, inside = this.panel.contains(target);
    if (target?.closest?.(TYPING) || this.blocked()) return false;
    const composing = event.isComposing || event.keyCode === 229 || event.key === 'Dead', text = composing || [...event.key || ''].length === 1;
    if (!text || event.key === ' ') {
      if (frame || inside || !(event.key === ' ' || /^(Arrow.+|Delete|Backspace|Enter)$/.test(event.key)) || this.toggles().includes(target) && event.key === 'Enter') return false;
      event.preventDefault(); event.stopImmediatePropagation(); return true;
    }
    event.stopImmediatePropagation();
    if (event.repeat) { event.preventDefault(); return true; }
    if (event.key === '/') { event.preventDefault(); void this.focusSearch(); return true; }
    this.hold(); this.query.focus({preventScroll:true}); this.query.setSelectionRange(this.query.value.length, this.query.value.length);
    // The browser types this character into the field just focused; from another page it cannot.
    if (frame && !composing) { event.preventDefault(); this.query.setRangeText(event.key, this.query.value.length, this.query.value.length, 'end'); this.query.dispatchEvent(new Event('input', {bubbles:true})); }
    return true;
  }
  // A run opened low in the list scrolls just enough to be seen, never past its own row.
  showRun(id) {
    const row = this.lists.recent.querySelector(`[data-nav-key="recent-${CSS.escape(id)}"]`), run = row?.querySelector('.navigator-run');
    if (!run) return;
    const box = this.content.getBoundingClientRect(), below = run.getBoundingClientRect().bottom + 8 - box.bottom, above = row.getBoundingClientRect().top - box.top - 32;
    if (below > 0 && above > 0) this.content.scrollTop += Math.min(below, above);
  }
  bindKeys() {
    this.query.addEventListener('keydown', event => {
      if (event.isComposing) return;
      const plain = !(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey), caretEnd = this.query.selectionStart === this.query.value.length;
      // All boards is a tree with its own keys: ↓ goes into it.
      if (event.key === 'ArrowDown' && plain && this.showing === 'tree') { event.preventDefault(); event.stopImmediatePropagation(); this.lists.tree.querySelector('[role=treeitem][tabindex="0"]')?.focus(); }
      // Enter before the results are here opens the first of them once they are.
      else if (event.key === 'Enter' && this.query.value.trim() && (this.searchTimer || this.results?.query !== this.query.value.trim())) { event.preventDefault(); event.stopImmediatePropagation(); this.runWhenReady = true; void this.search(); }
      // → and ← open and close the highlighted board's changes while there is no text for the caret to move in.
      else if (['ArrowRight', 'ArrowLeft'].includes(event.key) && plain && caretEnd && !this.query.value) {
        const run = this.commands.querySelector('[data-highlighted]')?.closest('.navigator-row')?.querySelector('[data-nav-open]');
        if (run && (run.getAttribute('aria-expanded') === 'true') === (event.key === 'ArrowLeft')) { event.preventDefault(); this.command.api?.run?.(run.getAttribute('value')); }
      }
    }, true);
    // The views and the tree own their keys; the Command around them must not hear them.
    this.views.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
    this.lists.tree.addEventListener('keydown', event => {
      if (event.key === 'Escape') return;
      if (event.key === 'ArrowUp' && event.target === this.lists.tree.querySelector('[role=treeitem]')) { event.preventDefault(); this.query.focus({preventScroll:true}); }
      event.stopPropagation();
    });
    document.addEventListener('keydown', event => {
      const active = document.activeElement, inside = this.panel.contains(active);
      // Escape with the focus inside is the SDK's (the field's text first, then the panel). A panel that is only
      // showing has no focus to go by, so it closes from anywhere.
      if (event.key === 'Escape' && this.state === 'peek' && !inside && !event.isComposing && !this.modalOpen()) { event.preventDefault(); event.stopImmediatePropagation(); this.hide(); }
      else if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key?.toLowerCase() === 'k') {
        if (active && !inside && active.closest?.(EDITING) || this.modalOpen()) return;
        event.preventDefault(); event.stopImmediatePropagation(); void this.focusSearch();
      }
    }, true);
  }
  // An item is shown on its board; a board opens, framing whatever changed there last.
  async follow(link) {
    const {navBoard:target, navRun, navPlacement, navDrawing} = link.dataset;
    const ids = navRun ? this.data.recent?.find(entry => entry.board.id === navRun)?.placementIds || [] : navPlacement ? [navPlacement] : [];
    await this.beforeNavigate();
    if (target === this.boardId && this.board) {
      if (!this.dockedNow()) this.hide({restoreFocus:false});
      if (navDrawing) return this.board.revealDrawing(navDrawing);
      return ids.length > 1 ? this.board.revealRun(ids) : ids.length ? this.board.reveal(ids[0]) : this.board.fit();
    }
    write(sessionStorage, this.runKey, ids.length > 1 || navDrawing ? {boardId:target, ids, drawing:navDrawing || null} : null);
    this.keep(); if (!this.dockedNow()) this.hide({restoreFocus:false});
    location.assign(link.href);
  }
  /** What a row asked this newly opened board to show; read once. */
  arrival() { const run = read(sessionStorage, this.runKey, null); write(sessionStorage, this.runKey, null); return run?.boardId === this.boardId ? run : null; }
}
