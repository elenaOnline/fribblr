import {sharedMenu, openMenu, menuItem, menuSeparator} from './popups.js';

export const MORE_SELECTION_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1"/><circle cx="10" cy="10" r="1"/><circle cx="16" cy="10" r="1"/></svg>';

// The selection bar's More menu, on a board and on Home: one UI SDK menu for the actions the bar has no room for
// (ui-sdk.md § Selection bar). The commands stay with WorkspaceBoard and Home; this only shows them. The shared menu
// helpers give it the app's Escape, Tab, focus return, outside press and window-edge rules.
export class SelectionActionsMenu {
  get open() { return !!this.ui?.root.open; }
  close() { if (this.open) this.ui.root.api.close(); }
  menu() {
    if (this.ui) return this.ui;
    const ui = this.ui = sharedMenu({id:'selection-actions-menu', label:'More selection actions', className:'selection-actions-menu'});
    ui.content.setAttribute('collision-padding', '8');
    ui.root.addEventListener('action', event => this.run?.(event.detail.value));
    ui.root.addEventListener('openchange', event => { if (!event.detail.value) this.anchor?.setAttribute('aria-expanded', 'false'); });
    return ui;
  }
  // entries: {action, label, shortcut, danger} or 'separator'. `event` is the press or key that opened it (where focus
  // starts); `attribute` also names each row by its action on another attribute (the bar's own `data-bulk`), and
  // `returnTo` is a selector that finds the button again if its bar re-renders while the menu is open.
  toggle({anchor, event, entries, run, context, attribute, returnTo}) {
    if (this.open && this.anchor === anchor) { this.close(); return; }
    const {root, content} = this.menu();
    this.run = run; this.anchor = anchor;
    content.dataset.selectionActions = context;
    content.innerHTML = entries.map(entry => entry === 'separator' ? menuSeparator : menuItem(entry.action, entry.label, {
      shortcut:entry.shortcut, destructive:entry.danger, className:entry.danger ? 'tk-danger' : '',
      attrs:`data-selection-action="${entry.action}"${attribute ? ` ${attribute}="${entry.action}"` : ''}`,
    })).join('');
    anchor.setAttribute('aria-expanded', 'true');
    openMenu(root, {anchor, event, returnTo});
  }
}
