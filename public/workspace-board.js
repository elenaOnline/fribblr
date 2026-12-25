import {closePanel, sidePanel} from "./side-panel.js";
import {setItemDisabled} from "./header-toolbar.js";
import {segmentedHTML,setSegmented,onSegmented,focusSegmented} from './ui-segmented.js';
import {followVisibility,setButtonOff,setPressed,onPress,setChoice,onChoose} from './ui-toolbar.js';
import {sharedMenu,openMenu,menuItem,menuLink,menuSeparator,menuRadioGroup,keyboardContextMenu,menuOpen,inPopup,openOnArrowDown,openOnChecked,focusAfterOutsidePress,placeInBoardOrder} from './popups.js';
import {widgetOwnsKey,sdkPopupOpen} from './ui-sdk.js';
import {tips,setTip,tipOuter} from './tips.js';
import {bindCommitShortcut,setCommitHint} from './interaction.js';
import {setViewScale} from "./view-scale.js";
import {DrawnCards} from "./drawn-cards.js";
import {swapFetch} from "./update-hold.js";
import {SelectionActionsMenu,MORE_SELECTION_ICON} from "./selection-actions.js";
import {ARRANGE_ICON,ArrangeMenu,arrangePositions} from "./arrange.js";
export {arrangePositions} from "./arrange.js";
import {bindDrawingPalette,colorDot,paletteMarkup} from './color-control.js';
import {drawingPalette,drawingColor} from './drawing-palette.js';
import {boardColorVariables,paperVariables,renderDrawingColor} from './theme-colors.js';
import {token} from './tokens.js';
import {boardSurfaces,surfacePoints} from './board-paint.js';
import {Whiteboard,decorationMarkup,decorationUnchanged,lineBox} from "./whiteboard.js";
import {decorationBounds,defaultArrowBend,resolveLine} from "./whiteboard-geometry.js";
import {containerDropAt,containerDropLabel,containerDropUnchanged,containerMemberFor,containerPlacementIds,expandContainerSelection} from "./containers.js";
import {completeGroups,containedOccurrences,includeGroupMembers,sameGroups,selectedGroups} from "./canvas-groups.js";
import {FeedbackController} from "./feedback.js";
import {newestBoardsFirst} from "./board-order.js";
import {orderIsSet, stepSequence} from "./reading-order.js";
import {reconcileChildren} from "./reconcile.js";
import {coverMarkup, observeCovers} from "./board-covers.js";
import {kindAttributes} from "./kinds.js";
import {KindLegend} from "./kind-legend.js";
import {BoardWidgets,widgetHost} from "./board-widgets.js";
import {eventFiles,hasFileDrag,validateImportFiles,importLayout,pdfSupported,pdfPreviewURL} from "./file-import.js";
import {CutIntent} from "./cut-intent.js";
import {MovementHistory} from "./movement-history.js";
import {applyOwnWrite} from "./own-writes.js";
import {targetsUnchanged} from "./structural-guard.js";
import {navigationGraph} from "./navigator-graph.js";
import {sameDayWords,lastChanged,planAges,layoutAges,applyAges,drawnObstacles,ageTip,ageName,ageTagHTML,holds} from "./age-tags.js";
import {exactTimeHTML,everyMinute} from "./relative-dates.js";
import {isMacPlatform,stepModifierLabel} from "./reader-keys.js";
import {snapBox,boundsOf,snapDisabled,GuideLayer} from "./snap-guides.js";
import {stackRanks,stackRef} from "./stacking.js";
import {CommentPins,COMMENT_ICON,refBox} from "./comment-pins.js";
import {CLIPBOARD_MIME,CLIPBOARD_PREFIX,clipboardBounds,clipboardBytes,readClipboard,externalClipboard} from "./clipboard.js";
import {EMOJI_STICKER_MIME,emojiSticker} from "./emoji-stickers.js";
import {openEmojiPicker} from "./emoji-picker.js";
import {copyCardPreview} from "./copy-preview.js";
// Keyboard focus on the board's items (UI SDK canvas norms).
import {BoardFocus,announce} from "./board-focus.js";
import {TypedWords} from "./typed-words.js";
import {fileVersion, fileVersions, modifiedTime, nearbyFileVersions, versionSheets} from "./version-stack.js";
import {
  WorkspaceClient,
  fieldFact,
  reviewFacts,
  escape as esc,
  resourceURL,
  remoteURL,
  destinationDialog,
  featureOnParentDialog,
  itemForm,
  makeDialog,
  confirmDialog,
  newBoardDialog,
  toast,
  showFailure,
} from "./workspace.js";
// A modal dialog (the app's own <dialog> or a UI SDK modal) pauses the board's keys.
const MODAL_OPEN = "dialog[open],ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]";
// The opened-Tinka step modifier: ⌥ on a Mac, Ctrl elsewhere (see reader-keys.js).
const MOD = stepModifierLabel(isMacPlatform());
const EDIT_TOOL_ICONS = {
  pointer: '<path d="M4 3.5l11.5 5-5 1.8-2 5z"/>',
  pan: '<path d="M5.5 9V6.5a1 1 0 012 0v2-3.6a1 1 0 012 0v3-4a1 1 0 012 0V8 5.4a1 1 0 012 0v5.1l.6-.8a1.2 1.2 0 012 1.2l-2 3.9a3 3 0 01-2.6 1.6h-2a4.6 4.6 0 01-4.2-2.8l-1.6-3.5a1.1 1.1 0 012-1z"/>',
  text: '<path d="M4.5 4.5h11M10 4.5v11.5M7.5 16h5"/>',
  sticky: '<path d="M4 4.5h12v7.8l-4 4H4zM12 16.3v-4h4"/>',
  container: '<rect x="3.5" y="3.5" width="13" height="13" rx="2"/><path d="M7 7.5h6M7 10.2h6M7 13h6"/>',
  rounded: '<rect x="3.5" y="4.5" width="13" height="11" rx="2.6"/>',
  arrow: '<path d="M4 15c2.2-5 5.5-7.3 11.5-8.8M11.5 4l4.1 2.2-2.3 4.2"/>',
  sticker: '<path d="M16.5 10a6.5 6.5 0 11-6.5-6.5A6.5 6.5 0 0116.5 10zM7.7 11.5a2.7 2.7 0 004.6 0M7.8 8.2h.1m4.2 0h.1"/>',
};
const EDIT_TOOLS_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1"/><circle cx="14" cy="6" r="3"/><path d="M6 11.5 9 16.5H3z"/><path d="M14 11.5v5M11.5 14h5"/></svg>';
// [name, tools, kind]: a "choice" group is the canvas's current tool (one pressed at a time, a ui-toggle-group);
// "actions" make something (ui-toolbar-buttons). The Navigation choice always keeps one pressed, Comment can be put down.
const EDIT_TOOL_GROUPS = [
  ["Navigation",[["pointer","Pointer","V"],["pan","Pan","H"]],"choice"],
  ["Draw",[["text","Text","T"],["sticky","Sticky note","S"],["container","Container"],["rounded","Rounded shape"],["arrow","Arrow"],["sticker","Sticker"]],"actions"],
  ["Feedback",[["comment","Comment","C"]],"choice"],
];
const $ = (id) => document.getElementById(id);
const tilePaperChoices=[
  ["#f6f7f1","Paper"],["#e4ebdc","Sage paper"],["#f1e8d5","Sand paper"],["#f1e0dc","Rose paper"],["#e7e4ee","Lilac paper"],
].map(([id,label])=>({id,label}));
const literalFill=id=>drawingColor(id,"fill","light");
function inspectorColorMarkup(label,value,role) {
  const panelId=`inspector-color-${crypto.randomUUID()}`;
  return `<button type="button" class="tk-btn tk-sm tk-tonal inspector-color-trigger" data-inspector-color aria-expanded="false" aria-controls="${panelId}">
    ${colorDot(value,role)}<span>${esc(label)}</span></button>
    <div id="${panelId}" class="text-format-controls inspector-color-palette" data-inspector-palette hidden></div>`;
}
// `clear` (with `canClear`) adds "Remove color" after the palette, as the background image has "Remove image": the board
// goes back to standing on the Background chosen in Appearance. It shows only while a colour is set.
// `capture` copies what the palette showed when it opened, so a save is checked against that and not against a later read.
function bindInspectorColor(host,{label,read,save,options,role,clear,canClear=()=>false,capture}) {
  const trigger=host.querySelector("[data-inspector-color]"),panel=host.querySelector("[data-inspector-palette]");
  panel.innerHTML=paletteMarkup(["fill"],{options,resolve:(id,_channel,theme)=>renderDrawingColor(literalFill(id),role,theme)})
    +(clear?'<button type="button" class="tk-btn tk-sm tk-tonal inspector-color-clear" data-inspector-clear data-tip="Show the Background chosen in Appearance">Remove color</button>':"");
  const remove=panel.querySelector("[data-inspector-clear]");
  if(remove)remove.hidden=!canClear();
  const palette=panel.querySelector("[data-color-swatches]");
  tips(panel);
  // The write in flight, if any: a choice made meanwhile is dropped (the palette then shows what was saved), and Remove
  // color waits for it, so a quick Remove after a choice still clears the colour.
  let writing=null,painted=read(),original=capture?.();
  const write=async run=>{
    writing=(async()=>{ try { await run(); } catch(error) { showFailure(error); } })();
    await writing;writing=null;sync(true);
  };
  const setValue=bindDrawingPalette(palette,{channel:"fill",label,value:painted,toValue:literalFill,previewRole:role,
    choose:async value=>{
      if(writing||value===read())return;
      await write(async()=>{ await save(value,original);original=capture?.(); });
    },
  });
  const sync=(force=false)=>{
    if(remove)remove.hidden=!canClear();
    const value=read();
    if(!force&&value===painted)return;
    painted=value;setValue(value);
    trigger.querySelector(".drawing-color-dot").outerHTML=colorDot(value,role);
  };
  if(remove)remove.onclick=async()=>{
    while(writing)await writing;
    if(canClear())await write(async()=>{ await clear(original);original=capture?.(); });
    // The button has gone with the colour: the palette closes and focus goes back to its trigger.
    toggle(false);trigger.focus({preventScroll:true});
  };
  const toggle=open=>{
    panel.hidden=!open;
    trigger.setAttribute("aria-expanded",String(open));
    if(open){
      original=capture?.();
      sync(true);
      (palette.querySelector("[data-swatch][data-checked]")||palette.querySelector("[data-swatch]"))?.focus({preventScroll:true});
    }
  };
  trigger.onclick=()=>toggle(panel.hidden);
  panel.addEventListener("keydown",event=>{
    if(event.key!=="Escape")return;
    event.preventDefault();event.stopPropagation();toggle(false);trigger.focus({preventScroll:true});
  });
  return sync;
}
// Every placement is still active on the latest board with the geometry an
// arrangement action started from.
const placementsUnchanged = (latest, placements) => placements.every(p => {
  const saved = latest.placements?.find(q => q.id === p.id);
  return saved && !saved.removedAt && !saved.deletedAt && (saved.archivedAt ?? null) === (p.archivedAt ?? null) &&
    ["x","y","width","height"].every(key => saved[key] === p[key]);
});
const tileResizeEdges = ["n","ne","e","se","s","sw","w","nw"]
  .map(edge => `<span class="workspace-card-edge" data-resize-edge="${edge}" aria-hidden="true"></span>`).join("");
function resizePlacementBox(p, edge, dx, dy) {
  const shrinkLeft = edge.includes("w"), shrinkTop = edge.includes("n");
  const icon = p.presentation?.mode === "icon";
  const limit = (value, current, minimum) => Math.max(Math.min(minimum,current),Math.min(100000,Math.round(value)));
  const width = /[we]/.test(edge) ? limit(p.width + (shrinkLeft ? -dx : dx),p.width,icon ? 190 : 160) : p.width;
  const height = /[ns]/.test(edge) ? limit(p.height + (shrinkTop ? -dy : dy),p.height,icon ? 90 : 120) : p.height;
  return { x:shrinkLeft ? p.x+p.width-width : p.x, y:shrinkTop ? p.y+p.height-height : p.y, width, height };
}
// A toolbar inside a card (board-focus.js § Toolbars inside an item): every control but the first enabled one leaves
// the Tab order in the markup, so the toolbar is one Tab stop from the start.
function rovingMarkup(html) {
  let lead = false;
  return html.replace(/<(button|a)\b([^>]*)>/g, (tag, name, rest) => {
    if (/\btabindex=/.test(rest)) return tag;
    if (!lead && !/\sdisabled\b/.test(rest)) { lead = true; return tag; }
    return `<${name} tabindex="-1"${rest}>`;
  });
}
export class WorkspaceBoard {
  constructor(config, snapshot, hooks) {
    this.config = config;
    this.snapshot = snapshot;
    this.hooks = hooks;
    // Tinka item links (the same /boards/BOARD/#items/PLACEMENT form tool results give).
    hooks.itemLink ??= (placement, item, board = this.snapshot) => placement?.id && board?.id
      ? `${location.origin}/boards/${encodeURIComponent(board.id)}/#items/${encodeURIComponent(placement.id)}` : null;
    this.client = new WorkspaceClient(config, snapshot.revision,{readOnly:!!hooks.viewOnly});
    this.history = new MovementHistory(this.client,config.workspaceId,() => this.updateHistoryControls());
    this.client.onState = () => { this.updateHistoryControls(); this.hooks.liveReady?.(); };
    this.arranging = 0;
    this.arranged = Promise.resolve();
    this.unsent = 0;
    // A drop that still waits its turn exists only here: leaving asks first.
    window.addEventListener("beforeunload", event => { if (this.unsent) event.preventDefault(); });
    this.dropped = new WeakMap(); // A record shown where it was dropped -> the saved record.
    this.client.onWritten = receipt => { this.snapshot = applyOwnWrite(this.snapshot,receipt,record => this.dropped.get(record) || record); };
    this.selection = new Set();
    this.selectedFileVersions = new Map();
    // Drawn elements selected with cards (a mixed group) share Whiteboard's decorationSelection.
    this.decorationSelection = new Set();
    this.mixedGroup = false;
    this.guides = new GuideLayer();
    this.cutIntent = new CutIntent(config.workspaceId,snapshot.workspaceId,()=>this.syncCutMarks());
    this.filters = {
      favorites: false,
      archive: false,
    };
    this.gridSort = "board"; this.gridSortKey = `tinka/${config.workspaceId}/${snapshot.id}/grid-sort`;
    try { const sort = localStorage.getItem(this.gridSortKey); if (["changed", "name"].includes(sort)) this.gridSort = sort; } catch {}
    this.mode = "canvas";
    try {
      const stored = localStorage.getItem(
        `tinka/${config.workspaceId}/${snapshot.id}/layout`,
      );
      if (["grid", "canvas"].includes(stored)) this.mode = stored;
    } catch {}
    this.draftKey = `tinka/${config.workspaceId}/item-review-drafts`;
    let drafts = {};
    try {
      drafts = JSON.parse(localStorage.getItem(this.draftKey) || "{}");
    } catch {}
    this.pendingReview = new Map(Object.entries(drafts));
    this.reviewBaselineKey = `${this.draftKey}/baselines`;
    let baselines = {};
    try { baselines = JSON.parse(localStorage.getItem(this.reviewBaselineKey) || '{}'); } catch {}
    this.reviewBaselines = new Map(Object.entries(baselines));
    this.inFlightReview = new Map();
    this.saving = false;
    this.savePromise = null;
    this.surface = "content";
    this.activeDecoration = null;
    // One Tab stop for the board's items, arrows between them (board-focus.js).
    this.boardFocus = new BoardFocus(this);
    // What the canvas draws, and which pages run.
    this.drawnCards = new DrawnCards({ world:$("world"),
      pinned:id => this.documentEditing?.placementId === id || !!this.pointerGesture && (this.selection.has(id) || this.decorationSelection.has(id)),
      ask:async input => { const response = await fetch(`/api/boards/${encodeURIComponent(this.snapshot.id)}/pictures`, {method:"POST", headers:{"Content-Type":"application/json","x-tinka-workspace":this.config.workspaceId}, body:JSON.stringify({...input, versions:Object.fromEntries(this.selectedFileVersions)})}); if (!response.ok) throw new Error(`No pictures (${response.status}).`); return response.json(); } });
  }
  adapt(snapshot = this.snapshot) {
    this.snapshot = snapshot;
    this.client.revision = Math.max(this.client.revision, snapshot.revision);
    const items = snapshot.items || {},
      byId = new Map(snapshot.placements.map((p) => [p.id, p]));
    for (const [id, version] of this.selectedFileVersions) {
      const p = byId.get(id);
      if (!p || p.removedAt || p.deletedAt || !fileVersion(items[p.itemId], version))
        this.selectedFileVersions.delete(id);
    }
    // Replays and external moves can detach selected placements. Keep valid
    // selections, including filtered/archived ones, but never count absent cards.
    for (const id of this.selection) {
      const p = byId.get(id), item = items[p?.itemId];
      if (!p || p.removedAt || p.deletedAt || !item || item.deletedAt) this.selection.delete(id);
    }
    const placements = [
      ...(snapshot.reviewOrder || []).map((id) => byId.get(id)).filter(Boolean),
      ...snapshot.placements.filter(
        (p) => !snapshot.reviewOrder.includes(p.id),
      ),
    ].filter((p) => !p.removedAt && !p.deletedAt);
    const roundMap = new Map(
      (snapshot.rounds || []).map((r, i) => [
        r.id,
        {
          ...r,
          concepts: [],
          number: r.number || String(i + 1).padStart(2, "0"),
        },
      ]),
    );
    const revisions = {};
    const notes = {};
    for (const p of placements) {
      const item = items[p.itemId];
      if (!item || item.deletedAt) continue;
      const archived = !!(p.archivedAt || item.archivedAt);
      if (this.filters.archive ? !archived : archived) continue;
      if (this.filters.favorites && !item.review?.star) continue;
      const roundId = p.roundId || item.legacy?.roundId || "items";
      if (!roundMap.has(roundId))
        roundMap.set(roundId, {
          id: roundId,
          number: "",
          title: roundId === "items" ? "On this board" : roundId,
          concepts: [],
        });
      const key = `items/${p.id}`;
      const concept = {
        id: p.id,
        key,
        name: item.title,
        description: item.description,
        number:
          item.number ||
          item.legacy?.number ||
          String(roundMap.get(roundId).concepts.length + 1).padStart(2, "0"),
        shownNumber: item.number ?? item.legacy?.number ?? "",
        graphItem: item,
        placement: p,
        kind: item.content?.kind || "text",
        hint: item.hint || item.build?.message || "",
        category: item.category || item.content?.kind || (item.childBoardId ? "Board" : "Idea"),
      };
      roundMap.get(roundId).concepts.push(concept);
      notes[key] = {
        ...(item.review || {}),
        ...(this.pendingReview.get(item.id) || {}),
      };
      revisions[key] = this.revisionsFor(item);
    }
    const owner = items[snapshot.ownerItemId];
    if (owner)
      notes[`owner/${owner.id}`] = {
        ...(owner.review || {}),
        ...(this.pendingReview.get(owner.id) || {}),
      };
    return {
      ...snapshot,
      rounds: [...roundMap.values()].filter((r) => r.concepts.length),
      revisions,
      graphNotes: notes,
    };
  }
  mount() {
    document.body.classList.add("workspace-board");
    $("viewport").setAttribute(
      "aria-label",
      "Board canvas: scroll or arrow keys to pan, pinch or Control-scroll to zoom, plus and minus zoom, 0 shows 100%; Tab to the items, then arrow keys go to the nearest item that way, Option or Alt with an arrow moves it, Space selects it, Enter opens it or goes into a container and Escape comes back out; drag a card to move it or drop it into a board",
    );
    $("help-panel").innerHTML =
      "<strong>Make yourself at home.</strong> Scroll with your mouse or trackpad, or swipe the background on a touch screen, to move around Canvas; Shift-scroll moves sideways. Pinch, or hold Control or ⌘ while scrolling, to zoom. Drag a card’s body to move it; drop inside a highlighted board to move the item into it. Escape cancels a drag. Notes and buttons keep their usual behavior. A click opens a preview. Tab to the board’s items, then use the arrow keys to go to the nearest item that way; Option (Alt) with an arrow moves the focused item, and anything selected or grouped with it, 1 unit, 10 with Shift. Space selects the focused item and Enter opens it. Enter goes into a container, the arrows then move among its contents, Option with an arrow moves one to another place in it, and Escape comes back out. Drag a card’s corner to resize it, or focus the corner and use the arrow keys. Move… in the selection toolbar also moves items into boards. Double-click text or a region label to edit it. Grid starts in board order, with newer boards first; sort it by Last changed or Name without changing the board. The tag on a card’s top edge says when it last changed; the newest is marked, and pointing at a tag gives the exact time. Open an item to try it, then step with Previous, Next or the dots. Escape returns here. Stars and notes follow the item across references.";
    const bar = document.createElement("section");
    $("help-panel").append(" Use ⌘/Ctrl-X to cut selected items, then paste on another board to move them together. Originals stay safe until paste succeeds. Escape or ⌘/Ctrl-Z cancels a pending cut; text fields keep their normal cut.");
    $("help-panel").append(" Copy selected items with ⌘/Ctrl-C, then paste here or in another board with ⌘/Ctrl-V. Copies retain their arrangement and use the same files. A pasted link gets a saved representation; pasted text becomes a document. Undo also reverses paste. Text fields keep their normal clipboard.");
    $("help-panel").append(" Select several cards and drag a selected card to carry them together, into a board or onto Parent. An unselected card, resize or held cover child still acts alone.");
    $("help-panel").append(" With a mouse or pen, drag a box on empty Canvas space to select cards. Hold Shift when starting to add to your selection; Escape cancels. An empty click clears selection. Unused colored-region interiors also work; use a region’s label or border to move it. Touch keeps swiping and pinching.");
    $("help-panel").append(" The bottom name bar also drags; a title click opens the item. Hover a card for its toolbar and selection circle; Shift- or ⌘/Ctrl-click adds it to the selection. Right-click a card for a short menu; Details… (⌘/Ctrl-I) opens the Inspector with notes and appearance. Use ⌘/Ctrl-Z to undo movement and Shift-⌘/Ctrl-Z to redo, or use Undo/Redo in the top bar or Inspector. This tab remembers movements across boards; text fields keep their own undo. Delete or Backspace removes the visible selection from this board; ⌘/Ctrl-Z restores it. New-board creation and canonical deletion are outside movement history.");
    bar.id = "workspace-toolbar";
    bar.className = "workspace-toolbar";
    bar.setAttribute("aria-label", "Organize this board");
    bar.innerHTML = `${segmentedHTML({ label: "Layout", className: "workspace-segments", items: [{ value: "grid", label: "Grid", attrs: { "data-mode": "grid" } }, { value: "canvas", label: "Canvas", attrs: { "data-mode": "canvas" } }] })}<button id="workspace-favorites" aria-pressed="false">☆ Favorites</button><button id="workspace-archive" aria-pressed="false">Archive</button><button id="workspace-owner" hidden>Open primary content</button><button id="workspace-retry-drafts" hidden>Retry unsaved feedback</button><button id="workspace-recover-text" hidden>Recover unsaved text</button>`;
    $("board-info").prepend(bar);
    const add = document.createElement("button");
    add.id = "workspace-add";
    add.type = "button";
    add.className = "tk-btn tk-primary chrome-add";
    add.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg><span class="chrome-add-label">Add</span>';
    add.setAttribute("aria-label", "Add");
    add.dataset.tip = "Add text, shapes, arrows, items and boards";
    const actions = $("chrome-actions");
    const quick = document.createElement("span");
    quick.className = "chrome-history";
    quick.innerHTML = '<button type="button" id="chrome-undo" class="tk-btn tk-icon" aria-label="Undo" aria-keyshortcuts="Meta+Z Control+Z" data-tip="Undo" disabled><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 4 8.5 7.5 12"/><path d="M4.5 8.5H12a4 4 0 0 1 0 8H9"/></svg></button><button type="button" id="chrome-redo" class="tk-btn tk-icon" aria-label="Redo" aria-keyshortcuts="Shift+Meta+Z Control+Shift+Z" data-tip="Redo" disabled><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5 16 8.5 12.5 12"/><path d="M15.5 8.5H8a4 4 0 0 0 0 8h3"/></svg></button>';
    // Beside the Inspector toggle's outermost wrapper (toolbar part, tooltip trigger), never inside it.
    tipOuter($("board-info-toggle")).before(quick);
    // Add opens the shared Add menu (popups.js): an item of the "Board actions" toolbar whose button is the menu's
    // trigger (<ui-toolbar-button><ui-menu-trigger for=…><button>). The wrappers are display:contents, so the button lays
    // out as before; the SDK writes aria-haspopup, aria-expanded, aria-controls and the open keys (↓ too) onto it.
    const addPart = document.createElement("ui-toolbar-button"), addTrigger = document.createElement("ui-menu-trigger");
    addTrigger.setAttribute("for", "workspace-add-menu");
    addTrigger.append(add);
    addPart.append(addTrigger);
    actions.append(addPart);
    tips(actions);
    this.addMenuElement();
    this.installEditTools();
    const history = document.createElement("div");
    history.className = "workspace-history-actions";
    history.innerHTML = '<button type="button" id="workspace-undo" aria-keyshortcuts="Meta+Z Control+Z" disabled>Undo</button><button type="button" id="workspace-redo" aria-keyshortcuts="Shift+Meta+Z Control+Shift+Z" disabled>Redo</button>';
    bar.append(history);
    this.installClipboard(bar);
    this.installFileDrop();
    // Clicked controls are explicit commands: focus inside the Inspector never blocks them.
    $("workspace-undo").onclick = () => this.replayMovement("undo", {explicit:true});
    $("workspace-redo").onclick = () => this.replayMovement("redo", {explicit:true});
    $("chrome-undo").onclick = () => this.replayMovement("undo", {explicit:true});
    $("chrome-redo").onclick = () => this.replayMovement("redo", {explicit:true});
    this.updateHistoryControls();
    if (!this.hooks.viewOnly) {
      this.installKeyQueue();
      this.installBoardCommands(bar);
    }
    document.addEventListener("keydown", e => {
      if (this.hooks.viewOnly || !(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== "z" ||
          e.target.closest("input,textarea,select,[contenteditable],[role=dialog]") || document.querySelector(MODAL_OPEN) || inPopup(e)) return;
      // Browser text editing keeps its own undo; movement replay is available
      // only when no pointer gesture or operation is still being committed.
      e.preventDefault(); e.stopImmediatePropagation();
      if (this.pointerGesture || this.decorationGesture || this.movePending || this.historyBusy || this.pasteBusy || this.history?.busy || this.arranging || this.client.pendingWrites || this.saving) return;
      if (!e.shiftKey && this.cutIntent.active()) { this.cancelCut(); return; }
      this.replayMovement(e.shiftKey ? "redo" : "undo");
    }, true);
    const selected = document.createElement("ui-toolbar");
    selected.id = "workspace-selection";
    selected.className = "workspace-selection";
    selected.hidden = true;
    selected.setAttribute("aria-label", "Selected placements");
    $("canvas-header").after(selected);
    followVisibility(selected);
    onSegmented(bar.querySelector(".workspace-segments"), (mode) => this.setMode(mode));
    for (const [id, key] of [
      ["workspace-favorites", "favorites"],
      ["workspace-archive", "archive"],
    ])
      $(id).onclick = () => {
        this.filters[key] = !this.filters[key];
        $(id).setAttribute("aria-pressed", this.filters[key]);
        this.selection.clear();
        this.rebuild();
      };
    // Shift-, ⌘- or Ctrl-click toggles an occurrence in the selection.
    document.addEventListener("click", e => {
      if (!(e.shiftKey || e.metaKey || e.ctrlKey) || e.altKey || e.button !== 0) return;
      const card = e.target.closest("#world .workspace-card[data-placement]");
      if (!card || e.target.closest("[data-w],input,textarea,select,a[href],[contenteditable],[data-placement-select],[data-item-controls],.workspace-file-versions,.workspace-tile-toolbar,.workspace-resize,[data-resize-edge]")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const id = card.dataset.placement;
      this.toggleOccurrence({placementId:id});
    }, true);
    document.addEventListener("click", (e) => {
      const select = e.target.closest("[data-placement-select]"),
        context = e.target.closest("[data-item-controls]"),
        edit = e.target.closest("[data-edit-item]"),
        child = e.target.closest("[data-child-board]");
      if (select) {
        const id = select.dataset.placementSelect;
        this.toggleOccurrence({placementId:id});
      }
      const versions = e.target.closest("#world [data-file-version-menu]");
      if (versions) { e.preventDefault(); this.versionMenu(versions, e); return; }
      const editDocument = e.target.closest("[data-edit-document-item]");
      if (editDocument) { e.preventDefault(); this.editDocument(editDocument.dataset.editDocumentItem); return; }
      const feedback = e.target.closest("[data-item-feedback]");
      if (feedback) this.feedback.open({itemId:feedback.dataset.itemFeedback,returnFocus:feedback});
      const vote = e.target.closest("[data-item-vote]");
      if (vote) this.feedback.openVote({itemId:vote.dataset.itemVote,anchor:vote,returnFocus:vote});
      if (context) { if(context.dataset.controlsFocus === 'menu'){if(this.tileMenuPlacement===context.dataset.itemControls)this.closeTileMenu();else this.tileMenu(context.dataset.itemControls,null,context,e);}else this.itemControls(context.dataset.itemControls, context.dataset.controlsFocus); }
      if (edit)
        itemForm(this.client, {
          item: this.snapshot.items[edit.dataset.editItem],
          refresh: () => this.refresh(),
        });
      if (child) this.navigate(child.dataset.childBoard, child.closest("[data-placement]")?.dataset.placement);
    });
    // The Grid's sort. It re-renders the control that is still handling the choice, so it waits for that to finish.
    $("world").addEventListener("valuechange", event => {
      const sort = event.target.closest?.(".workspace-grid-sort") && event.detail.value;
      if (sort) queueMicrotask(() => this.setGridSort(sort));
    }, true);
    $("workspace-retry-drafts").hidden = !this.pendingReview.size;
    $("workspace-retry-drafts").onclick = () => this.saveReview([], {});
    window.addEventListener("pagehide", () => { this.persistDrafts(); this.whiteboard?.persistDrafts(); });
    everyMinute(() => this.syncAges({ refresh:true }));
    if (!this.hooks.viewOnly) this.typed = new TypedWords(this.config.workspaceId, `board:${this.snapshot.id}`);
    if (!this.hooks.viewOnly) this.pressFocus();
    this.whiteboard = new Whiteboard(this);
    this.whiteboard.mount();
    if (!this.hooks.viewOnly) {
      this.pointer();
      this.canvasEditing();
    }
    document.addEventListener("focusout", () => queueMicrotask(() => { this.drainGeometryRefresh(); this.hooks.liveReady?.(); }));
    this.feedback = new FeedbackController({client:this.client,getBoard:()=>this.snapshot,
      getRenderedBoard:()=>this.whiteboard?.renderedBoard() || this.snapshot,
      getOverrides:()=>this.whiteboard?.overrides,
      getOrigin:()=>this.origin,screenToCanvas:point=>this.canvasPoint(point),
      getMode:()=>this.mode,refresh:()=>this.refresh({saveReview:false})});
    this.feedback.typed=()=>this.typed;
    this.feedback.mount({toolbar:bar,world:$("world"),viewport:$("viewport")});
    this.feedback.reload().catch(error=>console.warn("Feedback unavailable:",error.message));
    // The Comment tool: pins, the comments layer menu and Send to agent.
    if (!this.hooks.viewOnly) { this.commentPins = new CommentPins(this); this.commentPins.mount(); this.commentPins.reload(); }
    // Pointing mode (P): type to the agent and point at the board at the same time (pointing-mode.js).
    if (!this.hooks.viewOnly) import("./pointing-mode.js").then(m => m.mountPointing(this)).catch(error => console.warn("Pointing unavailable:", error.message));
    this.arrangeInspector(bar);
    this.setMode(this.mode, false);
    this.loadCrumb();
    if (!this.hooks.viewOnly) import("./typed-return.js").then(m => m.installTypedReturn(this)).catch(error => console.warn("Typed words not checked:", error.message));
    $("workspace-owner").hidden =
      !this.snapshot.items[this.snapshot.ownerItemId]?.content;
    $("workspace-owner").onclick = () => this.hooks.openOwner();
  }
  // The board Inspector matches the opened Tinka's Inspector: the board's identity
  // first, then labelled sections in one body with one left edge (see calm.css).
  arrangeInspector(bar) {
    const panel = $("board-info");
    const section = (title, note, nodes, cls = "") => {
      const el = document.createElement("section");
      el.className = `inspector-sec ${cls}`.trim();
      const id = `board-info-${cls.replace(/^inspector-/, "")}-heading`;
      el.setAttribute("aria-labelledby", id);
      el.innerHTML = `<h3 id="${id}">${esc(title)}${note ? ` <span>${esc(note)}</span>` : ""}</h3>`;
      nodes.filter(Boolean).forEach(node => el.append(node));
      return el;
    };
    const row = (cls, nodes) => {
      const el = document.createElement("div"); el.className = `inspector-row ${cls}`.trim();
      nodes.filter(Boolean).forEach(node => el.append(node));
      return el;
    };
    // A labelled full-width choice (Layout, Pattern): the label names the control.
    const choice = (label, seg) => {
      if (!seg) return null;
      const el = document.createElement("div"); el.className = "inspector-choice";
      const name = document.createElement("span"); name.className = "inspector-choice-label"; name.textContent = label; name.setAttribute("aria-hidden", "true");
      seg.setAttribute("aria-label", seg.getAttribute("aria-label") || label);
      el.append(name, seg);
      return el;
    };
    const pick = selector => bar.querySelector(selector) || panel.querySelector(selector);
    // Show the board's current background, whether this panel is built before or after it loads.
    const patternHost = document.createElement("div");
    patternHost.innerHTML = segmentedHTML({ label: "Pattern", className: "canvas-pattern", value: $("viewport")?.dataset.canvasPattern || "plain", items: ["dots", "grid", "plain"].map(v => ({ value: v, label: v[0].toUpperCase() + v.slice(1), attrs: { "data-canvas-pattern": v } })) });
    const pattern = patternHost.firstElementChild;
    const segments = pick(".workspace-segments");
    // (the Layout control is already a segmented control, named in the bar's markup)
    const tonal = nodes => nodes.filter(Boolean).forEach(node => (node.matches("button") ? [node] : [...node.querySelectorAll("button")]).forEach(button => button.classList.add("tk-btn", "tk-sm", "tk-tonal")));
    const toggles = [pick("#workspace-favorites"), pick("#workspace-archive")];
    tonal(toggles);
    const edits = [pick(".workspace-history-actions"), pick(".workspace-clipboard-actions"), pick("#workspace-owner"), pick("#workspace-retry-drafts"), pick("#workspace-recover-text")];
    tonal(edits);
    const boardBackground = document.createElement("div"); boardBackground.className = "inspector-background";
    // With no authored colour a board stands on the ground; the swatch shows the ground (desk, white or dark).
    const storedColor = () => this.snapshot.background?.color || token("--ground").toLowerCase();
    boardBackground.innerHTML = `${inspectorColorMarkup("Board color",storedColor(),"board")}<button type="button" class="tk-btn tk-sm tk-tonal" data-background-image>Background image…</button>`;
    this.boardColorSync=bindInspectorColor(boardBackground,{label:"Board color palette",read:storedColor,role:"board",
      capture:()=>structuredClone({id:this.snapshot.id,...(Object.hasOwn(this.snapshot,'background')?{background:this.snapshot.background}:{})}),
      save:(color,original)=>this.saveBackground({...original.background,color},original),
      canClear:()=>!!this.snapshot.background?.color,
      clear:original=>{const {color,...background}=original.background||{};return this.saveBackground(background,original);}});
    const image = boardBackground.querySelector("[data-background-image]");
    image.onclick = () => this.backgroundImageDialog(image);
    // Board color and Background image… are drawn as the Filter row is, so they are one toolbar too (one Tab stop, ←/→
    // along it with wrap, Home/End). Board color's palette opens under the row, outside the toolbar, so its own arrows
    // stay its own; Escape there comes back to Board color.
    const backgroundBar = document.createElement("ui-toolbar");
    backgroundBar.className = "inspector-row inspector-background-row";
    backgroundBar.setAttribute("aria-label", "Board background");
    for (const button of [boardBackground.querySelector("[data-inspector-color]"), image]) { const part = document.createElement("ui-toolbar-button"); button.before(part); part.append(button); }
    backgroundBar.append(...boardBackground.querySelectorAll(":scope > ui-toolbar-button"));
    boardBackground.prepend(backgroundBar);
    // "Pattern", not "Background": Background is the ground in Appearance (fribblr).
    const view = section("View", "", [choice("Layout", segments), choice("Pattern", pattern), boardBackground], "inspector-view");
    // Favorites / Archive: one toolbar (one Tab stop, arrows along it), as the same row on Home.
    const filterBar = document.createElement("ui-toolbar");
    filterBar.className = "inspector-row inspector-toggles";
    filterBar.setAttribute("aria-label", "Filter items");
    for (const button of toggles.filter(Boolean)) { const part = document.createElement("ui-toolbar-button"); part.append(button); filterBar.append(part); }
    const filter = section("Filter", "", [filterBar], "inspector-filter");
    const order = document.createElement("button"); order.type = "button"; order.className = "tk-btn tk-sm tk-tonal";
    order.textContent = "Comparison order…"; order.onclick = () => this.orderForm();
    // The Edit and Feedback rows are drawn as the Filter row is, so they behave as it does: one toolbar each, named by
    // its heading (one Tab stop, ←/→ along it with wrap, Home/End). A button that is hidden (Retry unsaved feedback,
    // Recover unsaved text, Open primary content) or disabled (Undo with nothing to undo) leaves the arrow order
    // (followVisibility); their own modules still find them by id and write `disabled` as before.
    const toolbarRow = (cls, heading, nodes) => {
      const el = document.createElement("ui-toolbar");
      el.className = `inspector-row ${cls}`;
      el.setAttribute("aria-labelledby", `board-info-${heading}-heading`);
      nodes.filter(Boolean).forEach(node => el.append(node));
      // Right around the button, inside any tooltip trigger (which stays the outermost wrapper, ui-sdk.md § Tooltips).
      const off = [];
      for (const button of el.querySelectorAll("button")) { const part = document.createElement("ui-toolbar-button"); button.before(part); part.append(button); if (button.disabled) off.push(button); }
      followVisibility(el);
      for (const button of off) setButtonOff(button, true);
      return el;
    };
    const edit = section("Edit", "", [toolbarRow("inspector-edit-row", "edit", [...edits, order])], "inspector-edit");
    // Feedback: board-wide Comments as one full-width row (as in the opened Tinka's
    // Inspector), anything else the feedback controls add, and notes export.
    const comments = pick("[data-feedback-toggle]");
    comments?.classList.add("tk-btn", "inspector-row-btn");
    const extra = [...bar.children].filter(node => !node.matches?.(".inspector-sec,#workspace-keyboard-shortcuts,[data-feedback-toggle]"));
    const exporter = $("export"); exporter?.classList.add("tk-btn", "tk-sm", "tk-tonal");
    const copy = document.createElement("button"); copy.type = "button"; copy.className = "tk-btn tk-sm tk-tonal";
    copy.textContent = "Copy notes as Markdown"; copy.setAttribute("aria-keyshortcuts", "Shift+Meta+C Control+Shift+C"); copy.onclick = () => this.copyNotes();
    const feedback = section("Feedback", "", [toolbarRow("inspector-feedback-row", "feedback", [comments, ...extra, exporter, copy])], "inspector-feedback");
    const appearance = section("Appearance", "this browser", [row("", [panel.querySelector(".appearance-control")])], "inspector-appearance");
    const guide = pick("#workspace-keyboard-shortcuts"); guide?.classList.add("tk-btn", "tk-sm", "tk-tonal");
    const help = section("Help", "", [panel.querySelector(".board-help"), row("", [guide])], "inspector-help");
    bar.replaceChildren(view, filter, edit, feedback, appearance, help);
    // Identity: the board's name, what it holds and its description, like a Tinka's.
    const identity = document.createElement("div"); identity.className = "inspector-title board-info-identity";
    const name = document.createElement("h2"); name.id = "board-info-heading";
    const syncName = () => { name.textContent = $("board-title")?.textContent || "Board"; };
    syncName(); new MutationObserver(syncName).observe($("board-title"), { childList: true, characterData: true, subtree: true });
    const meta = panel.querySelector(".info-meta");
    identity.append(name, ...(meta ? [meta] : []));
    const description = $("board-description"); description?.classList.add("inspector-desc");
    const body = document.createElement("div"); body.className = "calm-side-body board-info-body";
    body.append(identity, ...(description ? [description] : []), bar);
    panel.querySelector("#board-info-heading:not(h2)")?.remove();
    panel.querySelector(".info-actions")?.remove();
    const head = panel.querySelector(".calm-side-head");
    panel.prepend(...(head ? [head] : []), body);
  }
  revisionsFor(item) {
    return [...fileVersions(item), ...(item.revisions || []).map((v, i) => ({
      ...v,
      id: v.id || `revision-${i + 1}`,
      name: v.name || v.title || `Revision ${i + 1}`,
      graphRevision: v,
    }))];
  }
  displayedFileVersion(concept) {
    const item = concept.graphItem;
    return fileVersion(item, this.selectedFileVersions.get(concept.placement?.id)) || fileVersion(item);
  }
  stepFileVersion(button) {
    const card = button.closest("[data-placement]");
    const concept = this.hooks.concepts().find(c => c.placement?.id === card?.dataset.placement);
    if (!concept || button.getAttribute("aria-disabled") === "true") return;
    const current = this.displayedFileVersion(concept);
    const target = nearbyFileVersions(concept.graphItem, current?.id)[button.dataset.fileVersionStep];
    if (!target) return;
    this.selectedFileVersions.set(concept.placement.id, target.id);
    this.build([concept], card);
  }
  // A version stack's versions as a menu of radio items, one shared menu at the end of <body> for every card (popups.js):
  // choosing one shows it on this card, as the arrows do, and closes the menu. A Menu rather than a Select: one list
  // serves every card's trigger, which are rebuilt with their cards (ui-sdk.md § Version stacks).
  versionMenuElement() {
    if (this.versionMenuUI) return this.versionMenuUI;
    const ui = this.versionMenuUI = sharedMenu({id:"file-version-menu", label:"Versions", className:"file-version-menu"});
    openOnChecked(ui.root);
    ui.content.setAttribute("align", "center");
    ui.content.setAttribute("side-offset", "6");
    ui.content.setAttribute("collision-padding", "8");
    ui.content.addEventListener("valuechange", e => {
      const id = ui.root.api.getPayload(), concept = this.hooks.concepts().find(c => c.placement?.id === id);
      const card = document.querySelector(`[data-placement="${CSS.escape(id || "")}"]`);
      if (!concept || !fileVersion(concept.graphItem, e.detail.value)) return;
      this.selectedFileVersions.set(id, e.detail.value);
      this.build([concept], card);
    }, true);
    ui.root.addEventListener("openchange", e => { if (!e.detail.value) { const id = this.versionMenuPlacement; this.versionMenuPlacement = null; document.querySelector(`[data-file-version-menu="${CSS.escape(id || "")}"]`)?.setAttribute("aria-expanded", "false"); } });
    return ui;
  }
  versionMenu(button, event) {
    const id = button.dataset.fileVersionMenu, concept = this.hooks.concepts().find(c => c.placement?.id === id);
    if (!concept) return;
    const {root, content} = this.versionMenuElement();
    const current = this.displayedFileVersion(concept);
    content.innerHTML = menuRadioGroup("file-version", "Versions", fileVersions(concept.graphItem).map(v => [v.id, v.name, {detail: modifiedTime(v.modifiedAt) ? `Modified ${modifiedTime(v.modifiedAt).short}` : ""}]), current?.id || "", {closeOnSelect:true});
    this.versionMenuPlacement = id;
    button.setAttribute("aria-expanded", "true");
    const selector = `[data-file-version-menu="${CSS.escape(id)}"]`;
    openMenu(root, {anchor:{getBoundingClientRect:() => (document.querySelector(selector) || button).getBoundingClientRect()}, event, payload:id, returnTo:selector});
  }
  fileVersionTicker(item, version, placementId = "") {
    const { previous, next } = nearbyFileVersions(item, version.id);
    const time = modifiedTime(version.modifiedAt);
    const title = `File version ${version.name}${time ? ` · Modified ${time.exact}` : ""}`;
    const arrow = (direction, candidate, path) => `<button type="button" data-file-version-step="${direction}" aria-label="${direction === "previous" ? "Previous" : "Next"} version" aria-disabled="${!candidate}" data-tip="${candidate ? `Show ${esc(candidate.name)}` : direction === "previous" ? "Oldest version" : "Newest version"}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg></button>`;
    // The name is a menu button listing every version (versionMenu); the arrows step to the neighbours.
    const choose = previous || next ? `<button type="button" class="workspace-file-version-name" data-file-version-menu="${esc(placementId)}" aria-haspopup="menu" aria-expanded="${this.versionMenuPlacement === placementId}" aria-label="${esc(title)}: choose a version" data-tip="${esc(title)}"><span role="status">${esc(version.name)}</span></button>`
      : `<span class="workspace-file-version-name" role="status" aria-label="${esc(title)}" data-tip="${esc(title)}">${esc(version.name)}</span>`;
    // A toolbar (one Tab stop, ←/→ along it; ↓ on the name opens the menu), roving by board-focus.js. With a single
    // version there is nothing to step and nothing to choose: the name is a status, not a control.
    if (!previous && !next) return `<span class="workspace-file-versions" role="group" aria-label="File versions for ${esc(item.title)}">${choose}</span>`;
    return rovingMarkup(`<span class="workspace-file-versions" role="toolbar" data-roving aria-label="File versions for ${esc(item.title)}">${arrow("previous", previous, "m9.5 4.5-3.5 3.5 3.5 3.5")}${choose}${arrow("next", next, "m6.5 4.5 3.5 3.5-3.5 3.5")}</span>`);
  }
  aliasConcept(key) {
    const p = this.snapshot.placements.find(
      (p) =>
        `items/${p.id}` === key ||
        this.snapshot.items[p.itemId]?.legacy?.key === key,
    );
    if (!p) return null;
    const item = this.snapshot.items[p.itemId];
    if (!item || item.deletedAt) return null;
    return {
      key: `items/${p.id}`,
      id: p.id,
      name: item.title,
      description: item.description,
      number: item.number || item.legacy?.number || "",
      graphItem: item,
      placement: p,
      round: p.roundId || item.legacy?.roundId || "items",
      row: 0,
      col: 0,
    };
  }
  ownerConcept(key) {
    const item = this.snapshot.items[this.snapshot.ownerItemId];
    if (item && (!key || key === `owner/${item.id}`))
      return {
        key: `owner/${item.id}`,
        id: item.id,
        name: item.title,
        graphItem: item,
        round: "items",
        row: 0,
        col: 0,
      };
    return null;
  }
  async loadCrumb() {
    try {
      const ws = this.workspaceGraph?.revision === this.snapshot.revision ? this.workspaceGraph : await this.client.get("/api/workspace?view=graph&covers=0");
      if (!this.workspaceGraph || ws.revision >= this.workspaceGraph.revision)
        this.workspaceGraph = ws;
      const parents = ws.boards.filter((b) =>
        b.placements.some(
          (p) =>
            !p.removedAt &&
            !p.archivedAt &&
            p.itemId === this.snapshot.ownerItemId,
        ),
      );
      const requested = new URLSearchParams(location.search).get("from");
      const parent =
        parents.find((p) => p.id === requested) ||
        (parents.length === 1 ? parents[0] : null);
      this.resolvedParent = parent ? {id:parent.id, title:parent.title} : null;
      this.parentBoards = parents.map(p => ({id: p.id, title: p.title}));
      this.hooks.zoomOutChanged?.();  // the − button names the parent once it is known
      let crumb = $("workspace-parent");
      if (!crumb) {
        crumb = document.createElement("a");
        crumb.id = "workspace-parent";
        crumb.className = "workspace-parent";
        $("board-title").before(crumb);
      }
      crumb.hidden = !parents.length;
      crumb.onclick = null;
      crumb.onkeydown = null;
      crumb.removeAttribute("role");
      if (parent) {
        crumb.replaceChildren("← ", Object.assign(document.createElement("span"), {className: "workspace-parent-label", textContent: "Parent"}));
        crumb.href = `/boards/${encodeURIComponent(parent.id)}/`;
        crumb.setAttribute("aria-label", "Return to parent board " + parent.title);
        setTip(crumb, "Return to " + parent.title +
          (parents.length > 1 ? " · also appears on " + (parents.length - 1) + " other boards" : ""));
      } else if (parents.length > 1) {
        crumb.replaceChildren("← ", Object.assign(document.createElement("span"), {className: "workspace-parent-label", textContent: "Parents"}));
        crumb.href = "#parents";
        crumb.setAttribute("role", "button");
        crumb.setAttribute("aria-label", "Choose a parent board");
        setTip(crumb, "Choose from " + parents.length + " parent boards");
        crumb.onclick = event => {
          event.preventDefault();
          makeDialog("This board appears on", parents.map(p =>
            `<p><a href="/boards/${encodeURIComponent(p.id)}/">${esc(p.title)} ↗</a></p>`
          ).join(""));
        };
        crumb.onkeydown = event => { if (event.key === " ") { event.preventDefault(); crumb.click(); } };
      }

    } catch {}
  }
  async navigate(id, placementId) {
    await this.saveReview([], {});
    // Remember the tile this board was entered from, so returning lands on it.
    const from = placementId || this.snapshot.placements.find(p => !p.removedAt && !p.archivedAt && this.snapshot.items[p.itemId]?.childBoardId === id)?.id;
    // The view too: zooming out of the child comes back to it (canvas.js leaveBoard).
    if (from && id !== this.snapshot.id) try { sessionStorage.setItem(`tinka/${this.config.workspaceId}/return-to-tile`, JSON.stringify({ parentBoardId: this.snapshot.id, placementId: from, childBoardId: id, at: Date.now(), view: this.hooks.currentView?.() || null })); } catch {}
    if (id === this.snapshot.id) {
      this.hooks.closeReader();
      return;
    }
    location.href = `/boards/${encodeURIComponent(id)}/?from=${encodeURIComponent(this.snapshot.id)}`;
  }
  clearFilters() {
    this.filters = {favorites:false,archive:false};
    for (const id of ["workspace-favorites","workspace-archive"]) $(id).setAttribute("aria-pressed","false");
  }
  revealable(id) {
    const placement=this.snapshot.placements.find(p=>p.id===id&&!p.removedAt&&!p.archivedAt&&!p.deletedAt), item=this.snapshot.items[placement?.itemId];
    return placement&&item&&!item.archivedAt&&!item.deletedAt ? placement : null;
  }
  async revealPlacement(id) {
    const placement=this.revealable(id), item=this.snapshot.items[placement?.itemId];
    if(!placement){toast('This item is no longer visible on this board. Search to find where it is now.');return;}
    this.clearFilters();
    this.revealedPlacement=id;
    this.hooks.closeReader();this.selection=new Set([id]);this.rebuild();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(this.mode==='canvas')this.recenterRevealed();
    this.ringRevealed([id]);
    toast(`Found ${item.title} on ${this.snapshot.title}.`);
  }
  // Everything one run changed: framed together, ringed for a moment, nothing selected.
  // The first id is the newest and takes the focus.
  async revealRun(ids) {
    const placements=ids.map(id=>this.revealable(id)).filter(Boolean);
    if(!placements.length)return;
    if(placements.length===1)return this.revealPlacement(placements[0].id);
    const filtered=this.filters.favorites||this.filters.archive;
    if(filtered)this.clearFilters();
    this.revealedPlacement=null;
    this.hooks.closeReader();if(filtered)this.rebuild();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(this.mode==='canvas')this.hooks.frame(placements);
    this.ringRevealed(placements.map(p=>p.id));
  }
  ringRevealed(ids) {
    const card=id=>$('world').querySelector(`[data-placement="${CSS.escape(id)}"]`);
    clearTimeout(this.revealTimer);
    $('world').querySelectorAll('.navigator-revealed').forEach(el=>el.classList.remove('navigator-revealed'));
    this.revealFlash=new Set(ids);
    for(const id of ids)card(id)?.classList.add('navigator-revealed');
    if(this.mode!=='canvas')card(ids[0])?.scrollIntoView({block:'center'});
    const first=card(ids[0]);
    if(first){this.boardFocus.setStop(this.boardFocus.key(first));first.focus({preventScroll:true});}
    this.revealTimer=setTimeout(()=>{this.revealFlash=null;$('world').querySelectorAll('.navigator-revealed').forEach(el=>el.classList.remove('navigator-revealed'));},3200);
  }
  // The panel's "This board" search dims what does not match. Nothing is hidden or moved.
  // matches: ids of Tinkas, boards and drawn elements, or null to clear.
  dimOthers(matches) {
    this.dim=matches?new Set(matches):null;
    const world=$('world');world.classList.toggle('is-dimming',!!this.dim);
    for(const card of world.querySelectorAll('.workspace-card[data-placement]'))card.classList.toggle('is-match',this.isMatch(this.snapshot.placements.find(p=>p.id===card.dataset.placement)?.itemId));
    for(const el of world.querySelectorAll('[data-decoration]'))el.classList.toggle('is-match',!!this.dim?.has(el.dataset.decoration));
  }
  isMatch(itemId) { return !!this.dim&&(this.dim.has(itemId)||this.dim.has(this.snapshot.items[itemId]?.childBoardId)); }
  // Text drawn on the board that a search matched.
  async revealDrawing(id) {
    this.hooks.closeReader();this.clearFilters();this.rebuild();
    // Drawings only show on Canvas; going there for one does not change the remembered layout.
    if(this.mode!=='canvas'){const key=`tinka/${this.config.workspaceId}/${this.snapshot.id}/layout`;this.setMode('canvas');try{localStorage.setItem(key,'grid');}catch{}}
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!this.revealRef({kind:'decoration',id}))return;
    this.boardFocus.focusKey(`decoration:${id}`,{reveal:false});
  }
  // Outline the card a panel row is about while the pointer rests on that row.
  pointOut(id) {
    $('world').querySelectorAll('.is-pointed').forEach(el=>el.classList.remove('is-pointed'));
    if(id)$('world').querySelector(`[data-placement="${CSS.escape(id)}"]`)?.classList.add('is-pointed');
  }
  recenterRevealed() {
    const placement=this.snapshot.placements.find(p=>p.id===this.revealedPlacement&&!p.removedAt&&!p.archivedAt);
    if(this.mode==='canvas'&&placement)this.hooks.revealTarget(placement);
  }
  rebuild() {
    this.hooks.data(this.adapt());
  }
  async refresh({ saveReview = true, afterRender } = {}) {
    // A live refresh must not reset an in-progress pointer gesture.
    if (this.pointerGesture || this.decorationGesture || this.moveCommitting || this.arranging || this.whiteboard?.editing || this.documentEditing) { this.pointerRefreshPending = true; return; }
    if (saveReview && this.pendingReview.size && !this.saving) await this.saveReview([], {});
    const snapshot = await this.client.get(
      `/api/boards/${encodeURIComponent(this.snapshot.id)}`,
    );
    if (this.pointerGesture || this.decorationGesture || this.moveCommitting || this.arranging || this.whiteboard?.editing || this.documentEditing) { this.pointerRefreshPending = true; return; }
    // A read started before a completed operation must not roll its UI back.
    if (snapshot.revision < Math.max(this.snapshot.revision, this.client.revision)) return;
    this.pointerRefreshPending = false;
    this.hooks.data(this.adapt(snapshot));
    afterRender?.();
    await this.loadCrumb();
    if (this.feedback) await this.feedback.reload();
    await this.commentPins?.reload();
  }
  // Typing in the open comment card holds nothing: it is outside the board and updates itself in place.
  liveBlocked() {
    const focused = document.activeElement;
    return !!(this.documentEditing || this.pointerGesture || this.decorationGesture || this.decorationCommitting || this.moveCommitting || this.movePending || this.arranging ||
      this.whiteboard?.editing || this.whiteboard?.finishing || this.client.pendingWrites || this.historyBusy || this.history?.busy || this.pasteBusy || this.saving ||
      focused?.closest("input,textarea,select,[contenteditable]") && !focused.closest(".ct-card,[data-live-safe]") || document.querySelector(".workspace-dialog:is([open],[data-open])"));
  }
  structuralSource(snapshot = this.snapshot) {
    // The displayed board wins over graph/catalog records. Graph data supplies
    // destination identity; targeted snapshots retain full dependency facts.
    const graph=this.workspaceGraph || {};
    const boards=new Map((graph.boards || []).map(board=>[board.id,board]));
    for(const child of Object.values(snapshot.childBoards || {}))boards.set(child.id,child);
    boards.set(snapshot.id,snapshot);
    const items=Object.fromEntries((graph.items || []).map(item=>[item.id,item]));
    Object.assign(items,snapshot.items || {});
    return structuredClone({boards:[...boards.values()],items,revision:snapshot.revision,
      ...(snapshot.structural ? {structural:snapshot.structural} : {}),resourceRoots:snapshot.resourceRoots,metadata:graph});
  }
  writeStructural(type, data, options = {}, source = this.structuralSource()) {
    return this.client.structural(type,data,source,options);
  }
  async writeArrangement(type, data, unchanged, {boardId = this.snapshot.id, source, ...options} = {}) {
    // A drop made while an earlier save is under way waits for it, so its baseline
    // holds what this tab just wrote. No board is read meanwhile: somebody else's
    // change to the same thing is still refused, never overwritten. Whole lists keep
    // their baseline.
    const waits = ["updatePlacement","translatePlacements","updateDecoration","move","moveContainerMember"].includes(type);
    const earlier = this.arranged;
    let undrop, finish;
    this.arranged = Promise.all([earlier,new Promise(resolve => finish = resolve)]);
    this.arranging++;
    this.unsent++;
    try {
      if (waits && this.arranging > 1) await earlier;
      while (waits && this.client.pendingWrites) await this.client.queue.catch(() => {});
      // Explicit source is used by lifted children; the normal board defers live
      // reconciliation throughout its gesture. Legacy snapshots fail closed at
      // their original revision instead of consulting the mutable client watermark.
      let facts = source || this.structuralSource();
      for (let attempt = 0;;attempt++) {
        const saving = this.writeStructural(type,data,options,facts);
        undrop ||= this.showDropped(type,data);
        this.unsent--;
        try { return await saving; }
        catch (error) {
          this.unsent++;
          // A drop can restack the board, so it is guarded on all of it. When what was
          // dropped still stands as it did, something unrelated changed: save it on the
          // facts as they are now. A few tries, for a board others are filling.
          if (attempt === 3 || !["GUARDED_PRECONDITION_CHANGED","WORKSPACE_REVISION_CHANGED"].includes(error.code)) throw error;
          const latest = await this.client.get(`/api/boards/${encodeURIComponent(boardId)}`).catch(() => null);
          if (!latest || !targetsUnchanged({type,...data},facts.boards?.find(board => board.id === boardId),latest)) throw error;
          facts = this.structuralSource(latest);
        }
      }
    } catch (error) {
      this.unsent--;
      undrop?.();
      throw error;
    } finally { this.arranging--; finish(); this.updateHistoryControls(); }
  }
  // Until its save answers, the displayed board holds a drop where it was released:
  // the next gesture starts there, and arrows stay with what they are attached to.
  showDropped(type, data) {
    const placed = new Map(), drawn = new Map(), {dx,dy} = data;
    if (type === "updatePlacement") placed.set(data.placementId,() => data.patch);
    if (type === "updateDecoration") drawn.set(data.decorationId,() => data.patch);
    if (type === "translatePlacements") {
      for (const id of data.placementIds) placed.set(id,p => ({x:p.x + dx,y:p.y + dy}));
      for (const id of data.decorationIds || []) drawn.set(id,d => this.shiftedDecoration(d,dx,dy));
    }
    const saved = new Map();
    const show = (list, moved) => list?.map(record => {
      if (!moved.has(record.id)) return record;
      const shown = {...record,...moved.get(record.id)(record)};
      saved.set(shown,record); this.dropped.set(shown,record);
      return shown;
    });
    this.snapshot = {...this.snapshot,
      ...(placed.size ? {placements:show(this.snapshot.placements,placed)} : {}),
      ...(drawn.size ? {decorations:show(this.snapshot.decorations,drawn)} : {})};
    return () => {
      const back = list => list?.map(record => saved.get(record) || record);
      this.snapshot = {...this.snapshot,placements:back(this.snapshot.placements),
        ...(drawn.size ? {decorations:back(this.snapshot.decorations)} : {})};
    };
  }
  syncGeometry(overrides) {
    this.whiteboard?.sync(overrides);
    const effective = this.whiteboard?.overrides ?? overrides;
    if (!this.pointerGesture && !this.moveCommitting) this.syncContainerCards(effective);
    // The comment layer goes back into the world first, so feedback.js sees it and
    // leaves the old numbered pins off.
    this.commentPins?.sync(effective);
    this.feedback?.sync(effective);
    this.pointing?.sync(); // pointing marks follow what they point at (pointing-mode.js)
  }
  // ---- Age on cards: the tags are in the markup; their words and room depend on zoom ----
  changedOf(item) {
    const changes = this.snapshot.changes || {};
    return item?.childBoardId && changes.boards?.[item.childBoardId] || changes.items?.[item?.id] || null;
  }
  createdOf(item) { return (item?.childBoardId && !item.content && this.snapshot.childBoardCreatedAt?.[item.childBoardId]) || item?.createdAt; }
  // The board itself, for a line that speaks for all of it, drawings included.
  wholeBoard() { const board = this.snapshot; return { changed:board.changes?.boards?.[board.id], createdAt:board.createdAt, drawn:!!board.decorations?.length }; }
  planAges(concepts) {
    this.ageEntries = concepts.map(c => ({ id:c.placement.id, item:c.graphItem, changed:this.changedOf(c.graphItem) }));
    this.agePlan = planAges(this.ageEntries, undefined, this.wholeBoard());
    this.ageZoom = null;
  }
  // Runs on every view change; panning costs nothing because only the zoom matters.
  syncAges({ refresh = false } = {}) {
    if (!this.agePlan || this.hooks.viewOnly) return;
    const grid = this.mode === "grid", zoom = grid ? 1 : this.hooks.zoom();
    if (refresh) this.agePlan = planAges(this.ageEntries, undefined, this.wholeBoard());
    else if (this.ageZoom === zoom) return;
    this.ageZoom = zoom;
    setViewScale("--age-scale", Math.max(1, 1 / zoom));
    const { tags, uniform, summary } = this.agePlan, byId = new Map(this.ageEntries.map(entry => [entry.id, entry]));
    const layOut = fold => {
      const placements = this.renderedPlacements().map(p => (!grid && this.whiteboard?.renderedPlacement(p)) || p);
      // Grid gives every card its own column and row gap, so only its width matters there.
      const cards = placements.map((p, index) => grid
        ? { id:p.id, x:index * 1e5, y:0, width:["panel", "icon"].includes(p.presentation?.mode) ? p.width : 290, height:200 }
        : { id:p.id, x:p.x, y:p.y, width:p.width, height:p.height });
      return layoutAges(cards, tags, { zoom, fold, obstacles:grid ? [] : drawnObstacles(this.snapshot, this.whiteboard?.effectiveOverrides()) });
    };
    // One line speaks for every card, or the cards show their own dates. With neither, the line gives the board's.
    let layout = null;
    if (!uniform || !this.sayAge(summary)) {
      layout = layOut(!uniform);
      if (layout.sameDay && !this.sayAge(sameDayWords(this.ageEntries.filter(entry => entry.changed), this.wholeBoard()))) layout = layOut(false);
      if (!layout.sameDay) this.sayAge(layout.dated ? "" : lastChanged(this.wholeBoard().changed));
    }
    applyAges($("world"), layout?.tags || new Map(), tags, id => { const entry = byId.get(id); return entry ? ageTip(entry.changed, this.createdOf(entry.item)) : ""; });
  }
  // Put a line in the status line and the Inspector. False when there is none, or the status line has no room for it.
  sayAge(line) {
    const tip = line ? ageTip(this.wholeBoard().changed) : "";
    for (const el of document.querySelectorAll("[data-age-summary]")) {
      if (el.textContent !== line) el.textContent = line;
      el.hidden = !line;
      setTip(el, tip);
    }
    const el = $("age-status"), bar = el?.closest(".status-line"); // (its parent is its tooltip trigger)
    if (!line || !el) return !!line;
    // Measured only when the words, the window or what the foot gave up changed, never on each step of a zoom.
    const key = () => `${innerWidth} ${bar.closest(".canvas-footer")?.dataset.give || ""} ${bar.textContent}`;
    if (this.ageRoom?.key !== key()) { this.hooks.fitFoot?.(); this.ageRoom = { key:key(), seen:el.getClientRects().length > 0 }; }
    return this.ageRoom.seen;
  }
  // A saved file changes dates without changing the board. Read them once and put them on the cards in
  // place: a redraw would close whatever menu is open.
  refreshChanges() {
    clearTimeout(this.changesTimer);
    this.changesTimer = setTimeout(async () => {
      const read = this.changesRead = (this.changesRead || 0) + 1;
      let fresh;
      try { fresh = await this.client.get(`/api/boards/${encodeURIComponent(this.snapshot.id)}`); } catch { return; }
      // A board newer than the one shown arrives on its own, with its own dates.
      if (read !== this.changesRead || fresh.id !== this.snapshot.id || fresh.revision !== this.snapshot.revision || JSON.stringify(fresh.changes) === JSON.stringify(this.snapshot.changes)) return;
      const sorted = this.mode === "grid" && this.gridSort === "changed", order = () => this.gridOrder(this.hooks.concepts()).map(c => c.key).join("\n"), before = sorted && order();
      this.snapshot.changes = fresh.changes;
      this.redate();
      if (sorted && order() !== before) { this.gridStale = true; this.settleGrid(); }
    }, 600);
  }
  // The dates on the cards, from the snapshot as it now stands.
  redate() {
    this.ageEntries = (this.ageEntries || []).map(entry => ({ ...entry, changed:this.changedOf(entry.item) }));
    this.syncAges({ refresh:true });
    this.nameAges();
  }
  // The dated names of each card's buttons, as build() writes them.
  nameAges() {
    for (const { id, changed } of this.ageEntries) {
      const dated = ageName(changed, !!this.agePlan.tags.get(id)?.newest);
      for (const el of $("world").querySelectorAll(`.workspace-card[data-placement="${CSS.escape(id)}"]:is([data-age-base], :has([data-age-base]))`)) for (const named of [el, ...el.querySelectorAll("[data-age-base]")]) if (named.dataset.ageBase) named.setAttribute("aria-label", named.dataset.ageBase + dated);
    }
  }
  // Last changed follows new dates, but nothing moves under an open menu, editor, comment card or drag; it waits for that to end.
  settleGrid() {
    clearTimeout(this.gridTimer);
    if (!this.gridStale) return;
    const open = this.liveBlocked() || document.querySelector(`${MODAL_OPEN},.ct-card`) || sdkPopupOpen();
    if (open) this.gridTimer = setTimeout(() => this.settleGrid(), 300);
    else this.rebuild();
  }
  updateWorldBounds(concepts = this.hooks.concepts()) {
    const world = $("world");
    if (this.mode !== "canvas") {
      world.style.width = "";
      world.style.height = "";
      return;
    }
    const overrides = this.whiteboard?.effectiveOverrides();
    const p = concepts.map(c => this.whiteboard?.renderedPlacement(c.placement) || c.placement);
    const d = (this.snapshot.decorations || []).map(d => decorationBounds(d,this.snapshot,overrides));
    world.style.width =
      Math.max(
        800,
        ...p.map((p) => p.x + p.width + this.origin.x + 70),
        ...d.map((d) => (d.x || 0) + (d.width || 300) + this.origin.x + 70),
      ) + "px";
    world.style.height =
      Math.max(
        600,
        ...p.map((p) => p.y + p.height + this.origin.y + 70),
        ...d.map((d) => (d.y || 0) + (d.height || 80) + this.origin.y + 70),
      ) + "px";
  }
  applyAutoTextLayout() {
    if (this.mode !== "canvas") return;
    this.syncContainerCards();
    this.updateWorldBounds();
    this.hooks.layout();
    this.syncGeometry(this.whiteboard?.transientOverrides);
    if (this.hooks.viewOnly) this.hooks.fit?.("board");
  }
  containerCanvasContains(point) {
    const viewport=$("viewport").getBoundingClientRect();
    return point.x>=viewport.left&&point.x<viewport.right&&point.y>=viewport.top&&point.y<viewport.bottom;
  }
  containerDragTarget(member, screen, allowed) {
    if (!this.containerCanvasContains(screen)) return null;
    const hit=containerDropAt(this.whiteboard?.renderedBoard() || this.snapshot,member,this.canvasPoint(screen));
    return hit&&{...hit,blocked:!allowed};
  }
  showContainerDrop(hit) {
    this.containerDropElement?.removeAttribute('data-container-drop-target');
    this.containerDropElement=null;
    this.containerDropMarker?.remove();
    if(!hit)return;
    const world=$("world"), parent=world.querySelector(`[data-decoration="${CSS.escape(hit.parent.id)}"]`);
    parent?.setAttribute('data-container-drop-target',hit.blocked?'blocked':'ready');
    this.containerDropElement=parent;
    if(hit.blocked)return;
    const marker=this.containerDropMarker??=document.createElement('div');
    marker.className='container-drop-marker';
    marker.setAttribute('aria-hidden','true');
    const {x,y,length,vertical}=hit.marker, thickness=3/this.hooks.zoom();
    Object.assign(marker.style,{left:`${x+this.origin.x}px`,top:`${y+this.origin.y}px`,
      width:`${vertical?thickness:length}px`,height:`${vertical?length:thickness}px`});
    world.append(marker);
  }
  syncContainerCards(overrides = this.whiteboard?.overrides) {
    if (this.mode !== "canvas") return;
    const placementsById = new Map((this.snapshot.placements || []).map(p => [p.id, p]));
    const overridePlacements = overrides?.placements;
    const autoPlacements = this.whiteboard?.autoOverrides?.placements;
    const positions = new Map();
    for (const d of this.snapshot.decorations || []) {
      if (!d.container?.children?.length) continue;
      for (const ref of d.container.children) {
        if (!ref?.placementId) continue;
        const p = placementsById.get(ref.placementId);
        if (!p) continue;
        const pos = overridePlacements?.get(p.id) || autoPlacements?.get(p.id) || p;
        positions.set(p.id, { x: pos.x ?? p.x, y: pos.y ?? p.y });
      }
    }
    if (positions.size) this.positionContainerCards(positions);
  }
  positionContainerCards(placements) {
    const world=$("world");
    for(const [id,box] of placements) {
      const card=world.querySelector(`[data-placement="${CSS.escape(id)}"]`);
      if(!card)continue;
      const left=`${box.x+this.origin.x}px`, top=`${box.y+this.origin.y}px`;
      if(card.style.left!==left)card.style.left=left;
      if(card.style.top!==top)card.style.top=top;
    }
  }
  async transferContainerMember(member, source, hit, position) {
    const {x,y}=position;
    const destination=hit&&!hit.blocked?hit.parent:null;
    const data={boardId:this.snapshot.id,member,containerId:destination?.id??null,
      ...(destination?{index:hit.index}:{x,y})};
    await this.writeArrangement('moveContainerMember',data,containerDropUnchanged(this.snapshot,member,[source,destination]));
    await this.refresh({saveReview:false});
  }
  drainGeometryRefresh() {
    this.hooks.liveReady?.();
    if (!this.pointerRefreshPending || this.liveBlocked()) return;
    this.pointerRefreshPending = false;
    this.refresh({saveReview:false}).catch(error => toast(error.message));
  }
  renderedPlacements() {
    const rendered = new Set([...$("world").querySelectorAll(".workspace-card[data-placement]")].map(card => card.dataset.placement));
    return this.snapshot.placements.filter(p => rendered.has(p.id) && !p.removedAt && !p.deletedAt &&
      this.snapshot.items[p.itemId] && !this.snapshot.items[p.itemId].deletedAt);
  }
  // One Tinka selected on its own, as ⌥← / ⌥→ leave it.
  selectOnly(id) {
    this.whiteboard?.clearSelection({finishEdit:true,focus:false});
    this.selection = new Set([id]);
    this.syncSelection();
    this.selectionMenu();
  }
  clipboardCandidates() {
    return this.renderedPlacements().filter(p => this.selection.has(p.id));
  }
  // With nothing selected, the board's commands act on the item that has keyboard focus (on it, or on a control inside
  // it), as its own menu advertises (Details… ⌘I, Duplicate ⌘D, Edit document E, Bring to front ]). With a selection
  // they act on the selection. Focus is not selection (ui-sdk.md § Board canvas); this only names a target when there
  // is no selection to act on.
  focusedTarget() {
    if (this.mode !== "canvas" || this.selection.size || this.activeDecoration || this.decorationSelection?.size) return null;
    const el = this.boardFocus.item(document.activeElement);
    if (!el || document.activeElement.closest("input,textarea,select,[contenteditable],[role=textbox]")) return null;
    return el.dataset.placement ? {placementId:el.dataset.placement} : {decorationId:el.dataset.decoration};
  }
  // The focused item becomes the selection, as the card's menu makes it when it opens, so a command that works on the
  // selection (Duplicate, Bring to front) acts on it. A grouped item brings its group, as a click does. Focus stays.
  adoptFocusedTarget() {
    const ref = this.focusedTarget();
    if (!ref) return false;
    const key = this.boardFocus.key(this.boardFocus.item(document.activeElement));
    this.toggleOccurrence(ref);
    this.boardFocus.keepOn(key);
    return true;
  }
  // The focused Markdown document card when nothing is selected (E edits it).
  focusedDocument() {
    const ref = this.focusedTarget();
    const p = ref?.placementId && this.snapshot.placements.find(p => p.id === ref.placementId), item = p && this.snapshot.items[p.itemId];
    return item && this.editableDocument(item) ? {item, placementId:p.id} : null;
  }
  boardCommandBlocked(event) {
    return this.clipboardBlocked() || this.history?.busy ||
      event?.target.closest?.("input,textarea,select,[contenteditable],[role=textbox],[role=dialog]") ||
      // A key pressed while a popup is open belongs to it (a click on a palette tool is never blocked by one).
      document.activeElement?.closest("[role=textbox]") || widgetOwnsKey(event) || (event?.type === "keydown" && inPopup(event));
  }
  installBoardCommands(bar) {
    const guide = document.createElement("button");
    guide.type = "button";
    guide.id = "workspace-keyboard-shortcuts";
    guide.textContent = "Keyboard shortcuts";
    guide.ariaKeyShortcuts = "?";
    guide.onclick = () => this.keyboardShortcuts();
    bar.append(guide);
    // F or Z held while a selection box is released: F fits what the box selected, Z
    // zooms to the box itself (see pointer()). A tap of F fits the selection, then the
    // board; held through any pointer press or drag, its release does nothing more. A
    // bare Z has no other use on a board (⌘/Ctrl-Z stays Undo).
    const releaseBoxKey = () => { this.boxKey = null; document.body.classList.remove("workspace-box-fit","workspace-box-zoom"); this.refreshMarquee?.(); };
    document.addEventListener("keyup", event => {
      const key = event.key?.toLowerCase();
      if (!this.boxKey || key !== this.boxKey.key) return;
      const held = this.boxKey;
      releaseBoxKey();
      event.preventDefault(); event.stopImmediatePropagation();
      if (key !== "f" || held.used || this.mode !== "canvas" || this.pointerGesture || this.decorationGesture || this.boardCommandBlocked(event)) return;
      this.hooks.fit?.("smart");
    }, true);
    document.addEventListener("pointermove", e => {
      const viewport = $("viewport");
      this.lastBoardPointer = {x:e.clientX,y:e.clientY,over:!!viewport?.contains(e.target)};
    }, true);
    // Double-click on a document card's page edits it in place, caret where you clicked.
    document.addEventListener("dblclick", e => {
      const launch = e.target.closest?.("#world .workspace-preview-launch");
      const card = launch?.closest(".workspace-card"), placement = card && this.snapshot?.placements.find(p => p.id === card.dataset.placement);
      const item = placement && this.snapshot.items[placement.itemId];
      if (!item || !this.editableDocument(item) || e.button !== 0 || this.hooks.viewOnly) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.editDocument(item.id, {point:{x:e.clientX, y:e.clientY}, placementId:placement.id});
    }, true);
    // Double-click on empty Canvas space starts a Text block there.
    document.addEventListener("dblclick", e => {
      if (this.panTool || this.mode !== "canvas" || !this.snapshot?.id || e.button !== 0 || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!e.target.closest?.("#viewport") || e.target.closest("[data-decoration],[data-placement],.workspace-card,button,a,input,textarea,select,label,iframe,dialog,[contenteditable],[role=textbox],[role=dialog],[role=menu],[role=toolbar],.zoom-pill,.board-map,.board-map-stage")) return;
      if (this.boardCommandBlocked(e) || this.pointerGesture || this.decorationGesture) return;
      e.preventDefault();
      getSelection?.()?.removeAllRanges?.();
      this.createDecoration("text", {x:e.clientX,y:e.clientY});
    });
    document.addEventListener("pointerdown", () => { this.pointerPressed = true; if (this.boxKey) this.boxKey.used = true; }, true);
    for (const type of ["pointerup","pointercancel"]) document.addEventListener(type, () => { this.pointerPressed = false; }, true);
    globalThis.window?.addEventListener("blur", releaseBoxKey);
    document.addEventListener("keydown", event => {
      if (event.isComposing || event.keyCode === 229 || event.altKey) return;
      // An open menu or popover owns typed letters (typeahead) and its keys; board commands wait until it closes.
      if (inPopup(event)) return;
      const command = event.metaKey || event.ctrlKey;
      // Shift-1/2 match the physical keys, so they work on any keyboard layout.
      const shifted = digit => event.shiftKey && (event.code ? event.code === `Digit${digit}` : event.key === "!@"[digit - 1] || event.key === String(digit));
      const key = event.key.toLowerCase();
      if (command && !event.shiftKey && key === "g" && this.groupAction() && !this.boardCommandBlocked(event) &&
          !this.whiteboard?.editing && !this.documentEditing) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (!event.repeat) this.toggleCanvasGroup();
        return;
      }
      if (command && !event.shiftKey && key === "d") {
        const editing = "input,textarea,select,[contenteditable],[role=textbox],[role=dialog]";
        const hasDrawings = this.mode === "canvas" && (this.decorationSelection?.size || this.activeDecoration);
        if (event.target.closest?.(editing) || document.activeElement?.closest(editing) ||
            document.activeElement?.tagName === "IFRAME" || document.querySelector(MODAL_OPEN) || widgetOwnsKey(event) ||
            !this.clipboardCandidates().length && !hasDrawings && !this.focusedTarget()) return;
        // Board-owned Duplicate never falls through to browser Bookmark while
        // a held key or an in-flight action suppresses another duplication.
        event.preventDefault(); event.stopImmediatePropagation();
        if (event.repeat || this.boardCommandBlocked(event)) return;
        // Nothing selected: the focused item is duplicated, as its menu's Duplicate ⌘D does.
        if (!this.clipboardCandidates().length && !hasDrawings) this.adoptFocusedTarget();
        this.duplicateSelection();
        return;
      }
      // F fits when it is released, so it (and Z) can be held through a selection box.
      if (!command && !event.shiftKey && (key === "f" || key === "z") && this.mode === "canvas") {
        if (event.repeat) { if (this.boxKey) { event.preventDefault(); event.stopImmediatePropagation(); } return; }
        const dragging = !!(this.pointerGesture || this.decorationGesture || this.pointerPressed);
        if (!dragging && this.boardCommandBlocked(event)) return;
        event.preventDefault(); event.stopImmediatePropagation();
        // Pressed during a drag, the key belongs to that drag and never fits on its own.
        this.boxKey = {key,used:dragging};
        document.body.classList.toggle("workspace-box-fit",key === "f");
        document.body.classList.toggle("workspace-box-zoom",key === "z");
        this.refreshMarquee?.();
        return;
      }
      if (event.repeat || this.boardCommandBlocked(event)) return;
      let action;
      if (command && !event.shiftKey && key === "a")
        action = () => {
          this.whiteboard?.clearSelection({finishEdit:true,focus:false});
          this.selection = new Set(this.renderedPlacements().map(p => p.id));
          this.syncSelection();
          // On Canvas, drawn elements join: a mixed group, or Whiteboard's own multi-selection.
          const drawn = this.mode === "canvas" ? (this.snapshot.decorations || []).map(d => d.id) : [];
          if (drawn.length && this.selection.size) { this.setMixedGroup(drawn); this.syncSelection(); }
          else if (drawn.length) this.whiteboard?.selectDecorations(drawn);
          this.selectionMenu();
        };
      // Enter opens the one selected Tinka, unless an item has focus: then Enter is that item's (board-focus.js).
      else if (!command && !event.shiftKey && key === "enter" &&
          !event.target.closest?.("button,a,[role=button],.board-map-stage,#world .workspace-card,#world .workspace-decoration") && this.clipboardCandidates().length === 1) {
        const id = this.clipboardCandidates()[0].id;
        const card = [...$("world").querySelectorAll(".workspace-card[data-placement]")].find(card => card.dataset.placement === id);
        const open = card?.querySelector("[data-open]:not(:disabled)");
        if (open) action = () => open.click();
      } else if (!command && !event.shiftKey && key === "/") action = () => {
        document.dispatchEvent(new CustomEvent("tinka:navigator-open"));
      };
      else if (!command && shifted(1) && this.mode === "canvas")
        action = () => this.hooks.fit?.("board");
      else if (!command && shifted(2) && this.mode === "canvas")
        action = () => this.hooks.fit?.("selection");
      // ] brings the selection to the front and [ sends it to the back.
      else if (!command && (key === "]" || key === "[") && (this.stackSelection() || this.focusedTarget() && this.mode === "canvas" && !this.hooks.viewOnly))
        action = () => { if (!this.stackSelection()) this.adoptFocusedTarget(); this.restackSelection(key === "]" ? "front" : "back"); };
      // M shows or hides the board map.
      else if (!command && !event.shiftKey && key === "m" && this.mode === "canvas")
        action = () => this.hooks.toggleMap?.();
      // A pins the canvas tools open, or lets them tuck behind their handle again.
      else if (!command && !event.shiftKey && key === "a" && this.mode === "canvas" && $("edit-tools"))
        action = () => this.toggleEditTools();
      else if (!command && !event.shiftKey && ["v","h"].includes(key) && this.mode === "canvas" && $("edit-tools"))
        action = () => this.setCanvasTool(key === "h" ? "pan" : "pointer");
      else if (!command && key === "?") action = () => this.keyboardShortcuts();
      // E edits the one selected Markdown document.
      else if (!command && !event.shiftKey && key === "e" && (this.selectedDocument() || this.focusedDocument())) {
        const focused = this.selectedDocument() ? null : this.focusedDocument();
        const id = focused ? focused.item.id : this.selectedDocument().id;
        action = () => this.editDocument(id, focused ? {placementId:focused.placementId} : {});
      }
      // C arms the Comment tool; Shift-C shows or hides the comments layer.
      else if (!command && key === "c" && this.mode === "canvas" && this.commentPins)
        action = () => event.shiftKey ? this.commentPins.toggleVisible() : this.setCanvasTool(this.commentPins.armed ? "pointer" : "comment");
      // N opens Quick jot: each Enter'd line becomes a sticky.
      else if (!command && !event.shiftKey && key === "n" && this.mode === "canvas" && this.snapshot?.id)
        action = () => this.quickJot();
      // Shift-⌘/Ctrl-C copies the board's notes as Markdown; plain ⌘/Ctrl-C stays Copy.
      else if (command && event.shiftKey && key === "c" && this.snapshot?.id) action = () => this.copyNotes();
      // T · S · D add Text, a Sticky note or a Markdown Document at the pointer.
      else if (!command && !event.shiftKey && ["t","s","d"].includes(key) && this.mode === "canvas" && this.snapshot?.id) {
        const point = this.lastBoardPointer && this.lastBoardPointer.over ? {x:this.lastBoardPointer.x,y:this.lastBoardPointer.y} : undefined;
        action = key === "d" ? () => this.createDocument(point) : () => this.createDecoration(key === "t" ? "text" : "sticky", point);
      }
      if (!action) return;
      event.preventDefault(); event.stopImmediatePropagation();
      action();
    }, true);
  }
  keyboardShortcuts() {
    // An Inspector that opened it stays open behind it (as with Comparison order…), and focus comes back to its button.
    const returnFocus = document.activeElement;
    const dialog = makeDialog("Keyboard shortcuts", `<p>Use these keys while working on a board. Text fields and previews keep their normal keys.</p>
      <dl><dt>⌘/Ctrl-A</dt><dd>Select all visible items</dd>
      <dt>⌘/Ctrl-D</dt><dd>Duplicate selection (with nothing selected, the focused item)</dd>
      <dt>] / [</dt><dd>Bring the selection (or the focused item) to the front / send it to the back</dd>
      <dt>⌘/Ctrl-G</dt><dd>Group the selected items, or ungroup the selected group (select with Space, then ⌘/Ctrl-G)</dd>
      <dt>${isMacPlatform() ? "Option" : "Alt"}-drag</dt><dd>Place another copy on this canvas. Cards share their item; drawn elements have their own content.</dd>
      <dt>${isMacPlatform() ? "K · J" : `${MOD}← · ${MOD}→ or K · J`}</dt><dd>Select the previous · next item, in the same order as an opened item steps, and bring it into view</dd>
      <dt>Tab, then arrow keys</dt><dd>Go to the board’s items: the arrows move to the nearest item that way; Home · End go to the first · last</dd>
      <dt>Space</dt><dd>Select or deselect the focused item (a grouped item brings its group)</dd>
      <dt>Enter</dt><dd>Open the focused item, or the one selected; on a container, go in among its contents</dd>
      <dt>Escape on an item in a container</dt><dd>Back out to the container</dd>
      <dt>⌘/Ctrl-K or /</dt><dd>What changed last, and search across this project</dd>
      <dt>⌘/Ctrl-I</dt><dd>Inspector for the selected item (with nothing selected, the focused one) or this board</dd>
      <dt>Shift-click · ⌘/Ctrl-click</dt><dd>Add an item to the selection</dd>
      <dt>F</dt><dd>Fit the selection, then the whole board (⌥-click Fit always fits the board)</dd>
      <dt>Hold F · Z while drawing a selection box</dt><dd>When you let go: fit what the box selected · zoom to the box itself</dd>
      <dt>Shift-1 · Shift-2 · Shift-0</dt><dd>Fit the canvas · Fit the selection · Zoom to 100%</dd>
      <dt>M</dt><dd>Show or hide the board map</dd>
      <dt>V · H</dt><dd>Pointer · Pan</dd>
      <dt>Arrow keys on a resize corner</dt><dd>Resize the card, shape, text or sticker 1 unit, 10 with Shift</dd>
      <dt>⌥/Alt-F10</dt><dd>Move to the selected drawing's bar (it also follows the drawing's own controls in Tab order); Escape comes back</dd>
      <dt>+ · − · 0</dt><dd>Zoom in · out · to 100%, with the canvas or an item focused. Zooming out stops where the whole board is in view; there a blue band at the edge shows the way up, and zooming on (two −, or a pinch a third smaller) goes up to the parent board, or Home</dd>
      <dt>A</dt><dd>Keep the canvas tools open, or tuck them behind the Tools handle</dd>
      <dt>T · S · D</dt><dd>Add Text · a Sticky note · a Markdown Document at the pointer</dd>
      <dt>E</dt><dd>Edit the selected (or focused) Markdown document</dd>
      <dt>C · Shift-C</dt><dd>Comment tool: click the board, a card or a drawn element to comment, or press Enter on the focused one · Show or hide comments</dd>
      <dt>N</dt><dd>Quick jot: type a line, Enter adds it as a sticky; Escape closes</dd>
      <dt>P</dt><dd>Point and type: write to the agent and point at the board as you go. ⌥/Alt with M · L · W · P picks Marquee · Lasso · Wand · Point; ⌥/Alt with [ · ] makes the wand narrower, wider; a drag takes the thing (or the run of things side by side) whose outline is most like what you drew: a word, lines, a paragraph, a button, a card or the whole item, named under the outline before you let go; a click takes the smallest thing under it, a paragraph or a control; ↑ · ↓ while the button is held, and ⌥/Alt with ↑ · ↓ after, take one level larger or smaller (the reference at the caret, or the one whose chip or gallery picture you chose; from a click on text: in to its line and its word, out to its section and the whole item; a part of a photo steps out to the item and in to what you drew; things on the board step out to their container; a reference with only one level says why); a loop round a photo takes the whole item unless it plainly rings a part of it; what lands is what the outline and its name showed when you let go; hold ${isMacPlatform() ? "⌘" : "Ctrl"} while pointing to take exactly what you drew; ⌥/Alt-R points at the selection; ⌥/Alt-A shows the references (each one's picture, as the agent gets it); ⌥/Alt with = · − · 0 · 1 zooms in, out, 100%, fit; Enter sends; Escape leaves</dd>
      <dt>?</dt><dd>Show keyboard shortcuts</dd>
      <dt>⌘/Ctrl-C · X · V</dt><dd>Copy · Cut · Paste</dd>
      <dt>Shift-⌘/Ctrl-C</dt><dd>Copy this board's notes as Markdown (text, stickies and linked item titles)</dd>
      <dt>Delete / Backspace</dt><dd>Remove selection from this board (only what is selected: Space selects the focused item)</dd>
      <dt>⌘/Ctrl-Z · Shift-⌘/Ctrl-Z</dt><dd>Undo · Redo</dd>
      <dt>${isMacPlatform() ? "⌥" : "Alt+"}Arrow · ${isMacPlatform() ? "⌥⇧" : "Alt+Shift+"}Arrow</dt><dd>Move the focused item, and the selection or group with it, 1 · 10 units; in a container, move it one place · to the first or last place</dd>
      <dt>Escape</dt><dd>Close the newest panel or menu, then cancel a gesture, pending Cut or selection</dd>
      <dt>On an opened item: ${MOD}← · ${MOD}→ · [ · ] · K · J</dt><dd>Previous · next item on this board (${MOD}↑ goes up, ${MOD}↓ into its own board)</dd></dl>`);
    dialog.addEventListener("close", () => {
      if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
    });
    return dialog;
  }
  // Work in progress blocks every board command, clicked or typed.
  commandBusy() {
    return this.hooks.viewOnly || this.pointerGesture || this.decorationGesture || this.movePending || this.historyBusy || this.pasteBusy || this.arranging ||
      this.client.pendingWrites || this.saving || document.querySelector("dialog[open],ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]");
  }
  // Keyboard and native clipboard events also yield to focused fields and panels.
  clipboardBlocked() {
    return this.commandBusy() ||
      this.documentEditing || this.whiteboard?.editing ||
      document.activeElement?.closest("input,textarea,select,[contenteditable],[role=textbox],[role=dialog]") ||
      document.activeElement?.tagName === "IFRAME";
  }
  copySnapshot({cut=false} = {}) {
    let placements = this.clipboardCandidates();
    const selectedCards = new Set(placements.map(p => p.id));
    const selectedDrawings = new Set(), groups = [];
    if (!cut && this.mode === "canvas") {
      for (const id of [...this.decorationSelection,this.activeDecoration]) if (id) selectedDrawings.add(id);
      for (const group of selectedGroups(this.canvasGroups(),selectedCards,selectedDrawings)) {
        group.placementIds.forEach(id => selectedCards.add(id));
        group.decorationIds.forEach(id => selectedDrawings.add(id));
        groups.push(group);
      }
      for (const id of expandContainerSelection(this.snapshot.decorations,[...selectedDrawings])) selectedDrawings.add(id);
      for (const d of this.snapshot.decorations)
        if (selectedDrawings.has(d.id)) containerPlacementIds(d.container).forEach(id => selectedCards.add(id));
      placements = this.snapshot.placements.filter(p => selectedCards.has(p.id) && !p.removedAt && !p.deletedAt &&
        this.snapshot.items[p.itemId] && !this.snapshot.items[p.itemId].deletedAt);
    }
    const decorations = this.snapshot.decorations?.filter(d => selectedDrawings.has(d.id)).map(d => {
      if (d.type !== "line" || !d.from || !d.to) return d;
      const {from,to} = resolveLine(d,this.snapshot);
      const end = (saved, {x,y}) => selectedCards.has(saved.placementId) || selectedDrawings.has(saved.decorationId)
        ? {...saved, fallback:{x,y}} : {x,y};
      return {...d,from:end(d.from,from),to:end(d.to,to)};
    }) || [];
    if (!placements.length && !decorations.length) return null;
    const items = {}, boards = {};
    for (const p of placements) {
      const item = this.snapshot.items[p.itemId];
      const {versionStack, ...canonical} = item;
      items[item.id] = structuredClone(canonical);
      if (this.pendingReview.has(item.id)) items[item.id].review = {...item.review,...this.pendingReview.get(item.id)};
      if (!item.childBoardId || cut) continue;
      const board = this.snapshot.childBoards?.[item.childBoardId];
      if (this.workspaceGraph?.revision !== this.snapshot.revision || !board) {
        this.refresh({saveReview:false}).catch(() => {});
        throw new Error("Loading this board’s layout. Copy the selection again when it is ready.");
      }
      boards[board.id] = structuredClone(board);
    }
    const selected = new Set(placements.map(p => p.id));
    const order = [...new Set([...(this.snapshot.reviewOrder || []),...selected])].filter(id => selected.has(id));
    const clipboard = {version:1,workspaceId:this.snapshot.workspaceId,placements:structuredClone(placements),items,boards,reviewOrder:order,
      ...(decorations.length ? {decorations:structuredClone(decorations)} : {}), ...(groups.length ? {groups:structuredClone(groups)} : {})};
    if (clipboardBytes(clipboard) > 900000) throw new Error("This selection is too large to paste at once. Copy fewer objects.");
    return clipboard;
  }
  installClipboard(bar) {
    const controls = document.createElement("div");
    controls.className = "workspace-clipboard-actions";
    controls.innerHTML = '<button type="button" id="workspace-copy" aria-keyshortcuts="Meta+C Control+C" disabled>Copy selection</button><button type="button" id="workspace-paste">Paste…</button>';
    bar.append(controls);
    $("workspace-copy").onclick = () => {
      // An explicit command: the copy event below skips its focus guard for this call only.
      if (this.commandBusy()) { toast("Finish the current action, then copy."); return; }
      this.explicitCopy = true;
      let copied = false;
      try { copied = document.execCommand("copy") && this.explicitCopied; }
      finally { this.explicitCopy = false; this.explicitCopied = false; }
      if (!copied) toast("Use ⌘/Ctrl-C to copy the selected objects.");
    };
    $("workspace-paste").onclick = () => {
      closePanel($("board-info"));
      $("viewport").focus({preventScroll:true});
      toast("Press ⌘/Ctrl-V here to paste board objects, a link, or text.");
    };
    document.addEventListener("copy", e => {
      if (!this.explicitCopy && (this.clipboardBlocked() || e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]"))) return;
      this.cutIntent.clear();
      try {
        const clipboard = this.copySnapshot();
        if (!clipboard || !e.clipboardData) return;
        const json = JSON.stringify(clipboard);
        e.clipboardData.clearData?.();
        try { e.clipboardData.setData(CLIPBOARD_MIME,json); } catch {}
        e.clipboardData.setData("text/plain",CLIPBOARD_PREFIX + json);
        e.preventDefault();
        if (this.explicitCopy) this.explicitCopied = true;
        const count = clipboard.placements.length + (clipboard.decorations?.length || 0);
        toast(count === 1 ? "Copied selection." : `Copied ${count} objects.`);
      } catch (error) { toast(error.message); }
    });
    document.addEventListener("cut", e => {
      if (this.clipboardBlocked() || e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]")) return;
      this.cutIntent.clear();
      try {
        if (this.canvasGroups().some(group => group.decorationIds.length && group.placementIds.some(id => this.selection.has(id))))
          throw new Error("Ungroup before cutting items from a group that includes drawings.");
        const clipboard=this.copySnapshot({cut:true});
        if (!clipboard || !e.clipboardData) return;
        const owner=this.snapshot.items[this.snapshot.ownerItemId];
        if (owner?.archivedAt || owner?.deletedAt || clipboard.placements.some(p=>p.archivedAt || this.snapshot.items[p.itemId]?.archivedAt))
          throw new Error("Restore archived items and their board before cutting them. Copy remains available.");
        clipboard.placements=clipboard.reviewOrder.map(id=>clipboard.placements.find(p=>p.id===id));
        const envelope=this.cutIntent.prepare(clipboard,this.snapshot.id), json=JSON.stringify(envelope);
        if (clipboardBytes(envelope)>900000) throw new Error("This cut selection is too large. Select fewer items.");
        e.clipboardData.clearData?.();
        try { e.clipboardData.setData(CLIPBOARD_MIME,json); } catch {}
        e.clipboardData.setData("text/plain",CLIPBOARD_PREFIX+json);
        e.preventDefault();
        this.cutIntent.changed();
        toast(`Cut ${clipboard.placements.length} ${clipboard.placements.length===1 ? "item" : "items"}. Paste on another board to move; Escape cancels.`);
      } catch(error) { this.cutIntent.clear(); toast(error.message); }
    });
    window.addEventListener("storage",e=>{if(e.key===this.cutIntent.key || e.key===null)this.syncCutMarks();});
    document.addEventListener("keydown",e=>{
      if(e.key!=="Escape" || this.clipboardBlocked() || e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]") || inPopup(e) || !this.cutIntent.active()) return;
      this.cancelCut();
    });
    document.addEventListener("paste", e => {
      if (this.clipboardBlocked() || e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]")) return;
      const files = eventFiles(e.clipboardData);
      if (files.length) {
        this.cutIntent.clear();
        e.preventDefault();
        try { validateImportFiles(files,{clipboard:true}); } catch (error) { toast(error.message); return; }
        this.importMedia(files);
        return;
      }
      let source;
      try { source = readClipboard(e.clipboardData,this.snapshot.workspaceId); }
      catch (error) { e.preventDefault(); toast(error.message); return; }
      if (!source) { this.cutIntent.clear(); return; }
      e.preventDefault();
      if (source.kind === "cut") this.pasteCut(source.clipboard);
      else {
        this.cutIntent.clear();
        const emoji=source.kind==="text"?emojiSticker(source.text):null;
        if(emoji)this.createEmojiSticker(emoji).catch(error=>toast(error.message));
        else this.pasteClipboard(source);
      }
    });
    window.addEventListener("pagehide", () => { this.pasteCancelled = true; this.pasteController?.abort(); });
  }
  cancelCut() {
    const intent=this.cutIntent.active();
    this.cutIntent.clear(intent);
    toast(intent?.operation ? "Cut marking cleared. Check the source and destination boards for the submitted move." : "Cut cancelled. The originals stay on their board.");
  }
  syncCutMarks() {
    const intent=this.cutIntent?.active();
    let ids=new Set();
    if(intent?.sourceBoardId===this.snapshot.id) {
      try { ids=new Set(JSON.parse(intent.payload).placements.map(p=>p.id)); } catch {}
    }
    for(const card of $("world")?.querySelectorAll(".workspace-card[data-placement]") || []) {
      const marked=ids.has(card.dataset.placement);
      card.classList.toggle("workspace-cut-pending",marked);
      if(marked) {card.dataset.cutPending="true";card.setAttribute("aria-description","Cut pending. Paste on another board to move.");}
      else {delete card.dataset.cutPending;card.removeAttribute("aria-description");}
    }
  }
  async pasteCut(clipboard) {
    this.pasteBusy=true;
    this.movePending=true;
    this.updateHistoryControls();
    let moved=false;
    try {
      await this.cutIntent.locked(clipboard,async intent=>{
        if(intent.sourceBoardId===this.snapshot.id) {toast("Open another board to paste this cut selection. The cut is still pending.");return;}
        if(intent.operation && intent.operation.targetBoardId!==this.snapshot.id)
          throw new Error("The previous move could not be confirmed. Paste on that same destination board to check it before trying elsewhere.");
        await this.refresh({saveReview:false});
        let operation=intent.operation;
        if(!operation) {
          operation={sourceBoardId:intent.sourceBoardId,placementIds:clipboard.placements.map(p=>p.id),targetBoardId:this.snapshot.id,
            targetPosition:this.pastePosition(clipboard),expectedSourcePlacements:clipboard.placements,expectedSourceReviewOrder:clipboard.reviewOrder};
          const patch={operation,operationId:crypto.randomUUID(),state:"inflight"};
          if(!this.cutIntent.update(intent,patch)) throw new Error("This cut was replaced. Cut the selection again.");
          intent={...intent,...patch};
        }
        if(intent.state!=="inflight") {
          if(!this.cutIntent.update(intent,{state:"inflight"})) throw new Error("This cut was replaced. Cut the selection again.");
          intent={...intent,state:"inflight"};
        }
        this.moveCommitting=true;
        let response;
        try {
          response=await this.writeStructural("move",operation,{recordHistory:false,includeHistory:true,operationId:intent.operationId});
        } catch(error) {
          this.cutIntent.update(intent,error.rejected ? {state:"pending",operation:null,operationId:null} : {state:"uncertain"});
          throw error;
        }
        moved=true;
        if(response.history) this.history.record(response.history,{type:"move",data:operation},intent.operationId);
        this.cutIntent.consume(intent);
        this.moveCommitting=false;
        this.clearFilters();
        this.selection=new Set(response.result.placementIds || []);
        await this.refresh({saveReview:false});
        this.hooks.revealPlacements?.(this.snapshot.placements.filter(p=>this.selection.has(p.id)));
        toast(`Moved ${clipboard.placements.length} ${clipboard.placements.length===1 ? "item" : "items"} here.`);
      });
    } catch(error) {
      this.moveCommitting=false;
      try {await this.refresh({saveReview:false});}catch{}
      toast(moved ? "Move saved. Reload the board to see it." : error.rejected ? `Cut not moved. ${error.message} Cut the selection again if its source changed.` : this.cutIntent.active()?.state === "uncertain" ? "Could not confirm the cut move. Paste on this same board to check it before trying elsewhere." : error.message || "Could not confirm the cut move.");
    } finally {
      this.moveCommitting=false;
      this.movePending=false;
      this.pasteBusy=false;
      this.syncCutMarks();
      this.updateHistoryControls();
    }
  }
  installFileDrop() {
    const viewport = $("viewport"), hint = document.createElement("div");
    hint.id = "workspace-import-drop";
    hint.className = "workspace-import-drop";
    hint.hidden = true;
    hint.setAttribute("role","status");
    document.body.append(hint);
    const clear = () => { hint.hidden = true; };
    const blocked = target => this.clipboardBlocked() || target.closest?.("input,textarea,select,[contenteditable],[role=dialog]") ? "Finish editing or the current action before importing files." : "";
    const show = e => {
      if (!hasFileDrag(e.dataTransfer)) return;
      if (e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]")) { clear(); return; }
      e.preventDefault();
      const message = blocked(e.target), rect = viewport.getBoundingClientRect();
      hint.textContent = message || "Drop images or PDFs onto this board";
      hint.dataset.state = message ? "blocked" : "ready";
      Object.assign(hint.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px"});
      hint.hidden = false;
      e.dataTransfer.dropEffect = message ? "none" : "copy";
    };
    viewport.addEventListener("dragenter",show);
    viewport.addEventListener("dragover",show);
    viewport.addEventListener("dragleave",e=>{if (!e.relatedTarget || !viewport.contains(e.relatedTarget)) clear();});
    viewport.addEventListener("drop",e=>{
      if (!hasFileDrag(e.dataTransfer)) return;
      if (e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog]")) { clear(); return; }
      const files = eventFiles(e.dataTransfer), point = this.mode === "canvas" ? this.canvasPoint({x:e.clientX,y:e.clientY}) : undefined;
      e.preventDefault();
      clear();
      const message = blocked(e.target);
      if (message) { toast(message); return; }
      try { validateImportFiles(files); } catch (error) { toast(error.message); return; }
      this.importMedia(files,point);
    });
    document.addEventListener("dragend",clear);
    document.addEventListener("keydown",e=>{if(e.key === "Escape") clear();});
    window.addEventListener("blur",clear);
    window.addEventListener("pagehide",clear);
  }
  async importMedia(files, point) {
    const source=this.structuralSource();
    this.pasteBusy = true;
    this.pasteCancelled = false;
    this.movePending = true;
    this.pasteController = new AbortController();
    this.updateHistoryControls();
    let written = false;
    try {
      toast(`Importing ${files.length === 1 ? "file" : files.length + " files"}…`);
      const placements = await importLayout(files);
      if (this.pasteCancelled) return;
      await this.refresh({saveReview:false});
      if (this.pasteCancelled) return;
      const targetPosition = point || this.pastePosition({placements});
      this.moveCommitting = true;
      const result = await this.client.importFiles(files,{workspaceId:this.snapshot.workspaceId,targetBoardId:this.snapshot.id,targetPosition,placements},this.pasteController.signal,source);
      written = true;
      this.moveCommitting = false;
      this.clearFilters();
      this.selection = new Set(result.placementIds || []);
      await this.refresh({saveReview:false});
      this.hooks.revealPlacements?.(this.snapshot.placements.filter(p=>this.selection.has(p.id)));
      this.focusCreated({placementIds:result.placementIds || []});
      toast(`Imported ${files.length} ${files.length === 1 ? "file" : "files"}.`);
    } catch (error) {
      this.moveCommitting = false;
      if (this.pasteCancelled) return;
      try { await this.refresh({saveReview:false}); } catch {}
      toast(written ? "Files imported. Reload the board to see them." : error.rejected || error.conflict ? `Import not saved. ${error.message}` :
        `Could not confirm the import. Check the latest board before trying again. ${error.message}`);
    } finally {
      this.pasteBusy = false;
      this.movePending = false;
      this.moveCommitting = false;
      this.pasteController = null;
      this.updateHistoryControls();
    }
  }
  pastePosition(clipboard) {
    const {width,height} = clipboardBounds(clipboard);
    const viewport = $("viewport").getBoundingClientRect();
    const top = this.canvasPoint({x:viewport.left + 24,y:viewport.top + 24});
    const bottom = this.canvasPoint({x:viewport.right - 24,y:viewport.bottom - 24});
    const occupied = this.snapshot.placements.filter(p => !p.removedAt && !p.deletedAt && !p.archivedAt)
      .map(p => this.whiteboard?.renderedPlacement(p) || p);
    if (clipboard.decorations?.length)
      occupied.push(...this.snapshot.decorations.map(d => decorationBounds(d,this.snapshot,this.whiteboard?.effectiveOverrides())));
    const free = point => !occupied.some(p => point.x < p.x + p.width + 16 && point.x + width + 16 > p.x &&
      point.y < p.y + p.height + 16 && point.y + height + 16 > p.y);
    const center = {x:Math.round((top.x + bottom.x - width) / 2),y:Math.round((top.y + bottom.y - height) / 2)};
    const previous = this.lastPastePosition;
    const inside = point => point.x >= top.x && point.y >= top.y && point.x + width <= bottom.x && point.y + height <= bottom.y;
    const next = previous && {x:previous.x + 32,y:previous.y + 32};
    if (next && inside(next) && free(next)) return next;
    const candidates = [];
    // At most 16 × 16 candidate points, regardless of zoom or board size.
    const columns = Math.max(0,Math.min(16,Math.floor((bottom.x - top.x - width) / 32) + 1));
    const rows = Math.max(0,Math.min(16,Math.floor((bottom.y - top.y - height) / 32) + 1));
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const point = {x:Math.round(top.x + (bottom.x - top.x - width) * (columns === 1 ? .5 : column / (columns - 1))),
        y:Math.round(top.y + (bottom.y - top.y - height) * (rows === 1 ? .5 : row / (rows - 1)))};
      if (free(point)) candidates.push(point);
    }
    candidates.sort((a,b) => Math.hypot(a.x - center.x,a.y - center.y) - Math.hypot(b.x - center.x,b.y - center.y));
    if (candidates.length) return candidates[0];
    if (next && next.x < bottom.x - 40 && next.y < bottom.y - 40) return next;
    return {x:Math.max(top.x,Math.min(center.x,bottom.x - width)),y:Math.max(top.y,Math.min(center.y,bottom.y - height))};
  }
  async duplicateSelection({explicit = false} = {}) {
    if ((explicit ? this.commandBusy() : this.clipboardBlocked()) || this.history?.busy) return;
    this.duplicatePending = true;
    try {
      const clipboard = this.copySnapshot();
      if (!clipboard) return;
      // Duplicate uses the copy transaction directly, leaving native clipboard
      // contents untouched. A successful duplicate cancels its captured Cut.
      const {x,y} = clipboardBounds(clipboard);
      return await this.pasteClipboard({kind:"duplicate",clipboard,targetPosition:{x:x+32,y:y+32}});
    } catch (error) { toast(error.message); }
    finally { this.duplicatePending = false; }
  }
  async pasteClipboard(source) {
    this.pasteBusy = true;
    this.pasteCancelled = false;
    this.movePending = true;
    this.updateHistoryControls();
    let written = false;
    const cut = source.kind === "duplicate" ? this.cutIntent.active() : null;
    try {
      let clipboard = source.clipboard;
      if (!clipboard) {
        let metadata = {};
        if (source.kind === "url") {
          toast("Preparing link preview…");
          this.pasteController = new AbortController();
          const timeout = setTimeout(() => this.pasteController.abort(),7000);
          try {
            const response = await swapFetch("/api/link-preview",{method:"POST",headers:{"Content-Type":"application/json","x-tinka-workspace":this.config.workspaceId},
              body:JSON.stringify({url:source.url}),signal:this.pasteController.signal},{workspaceId:this.config.workspaceId});
            if (response.ok) metadata = await response.json();
          } catch {} finally { clearTimeout(timeout); }
        }
        clipboard = externalClipboard(this.snapshot.workspaceId,source,metadata);
      }
      if (this.pasteCancelled) return;
      await this.refresh({saveReview:false});
      if (this.pasteCancelled) return;
      const targetPosition = source.targetPosition || this.pastePosition(clipboard);
      const operation = {clipboard,targetBoardId:this.snapshot.id,targetPosition};
      if (clipboardBytes({type:"pastePlacements",...operation}) > 900000)
        throw new Error("This paste is too large to save at once. Paste a smaller document or selection; its text has not been truncated.");
      this.moveCommitting = true;
      let result;
      if (source.kind === "duplicate") {
        const response = await this.writeStructural("pastePlacements",operation,{recordHistory:false,includeHistory:true});
        result = response.result;
        if (response.history) this.history.record(response.history,{type:"duplicate",data:operation});
      } else result = await this.writeStructural("pastePlacements",operation);
      written = true;
      if (source.kind === "duplicate") this.cutIntent.clear(cut);
      this.moveCommitting = false;
      this.lastPastePosition = targetPosition;
      this.clearFilters();
      const drawingIds = result.decorationIds || [];
      if (drawingIds.length && this.mode !== "canvas") this.setMode("canvas",false);
      this.whiteboard?.clearSelection({finishEdit:false,focus:false});
      this.selection = new Set(result.placementIds || []);
      await this.refresh({saveReview:false,afterRender:() => {
        if (drawingIds.length && this.selection.size) {
          this.setMixedGroup(drawingIds);
          this.syncSelection(); this.selectionMenu();
        } else if (drawingIds.length) this.whiteboard?.selectDecorations(drawingIds);
        const positions = this.snapshot.placements.filter(p => this.selection.has(p.id))
          .map(p => this.whiteboard?.renderedPlacement(p) || p);
        const ids = new Set(drawingIds);
        positions.push(...this.snapshot.decorations.filter(d => ids.has(d.id)).map(d => decorationBounds(d,this.snapshot,this.whiteboard?.effectiveOverrides())));
        this.hooks.revealPlacements?.(positions);
        this.focusCreated({placementIds:result.placementIds,decorationIds:drawingIds});
      }});
      const count = result.placementIds.length + drawingIds.length;
      const noun = drawingIds.length ? (count === 1 ? "object" : "objects") : (count === 1 ? "item" : "items");
      toast(source.kind === "url" ? "Link pasted." : source.kind === "text" ? "Document pasted." :
        `${source.kind === "duplicate" ? "Duplicated" : "Pasted"} ${count} ${noun}.`);
    } catch (error) {
      this.moveCommitting = false;
      try { await this.refresh({saveReview:false}); } catch {}
      const action = source.kind === "duplicate" ? "Duplication" : "Paste";
      toast(written ? `${action} saved. Reload the board to see it.` : error.conflict ? `${action} not saved. ${error.message}` :
        `Could not confirm ${source.kind === "duplicate" ? "duplication" : "the paste"}. ${error.message}`);
    } finally {
      this.pasteBusy = false;
      this.movePending = false;
      this.moveCommitting = false;
      this.pasteController = null;
      this.updateHistoryControls();
    }
  }
  // A drawn object's save runs until its refresh has landed. The board's command keys already wait for it (commandBusy);
  // Undo, Redo and Paste show it too, so they read busy until the board they would act on is the saved one.
  get decorationCommitting() { return !!this._decorationCommitting; }
  set decorationCommitting(value) {
    if (this._decorationCommitting === !!value) return;
    this._decorationCommitting = !!value;
    this.updateHistoryControls();
  }
  updateHistoryControls() {
    const busy = this.pointerGesture || this.decorationGesture || this.decorationCommitting || this.movePending || this.historyBusy || this.pasteBusy || this.arranging || this.client?.pendingWrites || this.saving || this.history?.busy;
    for (const direction of ["undo","redo"]) {
      const button = $("workspace-" + direction);
      if (!button) continue;
      const verb = direction === "undo" ? "Undo" : "Redo", label = this.history?.label(direction);
      button.textContent = label ? `${verb} ${label.toLowerCase()}` : verb;
      // Through the Edit toolbar's part (setButtonOff): the SDK writes the button's `disabled` from it.
      const off = !!busy || !this.history?.available(direction);
      setButtonOff(button, off);
      setTip(button, direction === "undo" ? "Undo movement, paste or removal" : "Redo movement, paste or removal");
      const quick = $("chrome-" + direction);
      if (quick) { setItemDisabled(quick, off); setTip(quick, label ? `${verb} ${label.toLowerCase()}` : verb); }
    }
    const copy = $("workspace-copy"), paste = $("workspace-paste");
    const hasDrawings = this.mode === "canvas" && (this.activeDecoration || this.decorationSelection.size);
    if (copy) setButtonOff(copy, !!busy || !this.clipboardCandidates().length && !hasDrawings);
    if (paste) setButtonOff(paste, !!busy);
  }
  async replayMovement(direction, {explicit = false, inReader = false} = {}) {
    if (this.pointerGesture || this.decorationGesture || this.movePending || this.historyBusy || this.pasteBusy || this.history?.busy || this.arranging || this.client.pendingWrites || this.saving ||
        (!explicit && !inReader && document.activeElement?.closest("input,textarea,select,[contenteditable],[role=dialog]")) || !inReader && document.querySelector("dialog[open],ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]") ||
        !this.history.available(direction)) return;
    this.historyBusy = true;
    this.movePending = true;
    this.updateHistoryControls();
    try {
      // Refresh the revision without flushing review drafts. The server receipt
      // independently checks the affected arrangements before changing them.
      await this.refresh({saveReview:false});
      const result = await this.history.replay(direction);
      if (!result) return;
      await this.refresh({saveReview:false});
      if (inReader) this.widgets?.tellAll();
      toast(`${direction === "undo" ? "Undid" : "Redid"} ${result.label.toLowerCase()}.`);
    } catch (error) {
      try { await this.refresh({saveReview:false}); } catch {}
      toast(error.conflict ? `Movement history could not apply because the board changed. ${error.message}`
        : `Could not confirm the history change. Check the latest board before trying again. ${error.message}`);
    } finally {
      this.historyBusy = false;
      this.movePending = false;
      this.updateHistoryControls();
    }
  }
  setMode(mode, rebuild = true) {
    this.mode = mode;
    this.whiteboard?.reconcileSelection();
    // A view-only render (?overview) never changes this browser's saved layout.
    if (!this.hooks.viewOnly) try {
      localStorage.setItem(
        `tinka/${this.config.workspaceId}/${this.snapshot.id}/layout`,
        mode,
      );
    } catch {}
    document.body.dataset.boardLayout = mode;
    document.querySelectorAll(".workspace-segments").forEach(seg => setSegmented(seg, mode));
    this.hooks.mode(mode);
    this.syncEditTools?.();
    if (mode !== "canvas" && this.commentPins?.armed) this.commentPins.arm(false);
    this.commentPins?.renderBar();
    if (rebuild) this.rebuild();
  }
  // Grid's order is this browser's view of the board, remembered like its layout. It never
  // touches the saved arrangement or comparison order. Board order puts newer boards first
  // in their own slots.
  gridOrder(entries) {
    if (this.gridSort === "name") return [...entries].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric:true, sensitivity:"base" }));
    if (this.gridSort === "changed") return newestBoardsFirst(entries, c => this.changedOf(c.graphItem)?.at);
    return newestBoardsFirst(entries, c => this.snapshot.childBoardCreatedAt?.[c.graphItem.childBoardId], c => !!c.graphItem.childBoardId);
  }
  // Under an open comment card, Last changed keeps the cards where they are and adds new ones at the
  // end; settleGrid puts them in order once the card closes.
  heldGridOrder(entries) {
    const sorted = this.gridOrder(entries);
    if (this.gridSort !== "changed" || !document.querySelector(".ct-card")) return sorted;
    const shown = new Map([...$("world").querySelectorAll(".workspace-grid-round .workspace-card")].map((card, index) => [card.dataset.placement, index]));
    const at = c => shown.get(c.placement.id) ?? shown.size, held = [...sorted].sort((a, b) => at(a) - at(b));
    if (held.some((c, index) => c !== sorted[index])) this.gridStale = true;
    return held;
  }
  setGridSort(sort) {
    if (!["changed", "name", "board"].includes(sort) || sort === this.gridSort) return;
    this.gridSort = sort;
    try { localStorage.setItem(this.gridSortKey, sort); } catch {}
    this.rebuild();
  }
  build(concepts, versionCard = null) {
    if (!versionCard) this.whiteboard?.reconcileSelection();
    const world = $("world");
    this.drawnCards.active = this.mode === "canvas" && !this.hooks.viewOnly;
    if (this.mode === "canvas" && !versionCard) {
      this.whiteboard?.refreshAutoFit();
      const overrides = this.whiteboard?.effectiveOverrides();
      const entries = [
          ...concepts.map((c) => this.whiteboard?.renderedPlacement(c.placement) || c.placement),
          ...(this.snapshot.decorations || []).map(d => decorationBounds(d,this.snapshot,overrides)),
        ],
        origin = {
          x: 70 - Math.min(0, ...entries.map((e) => e.x || 0)),
          y: 70 - Math.min(0, ...entries.map((e) => e.y || 0)),
        };
      if (this.origin)
        this.hooks.shiftOrigin(
          origin.x - this.origin.x,
          origin.y - this.origin.y,
        );
      this.origin = origin;
    } else if (!versionCard) this.whiteboard?.clearAutoFit();
    if (!versionCard) { this.planAges(concepts); this.gridStale = false; }
    // Keep the URL stamped by live content updates when its source is unchanged.
    // Cards and drawn elements paint in the board's one shared stacking order.
    const stackRank = this.mode === "canvas" ? stackRanks(this.snapshot, {fresh:true}) : null;
    const previews = new Map((versionCard ? [versionCard] : [...world.querySelectorAll("[data-placement]")]).map(card =>
      [card.dataset.placement, { frame: card.querySelector(".workspace-live-preview iframe"), picture: card.querySelector(".workspace-page-picture"), image: card.querySelector(".workspace-card-preview > img:not(.workspace-page-picture)"), pdf:card.querySelector(".workspace-pdf-preview") }]));
    const renderCard = (c) => {
      const item = c.graphItem,
        p = c.placement,
        version = this.displayedFileVersion(c),
        img = version ? null : resourceURL(item.preview?.resource) || remoteURL(item.preview?.url),
        url =
          item.content?.resource &&
          ["image", "video"].includes(item.content.kind)
            ? resourceURL(item.content.resource)
            : null;
      const panel = p.presentation?.mode === "panel",
        icon = p.presentation?.mode === "icon",
        viewport = p.presentation?.viewport || { width: 1000, height: 720 };
      const documentContent = item.content?.kind === "markdown" && item.content?.resource && !item.content?.url;
      const selected = this.selection.has(p.id),
        unavailable = ["reserved", "building"].includes(item.build?.state),
        live = !icon && !unavailable && !img && (documentContent ||
          item.content?.kind === "html" && item.content?.resource && !item.content?.url);
      const excerpt = !!documentContent;
      const review = { ...item.review, ...this.pendingReview.get(item.id) };
      const previewSource = JSON.stringify([item.id, version?.content || item.content || null, version?.id, documentContent ? (panel ? "document-panel" : "document-card") : null]), previous = previews.get(p.id);
      let documentPreview = documentContent
        ? `/app/media.html?${new URLSearchParams({kind:"markdown",root:item.content.resource.rootId,path:item.content.resource.path,name:item.title,item:item.id,chrome:"none",mode:panel?"panel":"card"})}` : null;
      if (documentPreview) { const stamp=new URL(this.hooks.preview(c),location.href).searchParams.get("v"); if(stamp) documentPreview += `&v=${encodeURIComponent(stamp)}`; }
      const preview = previous?.frame?.dataset.previewSource === previewSource
        ? previous.frame.getAttribute("src") : previous?.picture?.dataset.previewSource === previewSource
        ? previous.picture.dataset.page : documentPreview || this.hooks.preview(c, version);
      if (live && !documentContent) this.drawnCards.show(p.id, previewSource, version?.id);
      const picture = live && !documentContent ? this.drawnCards.page(p.id, version?.id) : null;
      const imageSource = JSON.stringify([item.id, img || url]);
      if (img || url && item.content.kind === "image") this.drawnCards.show(p.id, imageSource, img || url);
      const image = previous?.image?.dataset.previewSource === imageSource
        ? previous.image.dataset.full : img || url;
      const pdf = !img && item.content?.kind === "pdf" ? resourceURL(item.content.resource) : null;
      const pdfSource = JSON.stringify([item.id,pdf]);
      const pdfURL = previous?.pdf?.dataset.previewSource === pdfSource ? previous.pdf.getAttribute("src") : pdf && pdfPreviewURL(pdf);
      const voteState = this.feedback?.voteState?.(item.id) || {mine:null};
      const choice = voteState.mine ? voteState.mine[0].toUpperCase() + voteState.mine.slice(1) : "Vote";
      const featuredBoard = p.presentation?.featuredFrom && this.snapshot.childBoards?.[p.presentation.featuredFrom];
      const featuredMissing = featuredBoard && !featuredBoard.placements.some(entry => entry.itemId === item.id && !entry.removedAt && !entry.deletedAt && !entry.archivedAt);
      const sourceLine = p.presentation?.featuredFrom ? `<div class="workspace-feature-source"><a href="/boards/${encodeURIComponent(p.presentation.featuredFrom)}/?from=${encodeURIComponent(this.snapshot.id)}" aria-label="Open source board ${esc(featuredBoard?.title || '')}">From ${esc(featuredBoard?.title || 'source board')} ↗</a>${featuredMissing ? '<span>Not currently in source</span>' : ''}</div>` : '';
      const boardTile = !!item.childBoardId, placeOnly = boardTile && !item.content;
      const childBoard = boardTile ? this.snapshot.childBoards?.[item.childBoardId] : null;
      const childCount = childBoard ? childBoard.placements.filter(entry => !entry.removedAt && !entry.deletedAt && !entry.archivedAt).length : this.snapshot.boardCovers?.[item.childBoardId]?.count;
      const placeMeta = boardTile ? `<span class="workspace-place-meta">Board${Number.isFinite(childCount) ? ` · ${holds(childCount, childBoard?.decorations?.length)}` : ""}</span>` : "";
      const dated = ageName(this.changedOf(item), !!this.agePlan?.tags.get(p.id)?.newest);
      const named = base => `data-age-base="${esc(base)}" aria-label="${esc(base + dated)}"`;
      const badges = `<span class="workspace-badges" aria-hidden="true">${review.star ? '<span class="workspace-badge workspace-badge-star" data-tip="Favorite"><svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z"/></svg></span>' : ""}${review.note ? '<span class="workspace-badge workspace-badge-note" data-tip="Has notes"><svg viewBox="0 0 24 24"><path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M9 11h6M9 15h4"/></svg></span>' : ""}${voteState.mine ? `<span class="workspace-badge workspace-badge-vote" data-tip="Your vote">${esc(choice)}</span>` : ""}</span>`;
      const tileNumber = String(c.shownNumber ?? "").trim().slice(0, 8);
      const titleButton = `${tileNumber ? `<span class="workspace-concept-number workspace-caption-number">${esc(tileNumber)}</span>` : ""}<button type="button" class="workspace-panel-title" ${unavailable ? "disabled" : ""} data-open="${esc(c.key)}" data-tip="${esc(item.title)}" data-tip-truncated ${named(item.title)}>${esc(item.title)}</button>`;
      const select = `<button type="button" class="workspace-select-dot" data-placement-select="${esc(p.id)}" aria-pressed="${selected}" aria-label="${selected ? "Deselect" : "Select"} ${esc(item.title)}" data-tip="${selected ? "Deselect" : "Select"} (or Shift-click the item)"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 10.2 3 3 6-6.4"/></svg></button>`;
      const ticker = version && !unavailable && !this.hooks.viewOnly ? this.fileVersionTicker(item, version, p.id) : "";
      const footer = `<footer class="workspace-item-footer workspace-panel-caption">${p.presentation?.featuredFrom ? `<div class="workspace-feature-caption">${panel ? titleButton : ''}${sourceLine}</div>` : panel ? titleButton : placeMeta || '<span class="workspace-item-spacer" aria-hidden="true"></span>'}${ticker}${badges}${this.mode === "canvas" ? `<button type="button" class="workspace-resize" data-resize="${esc(p.id)}" aria-label="Resize bottom right of ${esc(item.title)}" data-tip="Drag to resize, or focus and use arrow keys" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown">◢</button>` : ""}</footer>`;
      const more = `<button type="button" class="workspace-tile-more" data-item-controls="${esc(p.id)}" data-controls-focus="menu" aria-label="Actions for ${esc(item.title)}" aria-haspopup="menu" aria-expanded="${this.tileMenuPlacement === p.id}" data-tip="Item actions"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/></svg>${review.note ? '<span class="workspace-note-dot" aria-hidden="true"></span>' : ""}</button>`;
      const toolbar = rovingMarkup(`<div class="workspace-tile-toolbar" role="toolbar" data-roving aria-label="Actions for ${esc(item.title)}"><button type="button" class="workspace-tool-open" ${unavailable ? "disabled" : ""} data-open="${esc(c.key)}" aria-label="${placeOnly ? "Open board" : "Open"} ${esc(item.title)}">${placeOnly ? "Open board" : "Open"}</button>${this.editableDocument(item) ? `<button type="button" class="workspace-tool-open workspace-tool-edit" data-edit-document-item="${esc(item.id)}" aria-label="Edit ${esc(item.title)}" data-tip="Edit document" aria-keyshortcuts="E">Edit</button>` : ""}<button type="button" data-item-feedback="${esc(item.id)}" aria-label="Comments on ${esc(item.title)}" data-tip="Comments"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h7"/></svg></button><button type="button" class="workspace-vote-trigger" data-item-vote="${esc(item.id)}"${this.feedback?.showsVote?.(item.id) === false ? " hidden" : ""} data-vote-value="${esc(voteState.mine || "")}" aria-haspopup="dialog" aria-pressed="${!!voteState.mine}" aria-label="Vote on ${esc(item.title)}${voteState.mine ? `. Your vote: ${esc(choice)}` : ""}" data-tip="${voteState.mine ? `Your vote: ${esc(choice)}` : "Vote"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10H3v10h18V10h-2M3 14h18M8 3h8v9H8z"/><path d="m10 7 2 2 3-3"/></svg><span data-vote-summary>${esc(choice)}</span></button><button type="button" class="shortlist" data-star="${esc(c.key)}" aria-label="Favorite ${esc(item.title)}" aria-pressed="${!!review.star}" data-tip="Favorite"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z"/></svg></button></div>`);
      const pagePicture = () => `<img class="workspace-page-picture" src="${esc(picture.src)}" data-page="${esc(preview)}" data-preview-source="${esc(previewSource)}" data-title="${esc(item.title)} ${panel ? "design" : "live"} preview" alt="${esc(item.title)} preview" decoding="sync">`;
      const widget = item.content?.kind === "widget" && !unavailable;
      const visual = widget ? widgetHost(item.id, item.title) : unavailable
        ? `<div class="workspace-build-placeholder"><strong>${item.build.state === "building" ? "In progress" : "Reserved"}</strong><span>${esc(item.build.message || "The preview will appear when this work is ready for review.")}</span></div>`
        : picture && !picture.live ? pagePicture()
        : live ? `${picture ? pagePicture() : ""}<iframe ${excerpt ? 'class="workspace-document-excerpt"' : ""} src="${esc(preview)}" data-preview-source="${esc(previewSource)}" title="${esc(item.title)} ${panel ? "design" : "live"} preview" tabindex="-1" loading="lazy" inert></iframe>`
        : img || (url && item.content.kind === "image") ? `<img src="${esc(this.drawnCards.image(p.id, image, img || url))}" data-full="${esc(image)}" data-preview-source="${esc(imageSource)}" referrerpolicy="no-referrer" alt="${esc(item.title)} preview" loading="${this.drawnCards.of(p.id, "image", img || url) ? "eager" : "lazy"}" decoding="async">`
        : pdf ? `<div class="workspace-pdf-fallback"><strong>${esc(item.title)}</strong><span>PDF · ${pdfSupported() ? "Page 1 preview" : "Preview unavailable in this browser"}</span><small>Open to read all pages or download the original.</small></div>${pdfSupported() ? `<iframe class="workspace-pdf-preview" src="${esc(pdfURL)}" data-preview-source="${esc(pdfSource)}" title="${esc(item.title)} first page" loading="lazy" tabindex="-1" inert></iframe>` : ""}`
        : item.childBoardId && !item.content ? coverMarkup(this.snapshot.boardCovers?.[item.childBoardId],item.childBoardId)
        : item.content?.text ? `<div class="workspace-document-preview">${esc(item.content.text.slice(0,2400))}</div>`
        : `<span class="workspace-title-art">${esc(item.preview?.text || item.title)}</span>`;
      const paper = paperVariables(p.presentation?.paper, theme => boardSurfaces(this.snapshot, theme, surfacePoints(p))[0]);
      const pos = this.mode === "canvas" ? (this.whiteboard?.renderedPlacement(p) || p) : p;
      const dimensions = this.mode === "canvas"
        ? `left:${pos.x + this.origin.x}px;top:${pos.y + this.origin.y}px;width:${p.width}px;height:${p.height}px;z-index:${stackRank?.get(stackRef("placement", p.id)) || 1};`
        : panel || icon ? `width:${p.width}px;height:${p.height}px;` : "";
      return `<article tabindex="-1" class="workspace-card ${panel ? "workspace-panel" : icon ? "workspace-icon" : "workspace-compact"} ${selected ? "selected" : ""} ${selected && this.selection.size === 1 ? "solo" : ""} ${boardTile ? "workspace-board-tile" : ""} ${placeOnly ? "workspace-place-only" : ""} ${this.revealFlash?.has(p.id) ? "navigator-revealed" : ""} ${this.isMatch(item.id) ? "is-match" : ""} ${this.pulsePlacement === p.id ? "return-pulse" : ""}" data-key="${esc(c.key)}" data-placement="${esc(p.id)}" ${kindAttributes(item)}${versionSheets(item) ? ` data-sheets="${versionSheets(item)}"` : ""} data-build-state="${esc(item.build?.state || "ready")}"${paper ? " data-custom-paper" : ""} style="${dimensions}${paper}--panel-viewport-width:${viewport.width}px;--panel-viewport-height:${viewport.height}px;">${select}${more}<div class="workspace-card-body">${icon ? `<button type="button" class="workspace-icon-entry" ${unavailable ? "disabled" : ""} data-open="${esc(c.key)}" ${named("Open " + item.title)}><span aria-hidden="true">${item.childBoardId ? "▱" : item.content?.kind === "image" ? "▧" : item.content?.kind === "html" ? "▤" : item.content?.kind === "widget" ? "☑" : "◇"}</span><strong>${esc(item.title)}</strong></button>` : `<div class="workspace-card-preview ${panel ? "workspace-panel-preview" : ""} ${live ? "workspace-live-preview" : ""} ${excerpt ? "workspace-document-excerpt-preview" : ""} ${widget ? "widget-face" : ""}" ${live && !documentContent || panel ? `data-preview-width="${viewport.width}" data-preview-height="${viewport.height}"` : ""}>${visual}${widget ? "" : `<button type="button" class="workspace-preview-launch" ${unavailable ? "disabled" : ""} data-open="${esc(c.key)}" ${named((placeOnly ? "Open board " : "Open ") + item.title)}><span>${placeOnly ? 'Open board <kbd aria-hidden="true">↵</kbd>' : `Open ${esc(item.title)} ↗`}</span></button>`}</div>${!panel ? `<div class="workspace-card-copy"><div class="workspace-compact-meta">${tileNumber ? `<span class="workspace-concept-number">${esc(tileNumber)}</span>` : ""}${unavailable ? `<span class="workspace-build-label">${item.build.state === "building" ? "In progress" : "Reserved"}</span>` : ""}</div><h3 aria-label="${esc(item.title)}"><button type="button" ${unavailable ? "disabled" : ""} data-open="${esc(c.key)}" ${named(item.title)}>${esc(item.title)}</button></h3>${item.description ? `<p>${esc(item.description)}</p>` : ""}${item.question ? `<p class="workspace-question">${esc(item.question)}</p>` : ""}${item.childBoardId && item.content ? `<button type="button" class="workspace-child" data-child-board="${esc(item.childBoardId)}">Open board ↗</button>` : ""}</div>` : ""}`}</div>${footer}${toolbar}${this.mode === "canvas" && !this.hooks.viewOnly ? tileResizeEdges : ""}${this.hooks.viewOnly ? "" : ageTagHTML}</article>`;
    };
    // The roving group (board-focus.js): one Tab stop for the board's items.
    const card = c => this.boardFocus.cardMarkup(renderCard(c), c.placement.id, c.graphItem.title, ageName(this.changedOf(c.graphItem), !!this.agePlan?.tags.get(c.placement.id)?.newest));
    if (versionCard) {
      const template = document.createElement("template");
      template.innerHTML = card(concepts[0]);
      this.reconcileChildren(versionCard, template.content.firstElementChild);
      this.drawnCards.collect(); this.drawnCards.request();
      this.ageZoom = null; this.syncAges();
      return;
    }
    const cards = concepts.map(card).join("");
    const groups = new Map();
    for (const c of concepts) {
      if (!groups.has(c.round)) groups.set(c.round, []);
      groups.get(c.round).push(c);
    }
    const grid = [...groups]
      .map(([id, entries]) => {
        const r = this.snapshot.rounds.find((r) => r.id === id) || {
          title: "On this board",
        };
        // Grid's order, on the first group: a segmented control (arrows sort as they move).
        const sorter = id === groups.keys().next().value ? segmentedHTML({label:"Sort this Grid", className:"workspace-grid-sort", value:this.gridSort,
          items:[["changed", "Last changed"], ["name", "Name"], ["board", "Board order"]].map(([value, label]) => ({value, label, attrs:{"data-grid-sort":value}}))}) : "";
        return `<section class="workspace-grid-round" data-round="${esc(id)}"><header><p class="workspace-eyebrow">${r.number ? "ROUND " + esc(r.number) : "ITEMS"}${r.date ? " · " + esc(r.date) : ""}</p><h2>${esc(r.title || "Exploration")}</h2>${r.description ? `<p>${esc(r.description)}</p>` : ""}${sorter}</header><div class="workspace-cards">${this.heldGridOrder(entries).map(card).join("")}</div></section>`;
      })
      .join("");
    // On Canvas, stickies, shapes, text, regions and arrows also make a board non-empty.
    const canvasEmpty = !cards && !(this.snapshot.decorations || []).length;
    const lostFocus = this.boardFocus.lostBox();
    // A rebuild takes the comment layer out of the world and puts it back (syncGeometry): a pin that has focus keeps it.
    const pinFocus = this.commentPins?.focusToken();
    this.reconcile(world, `${this.mode === "canvas" ? this.decorations() : ""}${this.mode === "grid" ? grid || '<p class="workspace-empty">Nothing here yet. Add an idea or clear a filter.</p>' : `<div class="workspace-cards">${canvasEmpty ? '<p class="workspace-empty">Nothing here yet. Add an idea or clear a filter.</p>' : cards}</div>`}`);
    // The foot's kind legend counts exactly the cards just drawn.
    (this.kindLegend ||= new KindLegend(world)).update(this.snapshot.id);
    void (this.widgets ||= new BoardWidgets(this)).mount(world).catch(error => console.error(error));
    this.boardFocus.ensureStop(lostFocus);
    // A card being edited in place keeps its editing state across re-renders.
    if (this.documentEditing) import("./board-document.js").then(m => m.reapplyEditing(this)).catch(() => {});
    this.updateWorldBounds(concepts);
    const bg = this.snapshot.background || {};
    this.boardColorSync?.();
    const canvas = $("viewport");
    if (this.paintedBoardColor !== bg.color) {
      const variables = boardColorVariables(bg.color);
      for (const role of ["color","ring","pattern"]) for (const theme of ["light","dark"]) {
        const key = `--board-${role}-${theme}`;
        if (variables[key]) canvas.style.setProperty(key, variables[key]);
        else canvas.style.removeProperty(key);
      }
      this.paintedBoardColor = bg.color;
    }
    world.style.backgroundImage = resourceURL(bg.resource)
      ? `url("${resourceURL(bg.resource)}")`
      : "";
    this.selectionMenu();
    this.syncCutMarks();
    this.sizePreviews();
    this.coverObserver = observeCovers(world,this.coverObserver);
    this.drawnCards.collect();
    this.hooks.layout();
    // New cards, sizes and versions may need pictures; moving things does not.
    const wants = JSON.stringify([this.mode, concepts.map(c => [c.placement.id, c.placement.presentation, c.graphItem.content, c.graphItem.preview, c.graphItem.versionStack?.defaultId])]);
    if (wants !== this.pictureWants) { this.pictureWants = wants; this.drawnCards.request(); }
    this.syncAges();
    this.positionContext();
    this.syncGeometry();
    this.commentPins?.restoreFocus(pinFocus);
    this.settleGrid();
  }
  reconcile(parent, markup) {
    const template = document.createElement("template");
    template.innerHTML = markup;
    this.reconcileChildren(parent, template.content);
  }
  reconcileChildren(parent, fresh) { reconcileChildren(parent, fresh); }
  updateCovers(covers) {
    if (!covers) return;
    this.snapshot.boardCovers = covers;
    const world = $('world');
    for (const el of world.querySelectorAll('[data-cover-board]')) {
      const template = document.createElement('template');
      template.innerHTML = coverMarkup(covers[el.dataset.coverBoard],el.dataset.coverBoard);
      const fresh = template.content.firstElementChild;
      if (fresh?.classList.contains('board-collage')) {
        el.dataset.coverCount = fresh.dataset.coverCount;
        this.reconcileChildren(el,fresh);
      }
    }
    this.coverObserver = observeCovers(world,this.coverObserver);
  }
  sizePreviews() {
    this.previewObserver?.disconnect();
    this.previewObserver = new ResizeObserver((entries) => {
      for (const { target } of entries) this.sizePreview(target);
    });
    // Read every size, then write: one layout for the whole board instead of one per page.
    const previews = [...document.querySelectorAll(".workspace-live-preview")], scales = previews.map((el) => this.previewScale(el));
    previews.forEach((el, index) => {
      el.style.setProperty("--preview-scale", String(scales[index]));
      this.previewObserver.observe(el);
    });
  }
  sizePreview(el) { el.style.setProperty("--preview-scale", String(this.previewScale(el))); }
  previewScale(el) {
    const width = Number(el.dataset.previewWidth) || 1000,
      height = Number(el.dataset.previewHeight) || 720;
    return !el.classList.contains("workspace-document-excerpt-preview")
      ? Math.min(el.clientWidth / width, el.clientHeight / height)
      : el.clientWidth / width;
  }
  // The selection bar is one ui-toolbar built once; a selection change updates it in place (labels, which actions show),
  // so a focused action stays focused and the toolbar keeps its place in the tab order (one Tab stop, arrows along it).
  selectionMenu() {
    // Only another selection closes the bar's menus: a waiting live update is drawn as soon as focus leaves the field or
    // handle that held it, which is often the very press that opens one of them.
    const shown = [...this.selection, "|", ...(this.decorationSelection || [])].join();
    if (shown !== this.barSelection) { this.closeArrangeMenu(); this.selectionActions?.close(); }
    this.barSelection = shown;
    const el = $("workspace-selection");
    if (!el.dataset.built) {
      el.dataset.built = "1";
      const part = html => `<ui-toolbar-button>${html}</ui-toolbar-button>`;
      el.innerHTML = `<strong role="status"></strong>`
        + part(`<button type="button" class="tk-btn tk-sm" data-arrange-open aria-haspopup="menu" aria-expanded="false" data-tip="Align, distribute, tidy into a grid" hidden>${ARRANGE_ICON}<span>Arrange</span></button>`)
        + part(`<button type="button" class="tk-btn tk-sm" data-bulk="move"></button>`)
        + part(`<button type="button" class="tk-btn tk-sm tk-icon" data-selection-more aria-label="More selection actions" aria-haspopup="menu" aria-expanded="false" data-tip="More selection actions">${MORE_SELECTION_ICON}</button>`)
        + `<span class="tk-divider" aria-hidden="true"></span>`
        + part(`<button type="button" class="tk-btn tk-sm tk-icon" data-bulk="clear" aria-label="Clear selection" aria-keyshortcuts="Escape" data-tip="Clear selection"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg></button>`);
      el.querySelectorAll("[data-bulk]").forEach((b) => (b.onclick = () => this.bulk(b.dataset.bulk)));
      el.querySelector("[data-arrange-open]").onclick = event => this.arrangeMenu(event.currentTarget, event);
      el.querySelector("[data-selection-more]").onclick = event => this.moreSelectionActions(event.currentTarget, event);
      // Arrange and More are menu buttons in the bar: ArrowDown opens their menus at the first item.
      openOnArrowDown(el, "[data-arrange-open]", (event, button) => { if (button.getAttribute("aria-expanded") !== "true") this.arrangeMenu(button, event); });
      openOnArrowDown(el, "[data-selection-more]", (event, button) => { if (button.getAttribute("aria-expanded") !== "true") this.moreSelectionActions(button, event); });
      tips(el);
    }
    el.hidden = !this.selection.size;
    const count = this.selectedCount();
    el.querySelector("strong").textContent = `${count} selected`;
    const mixed = this.mixedGroup && this.decorationSelection.size;
    const move = el.querySelector('[data-bulk="move"]');
    move.hidden = this.lockedGroupSelected();
    move.textContent = mixed ? `Move ${this.selectedCards()}…` : "Move…";
    el.querySelector("[data-arrange-open]").hidden = !(this.mode === "canvas" && count >= 2 && this.arrangeObjects().length >= 2);
    this.updateHistoryControls();
    this.emitSelection();
    this.positionEditTools();
  }
  // Selected cards are in a group with drawn elements: the group stays whole, so nothing that would take only its cards
  // to another board is offered.
  lockedGroupSelected() {
    return this.canvasGroups().some(group => group.placementIds.some(id => this.selection.has(id)) && group.decorationIds.length);
  }
  selectedCards() { return `${this.selection.size} card${this.selection.size === 1 ? "" : "s"}`; }
  // The bar's More menu: every action without a key of its own. With drawn elements selected too, the actions that take
  // only the cards say so.
  moreSelectionActions(anchor, event) {
    this.closeArrangeMenu();
    const menu = this.selectionActions ||= new SelectionActionsMenu();
    const locked = this.lockedGroupSelected(), mixed = this.mixedGroup && this.decorationSelection.size, cards = this.selectedCards();
    const entries = [], add = (action, label, options = {}) => entries.push({action, label, ...options});
    if (this.selection.size === 1) {
      if (this.selectedDocument()) add("edit-document", "Edit document", {shortcut:"e"});
      add("details", mixed ? "Card details…" : "Details…", {shortcut:"mod+i"});
    }
    const grouping = this.groupAction();
    if (grouping) add("canvas-group", grouping.label, {shortcut:"mod+g"});
    if (!locked) {
      add("feature", mixed ? `Show ${cards} on parent…` : "Show on parent…");
      add("reference", mixed ? `Add reference to ${cards}…` : "Add reference…");
      add("new-board-around", mixed ? `New board around ${cards}…` : "New board around selection…");
    }
    entries.push("separator");
    if (!locked) add("archive", this.filters.archive ? (mixed ? `Restore ${cards} here` : "Restore here") : (mixed ? `Archive ${cards} here` : "Archive here"));
    add("remove", "Remove from board…", {danger:true});
    menu.toggle({anchor, event, entries, context:"board", attribute:"data-bulk", returnTo:"#workspace-selection [data-selection-more]",
      run:action => {
        if (action === "details") this.itemControls([...this.selection][0], "notes");
        else if (action === "edit-document") { const doc = this.selectedDocument(); if (doc) this.editDocument(doc.id); }
        else this.bulk(action);
      }});
  }
  // A brief green pulse that survives keyed reconciliation while it plays.
  pulse(id) {
    clearTimeout(this.pulseTimer);
    this.pulsePlacement = id;
    const card = $("world").querySelector(`[data-placement="${CSS.escape(id)}"]`);
    if (card) { card.classList.remove("return-pulse"); void card.offsetWidth; card.classList.add("return-pulse"); }
    this.pulseTimer = setTimeout(() => { this.pulsePlacement = null; $("world").querySelector(`[data-placement="${CSS.escape(id)}"]`)?.classList.remove("return-pulse"); }, 1800);
  }
  syncSelection() {
    this.checkMixedGroup();
    for (const card of $("world").querySelectorAll(".workspace-card[data-placement]")) {
      const selected = this.selection.has(card.dataset.placement);
      card.classList.toggle("selected", selected);
      card.classList.toggle("solo", selected && this.selection.size === 1);
      const button = card.querySelector("[data-placement-select]");
      if (!button) continue;
      const p = this.snapshot.placements.find(p => p.id === card.dataset.placement);
      const title = this.snapshot.items[p?.itemId]?.title || "item";
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-label", `${selected ? "Deselect" : "Select"} ${title}`);
      setTip(button, `${selected ? "Deselect" : "Select"} (or Shift-click the item)`);
    }
    const count = $("workspace-selection").querySelector("strong");
    if (count) count.textContent = `${this.selectedCount()} selected`;
    this.updateHistoryControls();
    this.emitSelection();
  }
  // The left panel lights the matching rows from this event.
  emitSelection() {
    const placementIds = [...this.selection].filter(id => this.snapshot.placements.some(p => p.id === id));
    const signature = JSON.stringify(placementIds);
    if (signature === this.selectionSignature) return;
    this.selectionSignature = signature;
    document.dispatchEvent(new CustomEvent("tinka:selection", { detail: { boardId: this.snapshot.id, placementIds } }));
  }
  async bulk(type) {
    const ids = type === "remove" ? this.clipboardCandidates().map(p => p.id) : [...this.selection];
    try {
      if (type === "clear") {
        this.whiteboard?.clearSelection({finishEdit:true,focus:false});
        this.selection.clear();
        this.build(this.hooks.concepts());
        return;
      }
      if (type === "feature") {
        await featureOnParentDialog(this.client, {sourceBoardId:this.snapshot.id, placementIds:ids,
          refresh:async () => {this.selection.clear(); await this.refresh({saveReview:false});}});
        return;
      }
      if (type === "move" || type === "reference") {
        await destinationDialog(this.client, {
          sourceBoardId: this.snapshot.id,
          placementIds: ids,
          kind: type,
          refresh: async () => {
            this.selection.clear();
            await this.refresh({saveReview:false});
          },
        });
        return;
      }
      if (type === "canvas-group") {
        await this.toggleCanvasGroup();
        return;
      }
      if (type === "new-board-around") {
        this.newBoardAround(ids);
        return;
      }
      if (type === "remove") {
        if (!ids.length) return;
        const drawnCount = this.groupDecorations().length;
        if (await confirmDialog({
          title: "Remove from this board",
          description: `Remove ${ids.length} placement${ids.length === 1 ? "" : "s"} from this board${drawnCount ? ` and delete ${drawnCount} drawn element${drawnCount === 1 ? "" : "s"}` : ""}. Other references, canonical items, notes and all resource files remain intact.`,
          confirmLabel: "Remove from this board",
        })) await this.removePlacements(ids);
        return;
      }
      await this.writeStructural("archive", {
        boardId: this.snapshot.id,
        placementIds: ids,
        archived: !this.filters.archive,
      });
      this.selection.clear();
      await this.refresh();
      toast(
        this.filters.archive
          ? "Placements restored."
          : "Archived here. Open Archive to restore.",
      );
    } catch (e) {
      showFailure(e);
    }
  }
  async removePlacements(ids) {
    // This shared write guard deliberately permits the confirmed toolbar dialog.
    if (!ids.length || this.pointerGesture || this.decorationGesture || this.movePending ||
        this.historyBusy || this.history?.busy || this.pasteBusy || this.arranging || this.client.pendingWrites || this.saving) return;
    const eligible = new Set(this.clipboardCandidates().map(p => p.id));
    if (new Set(ids).size !== ids.length || ids.some(id => !eligible.has(id))) return;
    this.movePending = true;
    this.updateHistoryControls();
    const cut = this.cutIntent.active();
    const drawn = this.groupDecorations().map(d => d.id);
    let confirmedRemoved = false;
    try {
      // A mixed group's drawn elements are deleted in the same write, so one Undo restores all.
      await this.writeStructural("remove", {boardId:this.snapshot.id,placementIds:ids,...(drawn.length ? {decorationIds:drawn} : {})});
      confirmedRemoved = true;
      if (drawn.length) { this.mixedGroup = false; this.decorationSelection = new Set(); }
      // Clear only the intent captured before this request, never a newer tab's cut.
      this.cutIntent.clear(cut);
      ids.forEach(id => this.selection.delete(id));
      if (ids.includes(this.contextPlacement)) this.closeContext();
      await this.refresh({saveReview:false});
      // Focus was in the selection bar, its menu or the question, and they are gone: it goes to the board's next stop.
      this.boardFocus.afterBar();
      toast(drawn.length ? `Removed ${ids.length} item${ids.length === 1 ? "" : "s"} and ${drawn.length} drawn element${drawn.length === 1 ? "" : "s"}.`
        : `Removed ${ids.length} item${ids.length === 1 ? "" : "s"} from this board.`,
        {action:{label:"Undo", onAction:() => this.replayMovement("undo", {explicit:true})}});
    } catch (error) {
      try { await this.refresh({saveReview:false}); } catch {}
      if (confirmedRemoved) toast("Removed from this board. Reload to see the latest board; Undo remains available.");
      else if (error.rejected || error.conflict) showFailure(error);
      else toast("Could not confirm removal. Check the latest board before trying again.");
    } finally {
      this.movePending = false;
      this.updateHistoryControls();
    }
  }
  newBoardAround(ids) {
    const source=this.structuralSource();
    makeDialog(
      "New board from selection",
      '<label>Board name<input name="title" required maxlength="1000" autofocus></label><button type="submit" class="workspace-primary">Create board and move</button>',
      async (f) => {
        await this.writeStructural("move", {
          sourceBoardId: this.snapshot.id,
          placementIds: ids,
          newBoard: {
            title: f.get("title").trim(),
            parentBoardId: this.snapshot.id,
          },
        }, {}, source);
        this.selection.clear();
        await this.refresh();
        toast("Board created around your selection.");
      }, {compact:true,shortcutHint:"Enter to create",keep:{workspaceId:this.config.workspaceId,id:`new-board-around:${this.snapshot.id}`}},
    );
  }
  newBoard() {
    newBoardDialog(this.client, {
      parentBoardId: this.snapshot.id,
      snapshot:this.structuralSource(),
      opener: $("workspace-add"),
      refresh: () => this.refresh(),
    });
  }
  addChildren(item) {
    if (!item) return;
    const source=this.structuralSource();
    makeDialog(
      "Add a board to this item",
      `<label>Board name<input name="title" required maxlength="1000" autofocus value="${esc(item.title)}"></label><button type="submit" class="workspace-primary">Add board</button>`,
      async (f) => {
        await this.writeStructural("createBoard", {
          itemId: item.id,
          title: f.get("title").trim(),
        }, {}, source);
        await this.refresh();
        this.reader(item);
        toast("Board added. Primary content is still on Content.");
      }, {compact:true,shortcutHint:"Enter to create",keep:{workspaceId:this.config.workspaceId,id:`child-board:${item.id}`}},
    );
  }
  // The opened Tinka's chrome (its down chip, path and Inspector) follows its item.
  reader(concept) {
    const item = concept?.graphItem || concept;
    if (!item) return;
    $("notes-for").textContent = "Item notes · shared across placements";
    this.hooks.readerChanged?.();
  }
  // Where zooming out of this board goes (canvas.js leaveBoard). Its parent: the board the user entered it from (the tile the user
  // came through, or ?from=), else the parent in its path (as the path menu shows it), else the first board that shows its
  // owner item. Returns {parentId, from (the parent's own ?from=), placementId (this board's card there), view (the
  // parent's view when the user entered from its tile)}, or null for a board on Home (or with no parent): Home is above it.
  async zoomOutTarget() {
    try { if (!this.workspaceGraph) await this.loadCrumb(); } catch {}
    return this.zoomOutParent();
  }
  // The same, from what is loaded (null before the workspace graph arrives, as for Home). Adds the parent's title.
  zoomOutParent() {
    const ws = this.workspaceGraph;
    if (!ws?.boards) return null;
    const id = this.snapshot.id, owner = this.snapshot.ownerItemId;
    const live = p => !p.removedAt && !p.archivedAt && !p.deletedAt;
    const parents = owner ? ws.boards.filter(b => b.id !== id && (b.placements || []).some(p => live(p) && p.itemId === owner)) : [];
    if (!parents.length) return null;
    let entry = null;
    try { entry = JSON.parse(sessionStorage.getItem(`tinka/${this.config.workspaceId}/return-to-tile`) || "null"); } catch {}
    if (entry?.childBoardId !== id || entry.zoomOut || !parents.some(b => b.id === entry.parentBoardId)) entry = null;
    // A board on Home that the user didn't enter from a parent has Home above it.
    const from_ = new URLSearchParams(location.search).get("from");
    if (!entry && !parents.some(b => b.id === from_) && ws.homeBoardIds?.includes(id)) return null;
    const path = this.boardPath() || [], inPath = path.length > 1 ? path[path.length - 2].id : null;
    const parentId = entry?.parentBoardId || (parents.some(b => b.id === inPath) ? inPath : parents[0].id);
    const parent = parents.find(b => b.id === parentId);
    const placementId = (entry && parent.placements.some(p => live(p) && p.id === entry.placementId) ? entry.placementId : null)
      || parent.placements.find(p => live(p) && p.itemId === owner)?.id || null;
    const from = parentId === inPath && path.length > 2 ? path[path.length - 3].id : null;
    return { parentId, title: parent.title || "Untitled board", from, placementId, view: entry?.view || null };
  }
  // The boards from a root to this one, preferring the board it was entered from (?from=).
  boardPath() {
    const ws = this.workspaceGraph;
    if (!ws?.boards) return null;
    const nav = navigationGraph(ws), id = this.snapshot.id, from = new URLSearchParams(location.search).get("from");
    const path = from && (nav.parents.get(id) || []).includes(from) && nav.paths.get(from) ? [...nav.paths.get(from), id] : nav.paths.get(id) || [id];
    return path.map(board => ({ id: board, title: nav.boards.get(board)?.title || (board === id ? this.snapshot.title : "") || "Untitled board" }));
  }
  // Other boards that also show this item, for "Also on" in the path.
  alsoOn(itemId) {
    return (this.workspaceGraph?.boards || []).flatMap(board => {
      if (board.id === this.snapshot.id) return [];
      const p = (board.placements || []).find(p => p.itemId === itemId && !p.removedAt && !p.archivedAt && !p.deletedAt);
      return p ? [{ id: board.id, title: board.title || "Untitled board", placementId: p.id }] : [];
    });
  }
  // An item's own board: its title and how many items it holds.
  childInfo(item) {
    if (!item?.childBoardId) return null;
    const child = this.snapshot.childBoards?.[item.childBoardId] || this.workspaceGraph?.boards?.find(b => b.id === item.childBoardId);
    const count = child?.placements ? child.placements.filter(p => !p.removedAt && !p.deletedAt && !p.archivedAt).length : null;
    return { id: item.childBoardId, title: child?.title || item.title, count };
  }
  // Organize one opened Tinka: move it, reference it elsewhere or show it on a parent board.
  async organize(type, placementId) {
    const placementIds = [placementId];
    if (type === "feature")
      return featureOnParentDialog(this.client, { sourceBoardId: this.snapshot.id, placementIds, refresh: () => this.refresh({ saveReview: false }) });
    return destinationDialog(this.client, { sourceBoardId: this.snapshot.id, placementIds, kind: type,
      refresh: async () => { if (type === "move") this.hooks.closeReader(); await this.refresh({ saveReview: false }); } });
  }
  editItem(item, opener) { if (item) itemForm(this.client, { item, refresh: () => this.refresh(), ...(opener ? { opener } : {}) }); }
  itemControls(id, focus = "notes", {returnToCard = false, again = null} = {}) {
    if (this.contextPlacement === id && !again) { this.closeContext(); return; }
    this.closeContext();
    const p = this.snapshot.placements.find(p => p.id === id);
    const item = this.snapshot.items[p?.itemId];
    if (!item) return;
    this.closeAddMenu();
    closePanel($("board-info"));
    this.contextPlacement = id;
    this.contextReturnToCard = returnToCard;
    // The Inspector: the right side is "what". It replaces the old attached
    // popup with labelled sections; notes stay canonical, appearance stays local.
    // A UI SDK non-modal Dialog (side-panel.js): the board stays usable beside it.
    const panelRoot = document.createElement("ui-dialog");
    const popover = document.createElement("ui-dialog-content");
    popover.id = "workspace-item-controls";
    popover.className = "workspace-item-controls calm-side calm-side-right";
    popover.setAttribute("inline", "");
    popover.hidden = true;
    popover.setAttribute("aria-label", `Details of ${item.title}`);
    panelRoot.append(popover);
    const note = this.pendingReview.get(item.id)?.note ?? item.review?.note ?? "";
    const kinds = {widget:"Widget",html:"Prototype",image:"Image",markdown:"Document",pdf:"PDF",video:"Video",audio:"Audio",note:"Note",text:"Text",url:"Link",file:"File"};
    const placeOnly = !!item.childBoardId && !item.content;
    const kind = item.category || (placeOnly ? "Board" : kinds[item.content?.kind] || "Idea");
    const child = item.childBoardId ? this.snapshot.childBoards?.[item.childBoardId] : null;
    const childCount = child?.placements.filter(entry => !entry.removedAt && !entry.deletedAt && !entry.archivedAt).length;
    const mode = p.presentation?.mode || "card";
    const paper = p.presentation?.paper || "#f6f7f1";
    const glyph = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>';
    const stateLabel = {reserved:"Reserved",building:"In progress",review:"Ready for review",ready:"Ready"}[item.build?.state] || "Ready";
    popover.innerHTML = `<header class="calm-side-head"><span class="tk-eyebrow">${esc(kind)}</span><button type="button" class="tk-btn tk-sm tk-icon" data-context-close aria-label="Close item details">${glyph}</button></header>
      <div class="calm-side-body">
        <div class="inspector-title"><h2 class="${item.childBoardId ? "inspector-place" : ""}">${esc(item.title)}</h2><p>${esc(kind)}${child ? ` · ${childCount} ${childCount === 1 ? "item" : "items"}` : ""} · on ${esc(this.snapshot.title || "this board")}</p></div>
        ${item.description ? `<p class="inspector-desc">${esc(item.description)}</p>` : ""}
        <div class="inspector-open"><button type="button" class="tk-btn tk-primary" data-context-open ${["reserved","building"].includes(item.build?.state) && !placeOnly ? "disabled" : ""}>${placeOnly ? "Open board" : "Open"}</button>${item.childBoardId && item.content ? `<button type="button" class="tk-btn tk-tonal" data-context-board>Open board</button>` : ""}${resourceURL(item.resources?.find(r=>r.role==="handoff")?.resource)?`<a class="tk-btn" href="${esc(resourceURL(item.resources.find(r=>r.role==="handoff").resource))}" target="_blank" rel="noopener noreferrer">Handoff</a>`:""}<button type="button" class="tk-btn tk-tonal" data-context-edit>Edit item…</button></div>
        <section class="inspector-sec"><h3>Notes <span>saved as you type</span></h3><label class="workspace-context-note"><span class="inspector-label">Notes</span><textarea data-note="items/${esc(id)}" aria-label="Notes on ${esc(item.title)}" placeholder="A thought to return to…">${esc(note)}</textarea></label></section>
        <section class="inspector-sec"><h3 id="workspace-item-feedback-heading">Feedback</h3><ui-toolbar class="workspace-context-row workspace-context-actions inspector-feedback" aria-labelledby="workspace-item-feedback-heading"><ui-toolbar-button><button type="button" class="tk-btn tk-sm" data-context-star aria-pressed="${!!item.review?.star}">${item.review?.star ? "Unfavorite" : "Favorite"}</button></ui-toolbar-button><ui-toolbar-button><button type="button" class="tk-btn tk-sm" data-context-comments>Comments</button></ui-toolbar-button><ui-toolbar-button><button type="button" class="tk-btn tk-sm" data-context-vote aria-haspopup="dialog">Vote</button></ui-toolbar-button></ui-toolbar></section>
        <section class="inspector-sec"><h3>Appearance <span>this placement</span></h3><div class="workspace-context-row"><span class="inspector-label">Appearance</span>${segmentedHTML({ label: "Item appearance", className: "workspace-appearance-buttons", value: mode, items: [["panel", "Full preview", '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 17h18"/>'], ["card", "Compact card", '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M5 13h14M8 16h8"/>'], ["icon", "Icon", '<rect x="7" y="7" width="10" height="10" rx="2"/>']].map(([value, label, art]) => ({ value, ariaLabel: label, tip: label, attrs: { "data-presentation": value }, html: `<svg viewBox="0 0 24 24" aria-hidden="true">${art}</svg><span>${value === "panel" ? "Full" : value === "card" ? "Card" : "Icon"}</span>` })) })}</div><div class="inspector-paper">${inspectorColorMarkup("Paper color",paper,"paper")}</div></section>
        <section class="inspector-sec"><h3>Details</h3><dl class="inspector-props"><dt>Created</dt><dd>${exactTimeHTML(item.createdAt) || "Unknown"}</dd><dt>Edited</dt><dd>${exactTimeHTML(item.updatedAt) || "Unknown"}</dd>${child?.updatedAt ? `<dt>Board edited</dt><dd>${exactTimeHTML(child.updatedAt)}</dd>` : ""}<dt>Status</dt><dd>${esc(stateLabel)}${item.revisions?.length ? ` · ${item.revisions.length} versions` : ""}</dd></dl>${item.build?.message ? `<p class="inspector-desc">${esc(item.build.message)}</p>` : ""}</section>
        <ui-toolbar orientation="vertical" class="inspector-sec inspector-acts workspace-context-row workspace-context-actions" aria-label="Item actions"><ui-toolbar-button><button type="button" class="tk-mi" data-context-select>${this.selection.has(id) ? "Deselect" : "Select"}</button></ui-toolbar-button>${this.mode === "canvas" ? '<ui-toolbar-button><button type="button" class="tk-mi" data-context-connect>Connect</button></ui-toolbar-button>' : ""}<ui-toolbar-button><button type="button" class="tk-mi" data-context-move>Move to board…</button></ui-toolbar-button><ui-toolbar-button><button type="button" class="tk-mi" data-context-duplicate aria-keyshortcuts="Meta+D Control+D">Duplicate</button></ui-toolbar-button><ui-toolbar-button><button type="button" class="tk-mi tk-danger" data-context-remove>Remove from board…</button></ui-toolbar-button></ui-toolbar>
      </div>`;
    // Focus goes back to what had it when the Inspector opened (a card, Details… on the selection bar); opened from a
    // menu, whose item is gone, to the card's ⋯.
    const before = document.activeElement;
    const fromMenu = !before || before === document.body || !!before.closest?.('[role=menu],ui-menu-content,.workspace-tile-menu');
    // Where focus goes when it closes: the card's ⋯ when a menu opened it (its item is gone), else what had focus, kept
    // as a selector so the Inspector rebuilt after Edit item… (`again`) still finds it.
    const cardSelector = `#world .workspace-card[data-placement="${CSS.escape(id)}"]`;
    const returnTo = again ? again.returnTo : fromMenu ? (document.querySelector(`[data-item-controls="${CSS.escape(id)}"]`) ? `[data-item-controls="${CSS.escape(id)}"]` : null)
      : before?.id ? `#${CSS.escape(before.id)}` : before?.matches?.(cardSelector) ? cardSelector : null;
    placeInBoardOrder(panelRoot);
    tips(popover);
    this.context = popover;
    const invoker = () => document.querySelector(`[data-item-controls="${CSS.escape(id)}"]`);
    // The control that opened it while it is on screen, else the card's ⋯, else the card: where an outside press on
    // nothing focusable returns focus (popups.js). (Tab needs no steering: the panel sits right after the board,
    // placeInBoardOrder.)
    popover.tabTrigger = () => {
      const shown = el => el?.isConnected && el.getClientRects().length ? el : null;
      const card = document.querySelector(`#world .workspace-card[data-placement="${CSS.escape(id)}"]`);
      return shown(invoker()) || shown(card?.querySelector(".workspace-tile-more")) || shown(card) || $("viewport");
    };
    this.contextPanel = sidePanel(panelRoot, {
      openers: () => [...document.querySelectorAll(`[data-item-controls="${CSS.escape(id)}"]`)],
      keepOpen: target => !!target.closest?.('.workspace-dialog,dialog[open],[aria-modal="true"],.feedback-panel,.feedback-ballot,.workspace-popover,.workspace-tile-menu,[data-slot$="-content"]:not([data-slot="dialog-content"])'),
      body: content => content.querySelector('.calm-side-body') || content,
      onClosed: () => { if (this.context === popover) this.closeContext(); },
    });
    const only = () => { this.whiteboard?.clearSelection({finishEdit:true,focus:false}); this.selection = new Set([id]); this.syncSelection(); this.selectionMenu(); };
    popover.querySelector("[data-context-close]").onclick = () => this.closeContext(true);
    // Edit item… opens over the Inspector, which stays open behind it; closing the dialog returns focus to Edit item….
    // After a save the Inspector is rebuilt in place, at once, to show the new details, with focus on Edit item… again.
    popover.querySelector("[data-context-edit]").onclick = event => {
      const button = event.currentTarget;
      let saved = false;
      const dialog = itemForm(this.client, {item, opener:button, refresh:async () => { saved = true; await this.refresh(); }});
      dialog.addEventListener("close", () => {
        if (!saved || this.context !== popover) return;
        const fresh = this.snapshot.placements.find(p => p.id === id);
        if (fresh && this.snapshot.items[fresh.itemId]) this.itemControls(id, "edit", {returnToCard:this.contextReturnToCard, again:{returnTo}});
        else this.closeContext();
      });
    };
    popover.querySelector("[data-context-open]").onclick = () => { const open = document.querySelector(`[data-placement="${CSS.escape(id)}"] [data-open]:not(:disabled)`); this.closeContext(); open?.click(); };
    popover.querySelector("[data-context-board]")?.addEventListener("click", () => { this.closeContext(); this.navigate(item.childBoardId); });
    let presentationSource=this.structuralSource();
    let presentationRecord=structuredClone(this.snapshot.placements.find(p=>p.id===id));
    // A second choice waits for the first to be saved: it is guarded on what that one wrote.
    let choosing = Promise.resolve(), lastChoice = null;
    const applyAppearance = choice => { lastChoice = choice; return choosing = choosing.then(() => saveAppearance(choice)); };
    // The control shows the last choice, so a save says nothing to it; one that fails puts it back, unless another follows.
    const saveAppearance = async choice => {
      const { mode: chosen } = choice;
      const placement = presentationRecord;
      const presentation = { mode: "card", ...(placement.presentation || {}), mode:chosen };
      const patch = { presentation };
      if (chosen && chosen !== (placement.presentation?.mode || "card")) {
        const own = presentation.mode === "panel" && item.content?.kind === "widget" ? this.widgets?.size(item.id) : null;
        const [width, height] = own ? [own.width, own.height] : { panel: [560, 420], card: [320, 260], icon: [218, 112] }[presentation.mode];
        Object.assign(patch, { width, height });
      }
      try {
        await this.writeStructural("updatePlacement", { boardId: this.snapshot.id, placementId: id, patch },{},presentationSource);
        Object.assign(placement, patch);
        await this.refresh();
        presentationSource=this.structuralSource();
        presentationRecord=structuredClone(this.snapshot.placements.find(p=>p.id===id));
      } catch (error) {
        if (choice === lastChoice) setSegmented(popover.querySelector(".workspace-appearance-buttons"), presentationRecord?.presentation?.mode || "card");
        showFailure(error);
      }
    };
    onSegmented(popover.querySelector(".workspace-appearance-buttons"), value => applyAppearance({ mode: value }));
    const latestPlacement=()=>this.snapshot.placements.find(entry=>entry.id===id);
    this.contextPaperSync=bindInspectorColor(popover.querySelector(".inspector-paper"),{
      label:"Paper color palette",options:[...tilePaperChoices,...drawingPalette],role:"paper",
      read:()=>latestPlacement()?.presentation?.paper||"#f6f7f1",
      capture:()=>({source:this.structuralSource(),placement:structuredClone(latestPlacement())}),
      save:async (paper,original)=>{
        const placement=original.placement;
        if(!placement)return;
        const presentation={mode:"card",...placement.presentation,paper};
        await this.writeStructural("updatePlacement",{boardId:this.snapshot.id,placementId:id,patch:{presentation}},{},original.source);
        await this.refresh({saveReview:false});
        presentationSource=this.structuralSource();
        presentationRecord=structuredClone(this.snapshot.placements.find(p=>p.id===id));
      },
    });
    const actions = popover.querySelector(".inspector-acts");
    actions.querySelector('[data-context-select]').onclick=()=>{this.toggleOccurrence({placementId:id});this.closeContext();};
    popover.querySelector('[data-context-star]').onclick=event=>{const button=document.querySelector(`[data-placement="${CSS.escape(id)}"] [data-star]`);button?.click();const on=button?.getAttribute('aria-pressed')==='true';event.currentTarget.textContent=on?'Unfavorite':'Favorite';event.currentTarget.setAttribute('aria-pressed',String(on));};
    popover.querySelector('[data-context-comments]').onclick=()=>{this.closeContext();this.feedback.open({itemId:item.id,returnFocus:()=>invoker()?.focus({preventScroll:true})});};
    // Feedback is one toolbar, as the same actions are on the card's strip: ←/→ along it, ↓ on Vote opens the ballot.
    openOnArrowDown(popover.querySelector('.inspector-feedback'), '[data-context-vote]', (event, button) => button.click());
    popover.querySelector('[data-context-vote]').onclick=event=>{this.closeContext();const trigger=invoker()||event.currentTarget;this.feedback.openVote({itemId:item.id,anchor:trigger,returnFocus:trigger});};
    actions.querySelector('[data-context-connect]')?.addEventListener('click',()=>{const from=invoker();this.closeContext();this.whiteboard?.connectPlacement(id,from);this.selectionMenu();});
    actions.querySelector('[data-context-move]').onclick=()=>{this.closeContext();only();this.bulk("move");};
    actions.querySelector('[data-context-duplicate]').onclick=()=>{this.closeContext();only();this.duplicateSelection({explicit:true});};
    actions.querySelector('[data-context-remove]').onclick=()=>{this.closeContext();only();this.bulk("remove");};
    const noteField=popover.querySelector('textarea');noteField.setAttribute('aria-keyshortcuts','Meta+Enter Control+Enter');
    const hint=document.createElement('small');setCommitHint(hint, 'save');noteField.after(hint);
    this.contextCommit=bindCommitShortcut(noteField,{commit:async()=>{await this.hooks.flushNotes();},onError:error=>toast(error.message)});
    this.positionContext();
    document.querySelectorAll(`[data-item-controls="${CSS.escape(id)}"]`).forEach(b => b.setAttribute("aria-expanded", "false"));
    document.querySelector(`[data-placement="${CSS.escape(id)}"]`)?.classList.add("inspected");
    const start = focus === "notes" ? noteField : focus === "actions" ? actions.querySelector("button") : focus === "edit" ? popover.querySelector("[data-context-edit]") : null;
    this.contextPanel.open({ opener: returnTo, focus: start || false });
    // Rebuilt in place (again): no slide-in, it was already there.
    if (again) for (const animation of popover.getAnimations?.({subtree: true}) || []) animation.finish();
    // Appearance: a segmented control gets its roles a moment after it renders; focus its checked option then.
    if (!start) focusSegmented(popover.querySelector(".workspace-appearance-buttons"));
  }
  // Right-click (or a card's ⋯) gives a short native-feeling menu; Details… opens the Inspector. One shared UI SDK
  // menu at the end of <body> serves every card (popups.js): it opens at the pointer for a right-click, under the ⋯
  // for a press on it, and re-anchors on a second right-click.
  tileMenuElement() {
    if (this.tileMenuUI) return this.tileMenuUI;
    const ui = this.tileMenuUI = sharedMenu({id:"workspace-tile-menu", className:"workspace-tile-menu"});
    ui.root.addEventListener("action", e => this.runTileMenu(e.detail.value, ui.root.api.getPayload()));
    ui.root.addEventListener("openchange", e => { if (!e.detail.value) this.tileMenuClosed(); });
    // A turn of the wheel, a scroll that moves the card or a resized window leaves the card behind: the menu closes
    // (as before the SDK). A wheel over a card's live preview scrolls the canvas without reaching this page as a
    // wheel, so a moved ⋯ counts too; a scroll notification that moved nothing (revealing the invoker) does not.
    const away = e => {
      if (!ui.root.open || (e.target instanceof Node && ui.content.contains(e.target))) return;
      // The board revealing the opener as the menu opens (focus moving to it) scrolls too: the menu follows its anchor
      // then (the SDK re-reads it), so only a scroll after that settles closes it.
      if (e.type === "scroll" && performance.now() - this.tileMenuOpenedAt < 500) { this.tileMenuOrigin = this.tileMenuAnchor?.getBoundingClientRect() || this.tileMenuOrigin; return; }
      if (e.type === "scroll") { const now = this.tileMenuAnchor?.isConnected ? this.tileMenuAnchor.getBoundingClientRect() : null, was = this.tileMenuOrigin; if (now && was && Math.abs(now.x - was.x) <= .5 && Math.abs(now.y - was.y) <= .5) return; }
      // A close asked for in the menu's first frame can be refused while it is still opening: ask again next frame.
      if (!ui.root.api.close({reason:"imperative"})) requestAnimationFrame(() => { if (ui.root.open) ui.root.api.close({reason:"imperative"}); });
    };
    document.addEventListener("wheel", away, {capture:true, passive:true});
    document.addEventListener("scroll", away, {capture:true, passive:true});
    window.addEventListener("resize", away);
    return ui;
  }
  tileMenu(id, point, anchor = null, event = null) {
    const p = this.snapshot.placements.find(p => p.id === id), item = this.snapshot.items[p?.itemId];
    if (!item) return;
    if (!this.selection.has(id)) { this.whiteboard?.clearSelection({finishEdit:true,focus:false}); this.selection = new Set([id]); this.syncSelection(); this.selectionMenu(); }
    const placeOnly = !!item.childBoardId && !item.content, star = !!(this.pendingReview.get(item.id)?.star ?? item.review?.star);
    const handoff=resourceURL(item.resources?.find(r=>r.role==="handoff")?.resource);
    const unavailable=["reserved","building"].includes(item.build?.state) && !placeOnly;
    const {root, content} = this.tileMenuElement();
    this.closeContext();
    if (this.tileMenuPlacement && this.tileMenuPlacement !== id) this.tileMenuClosed();
    content.setAttribute("aria-label", `Actions for ${item.title}`);
    const mi = (value, label, options = {}) => menuItem(value, label, {...options, attrs:`data-tile-menu="${value}"`});
    content.innerHTML = mi("open", placeOnly ? "Open board" : "Open item", {shortcut:"enter", disabled:unavailable})
      + (handoff ? menuLink(handoff, "Handoff") : "")
      + (this.editableDocument(item) ? mi("edit-document", "Edit document", {shortcut:"e"}) + mi("edit-document-source", "Edit Markdown source") : "")
      + (item.content?.kind === "widget" && !this.hooks.viewOnly ? mi("widget-edit", "Edit description…") + (this.mode === "canvas" && (p.presentation?.mode || "panel") === "panel" ? mi("widget-fit", "Fit card to content") : "") + mi("widget-save", "Save to library…") : "")
      + mi("notes", "Notes") + mi("details", "Details…", {shortcut:"mod+i"})
      + menuSeparator
      + mi("star", star ? "Unfavorite" : "Favorite") + mi("move", "Move to board…") + mi("duplicate", "Duplicate", {shortcut:"mod+d"})
      // 1.4's stacking commands, on Canvas only; ] and [ run them from the board too.
      + (this.mode === "canvas" && !this.hooks.viewOnly ? mi("front", "Bring to front", {shortcut:"]"}) + mi("back", "Send to back", {shortcut:"["}) : "")
      + menuSeparator
      + mi("remove", "Remove from board…", {destructive:true, className:"tk-danger"});
    // At the pointer: the menu's corner sits on it. Under the ⋯: right edges line up, as before.
    content.setAttribute("side", "bottom");
    content.setAttribute("align", point ? "start" : "end");
    content.setAttribute("side-offset", point ? "2" : "6");
    content.setAttribute("collision-padding", "8");
    this.tileMenuPlacement = id;
    const control = anchor?.matches?.('[data-controls-focus="menu"]') ? anchor : document.querySelector(`[data-item-controls="${CSS.escape(id)}"][data-controls-focus="menu"]`);
    control?.setAttribute("aria-expanded", "true");
    this.tileMenuAnchor = anchor || document.querySelector(`[data-placement="${CSS.escape(id)}"]`);
    this.tileMenuOrigin = this.tileMenuAnchor?.getBoundingClientRect() || null;
    this.tileMenuOpenedAt = performance.now();
    // Focus goes back to what opened the menu: the ⋯ when it was opened from the ⋯, else the card (a right-click or
    // Shift+F10 on the card), where the arrows keep moving between cards.
    const fromMore = !!anchor?.matches?.('[data-controls-focus="menu"]') && !point && (!event || !!event.target?.closest?.('[data-controls-focus="menu"]'));
    this.tileMenuFromCard = !fromMore;
    openMenu(root, {anchor: point || anchor || document.querySelector(`[data-placement="${CSS.escape(id)}"]`), payload:id, event,
      returnTo: fromMore ? `[data-item-controls="${CSS.escape(id)}"][data-controls-focus="menu"]` : `[data-placement="${CSS.escape(id)}"]`});
  }
  tileMenuClosed() {
    if(this.tileMenuPlacement)document.querySelectorAll(`[data-item-controls="${CSS.escape(this.tileMenuPlacement)}"][data-controls-focus="menu"]`).forEach(b=>b.setAttribute('aria-expanded','false'));
    this.tileMenuPlacement=null;
  }
  closeTileMenu() { if (this.tileMenuUI?.root.open) this.tileMenuUI.root.api.close({reason:"imperative"}); else this.tileMenuClosed(); }
  /** A widget's card back at the size its content wants, which it then follows again (undone as any resize is). */
  async fitWidget(id) {
    const p = this.snapshot.placements.find(p => p.id === id), {width, height} = this.widgets?.size(p?.itemId) || {}; if (!width || p.width === width && p.height === height) return;
    try { await this.writeStructural("updatePlacement", {boardId: this.snapshot.id, placementId: id, patch: {width, height}}, {}, this.structuralSource()); await this.refresh({saveReview: false}); } catch (error) { showFailure(error); }
  }
  runTileMenu(action, id) {
    const p = this.snapshot.placements.find(p => p.id === id), item = this.snapshot.items[p?.itemId];
    if (!item || !action) return;
    const card = () => document.querySelector(`[data-placement="${CSS.escape(id)}"]`);
    if (action === "open") card()?.querySelector("[data-open]:not(:disabled)")?.click();
    else if (action === "edit-document") this.editDocument(item.id, {placementId:id});
    else if (action === "edit-document-source") this.editDocument(item.id, {placementId:id, source:true});
    else if (action === "widget-edit") this.widgets.editDialog(item.id, card);
    else if (action === "widget-fit") void this.fitWidget(id);
    else if (action === "widget-save") this.widgets.saveDialog(item.id, card);
    else if (action === "notes") this.hooks.editNote?.(`items/${id}`,card()?.querySelector("[data-item-controls]"));
    else if (action === "details") this.itemControls(id, "notes", {returnToCard:this.tileMenuFromCard});
    else if (action === "star") card()?.querySelector("[data-star]")?.click();
    else if (action === "move") this.bulk("move");
    else if (action === "duplicate") this.duplicateSelection({explicit:true});
    else if (action === "front" || action === "back") this.restackSelection(action);
    else if (action === "remove") this.bulk("remove");
  }
  // Keys that open the card and board menus, asked by the board's key handler before its own: Shift+F10 or the
  // context-menu key opens the context menu of what has focus, a card's (under its ⋯) or the board's (at the canvas
  // centre; macOS browsers fire no contextmenu event for these keys); ArrowDown / ArrowUp on a card's ⋯ open its menu
  // at the first / last item, as on any menu button. True when the key was taken.
  menuKey(e) {
    if (e.altKey || e.metaKey || e.ctrlKey || this.mode !== "canvas") return false;
    if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
      const card = e.target.closest?.("#world .workspace-card[data-placement]");
      if (card) { e.preventDefault(); e.stopImmediatePropagation(); const more = card.querySelector('[data-controls-focus="menu"]'); this.tileMenu(card.dataset.placement, null, more?.getClientRects().length ? more : card, e); return true; }
      const viewport = $("viewport");
      if (e.target === viewport || e.target === document.body) { e.preventDefault(); e.stopImmediatePropagation(); const r = viewport.getBoundingClientRect(); this.addMenu(null, null, e, {x:r.left + r.width / 2, y:r.top + r.height / 2}); return true; }
      return false;
    }
    // A menu button in a toolbar (Arrange in the selection bar) opens on ArrowDown through the toolbar's own listener
    // (popups.js openOnArrowDown), which runs after this capture-phase handler: the board steps aside.
    // (A card's own toolbars rove in board-focus.js; their menu buttons open just below.)
    if (e.key === "ArrowDown" && !e.shiftKey && e.target.closest?.("[role=toolbar]:not([data-roving]) [aria-haspopup], ui-toolbar [aria-haspopup]")) return true;
    const more = ["ArrowDown","ArrowUp"].includes(e.key) && !e.shiftKey && e.target.closest?.('[data-item-controls][data-controls-focus="menu"], #world [data-file-version-menu]');
    if (!more) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    if (more.dataset.fileVersionMenu) this.versionMenu(more, e);
    else this.tileMenu(more.dataset.itemControls, null, more, e);
    return true;
  }

  positionContext() {
    if (!this.context) return;
    this.contextPaperSync?.();
    const card = document.querySelector(`[data-placement="${CSS.escape(this.contextPlacement)}"]`);
    if (!card) { this.closeContext(); return; }
    // The Inspector stays docked at the right edge; the inspected tile keeps a quiet mark.
    card.classList.add("inspected");
  }
  // Closing sends focus back to what opened the Inspector when focus was inside it (the SDK's rule); `focus` asks for
  // that, and is kept for callers: focus outside the Inspector stays where it is.
  closeContext(focus = false) {
    if (!this.context) return;
    const id = this.contextPlacement, panel = this.contextPanel, content = this.context;
    this.contextCommit?.destroy(); this.contextCommit=null; this.contextPaperSync=null;
    this.context = null; this.contextPanel = null; this.contextPlacement = null;
    const root = content.closest("ui-dialog") || content;
    content.removeAttribute("id");
    if (panel?.isOpen) panel.close();
    const hadFocus = !!panel?.hadFocus || content.contains(document.activeElement);
    cancelAnimationFrame(this.contextFrame);
    document.querySelectorAll(".workspace-card.inspected").forEach(card => card.classList.remove("inspected"));
    const buttons = document.querySelectorAll(`[data-item-controls="${CSS.escape(id)}"]`);
    buttons.forEach(b => b.setAttribute("aria-expanded", "false"));
    // The SDK has sent focus back as it closed. When the control it went back to can't take focus (the card's ⋯
    // shows only on hover), the card itself takes it. The element goes once that is done.
    // Opened from a card's own menu (Details…), it goes back to the card, where the arrows keep moving between cards.
    const card = this.contextReturnToCard && id ? document.querySelector(`#world .workspace-card[data-placement="${CSS.escape(id)}"]`) : null;
    requestAnimationFrame(() => {
      if (card && (hadFocus || focus) && (!document.activeElement || document.activeElement === document.body || root.contains(document.activeElement) || document.activeElement.matches?.('[data-item-controls]'))) { card.focus({ preventScroll: true }); root.remove(); return; }
      const lost = !document.activeElement || document.activeElement === document.body || root.contains(document.activeElement);
      if ((hadFocus || focus) && lost) for (const el of [buttons[0], document.querySelector(`#world .workspace-card[data-placement="${CSS.escape(id)}"]`)]) {
        el?.focus({ preventScroll: true });
        if (el && document.activeElement === el) break;
      }
      root.remove();
    });
  }
  dropContext(gesture) {
    const graph = this.workspaceGraph, subject = gesture.lifted || {
      boardId:this.snapshot.id, p:gesture.p,
    };
    const subjects = gesture.lifted ? [subject.p] : gesture.entries.map(entry => entry.p);
    const subjectKey = gesture.lifted?.p || gesture.entries;
    if (!graph) return null;
    if (gesture.dropGraph === graph && gesture.dropSubject === subjectKey) return gesture.dropContext;
    const items = new Map(graph.items.map(i => [i.id, i]));
    const boards = new Map(graph.boards.map(b => [b.id, b]));
    const board = boards.get(subject.boardId);
    const placements = subjects.map(subject => board?.placements.find(p => p.id === subject.id && p.itemId === subject.itemId));
    const forbidden = new Set([subject.boardId]);
    const visit = id => {
      if (!id || forbidden.has(id)) return;
      forbidden.add(id);
      for (const p of boards.get(id)?.placements || []) {
        const child = items.get(p.itemId);
        // Archived edges still participate in the server's DAG validation.
        if (!p.removedAt && !p.deletedAt && !child?.deletedAt) visit(child?.childBoardId);
      }
    };
    const available = placements.every(p => {
      const item = items.get(p?.itemId);
      visit(item?.childBoardId);
      return p && !p.removedAt && !p.deletedAt && !p.archivedAt && item && !item.deletedAt && !item.archivedAt;
    });
    const valid = placements.filter(Boolean);
    const x = Math.min(...valid.map(p => p.x)), y = Math.min(...valid.map(p => p.y));
    const bounds = {x,y,width:Math.max(...valid.map(p => p.x + p.width)) - x,
      height:Math.max(...valid.map(p => p.y + p.height)) - y};
    gesture.dropGraph = graph;
    gesture.dropSubject = subjectKey;
    return gesture.dropContext = {items, boards, forbidden, placements, bounds, available, sourceBoardId:subject.boardId};
  }
  dropDestination(gesture, boardId, card, kind = "board") {
    const context = this.dropContext(gesture), board = context?.boards.get(boardId);
    const owner = context?.items.get(board?.ownerItemId);
    return {card, boardId, kind, title:board?.title || "board",
      invalid:!context?.available || !board || context.forbidden.has(boardId) ||
        !owner || owner.deletedAt || owner.archivedAt};
  }
  groupDropPosition(gesture, target) {
    const context = this.dropContext(gesture), board = context.boards.get(target.boardId);
    const anchor = target.kind === "parent" ? board.placements.find(p => !p.removedAt && !p.deletedAt && !p.archivedAt && p.itemId === this.snapshot.ownerItemId) : null;
    const p = context.bounds;
    const occupied = board.placements.filter(p => !p.removedAt && !p.deletedAt && !p.archivedAt);
    const free = point => !occupied.some(other => point.x < other.x + other.width + 16 &&
      point.x + p.width + 16 > other.x && point.y < other.y + other.height + 16 && point.y + p.height + 16 > other.y);
    const candidates = anchor ? [
      {x:anchor.x + anchor.width + 40,y:anchor.y},
      {x:anchor.x,y:anchor.y + anchor.height + 40},
      {x:anchor.x - p.width - 40,y:anchor.y},
      {x:anchor.x,y:anchor.y - p.height - 40},
    ] : [];
    return candidates.find(free) || {x:Math.max(0,...occupied.map(p => p.x + p.width)) + 40, y:anchor?.y || 0};
  }
  boardDropTarget(gesture, x, y) {
    if (gesture.resize) return null;
    const surface = document.elementsFromPoint(x, y)
      .find(el => gesture.lifted || !gesture.entries.some(entry => entry.element.contains(el)));
    const parent = $("workspace-parent");
    if (parent && !parent.hidden) {
      const rect = parent.getBoundingClientRect();
      if (x > rect.left - 6 && x < rect.right + 6 && y > rect.top - 5 && y < rect.bottom + 5 &&
          (parent.contains(surface) || surface === parent.parentElement)) {
        if (!this.resolvedParent) return {card:parent,invalid:true};
        const target = this.dropDestination(gesture, this.resolvedParent.id, parent, "parent");
        if (!target.invalid) target.targetPosition = this.groupDropPosition(gesture, target);
        return target;
      }
    }
    // A lifted child leaves its owner visible and stationary; dropping back
    // inside that owner cancels. Ordinary drags ignore their moving card.
    const card = surface?.closest(".workspace-card");
    if (card && $("viewport").contains(card)) {
      const placement = this.snapshot.placements.find(p => p.id === card.dataset.placement);
      const item = this.snapshot.items[placement?.itemId];
      if (!item?.childBoardId) return gesture.lifted ? {invalid:true} : null;
      const rect = card.getBoundingClientRect(), inset = Math.min(10, rect.width / 6, rect.height / 6);
      if (x <= rect.left + inset || x >= rect.right - inset ||
          y <= rect.top + inset || y >= rect.bottom - inset) return gesture.lifted ? {invalid:true} : null;
      const target = this.dropDestination(gesture, item.childBoardId, card);
      target.invalid ||= placement.removedAt || placement.deletedAt || placement.archivedAt || item.deletedAt || item.archivedAt;
      if (!target.invalid && !gesture.lifted && gesture.entries.length > 1)
        target.targetPosition = this.groupDropPosition(gesture, target);
      return target;
    }
    if (gesture.lifted && surface && $("viewport").contains(surface) &&
        !surface.closest("button,a,input,textarea,select,[contenteditable]")) {
      const target = this.dropDestination(gesture, this.snapshot.id, $("viewport"), "canvas");
      const point = this.canvasPoint({x,y});
      target.targetPosition = {x:point.x, y:point.y};
      return target;
    }
    return null;
  }
  pointer() {
    let drag = null;
    let marquee = null;
    let suppressedClick = null;
    let highlighted = null;
    let lastPointerType = "";
    const pointers = new Set();
    const viewport = $("viewport");
    const emptyCanvas = e => {
      if (e.pointerType === "touch" || e.isPrimary === false || e.ctrlKey || e.metaKey || e.altKey ||
          document.querySelector("dialog[open],ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]")) return false;
      const rect = viewport.getBoundingClientRect();
      if (e.clientX < rect.left + viewport.clientLeft || e.clientX >= rect.left + viewport.clientLeft + viewport.clientWidth ||
          e.clientY < rect.top + viewport.clientTop || e.clientY >= rect.top + viewport.clientTop + viewport.clientHeight) return false;
      if (e.target.closest(".workspace-card,button,a,input,textarea,select,label,[contenteditable],.workspace-review,[role=menu],[role=dialog]")) return false;
      const decoration = e.target.closest("[data-decoration]");
      if (!decoration) return true;
      if (!decoration.matches(".decoration-region:not(.whiteboard-shape,.whiteboard-container)") || e.target.closest("[data-decoration-label]")) return false;
      const bounds = decoration.getBoundingClientRect();
      const label = decoration.querySelector("[data-decoration-label]")?.getBoundingClientRect();
      return e.clientX > bounds.left + 6 && e.clientX < bounds.right - 6 &&
        e.clientY > Math.max(bounds.top + 28, label?.bottom || bounds.top) && e.clientY < bounds.bottom - 6;
    };
    const setSelection = selected => {
      if (selected.size === this.selection.size && [...selected].every(id => this.selection.has(id))) return;
      this.whiteboard?.clearSelection({finishEdit:true,focus:false});
      this.selection = selected;
      this.syncSelection();
    };
    const renderMarquee = () => {
      if (!marquee?.active) return;
      const bounds = viewport.getBoundingClientRect(), world = $("world").getBoundingClientRect();
      const zoom = this.hooks.zoom();
      const anchor = {x:world.left + marquee.anchor.x * zoom,y:world.top + marquee.anchor.y * zoom};
      const box = {
        left:Math.max(bounds.left,Math.min(anchor.x,marquee.last.x)),
        top:Math.max(bounds.top,Math.min(anchor.y,marquee.last.y)),
        right:Math.min(bounds.right,Math.max(anchor.x,marquee.last.x)),
        bottom:Math.min(bounds.bottom,Math.max(anchor.y,marquee.last.y)),
      };
      Object.assign(marquee.layer.style, {left:`${bounds.left}px`,top:`${bounds.top}px`,width:`${bounds.width}px`,height:`${bounds.height}px`});
      Object.assign(marquee.box.style, {left:`${box.left - bounds.left}px`,top:`${box.top - bounds.top}px`,
        width:`${Math.max(0,box.right - box.left)}px`,height:`${Math.max(0,box.bottom - box.top)}px`});
      const selected = new Set(marquee.additive ? marquee.original : []);
      if (box.right > box.left && box.bottom > box.top)
        for (const {id,element} of marquee.cards) {
          if (!element.isConnected) continue;
          const card = element.getBoundingClientRect();
          if (card.right > box.left && card.left < box.right && card.bottom > box.top && card.top < box.bottom) selected.add(id);
        }
      // Drawn elements join by positive intersection; a plain colored region (where a
      // box may start) only when the box encloses it.
      const drawn = new Set(marquee.additive ? marquee.originalDecorations : []);
      if (box.right > box.left && box.bottom > box.top)
        for (const {id,element,region} of marquee.decorations) {
          if (!element.isConnected) continue;
          const r = element.getBoundingClientRect();
          if (region ? r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom
            : r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom) drawn.add(id);
        }
      includeGroupMembers(marquee.groups,selected,drawn);
      setSelection(selected);
      if (drawn.size !== this.decorationSelection.size || [...drawn].some(id => !this.decorationSelection.has(id))) {
        this.decorationSelection = drawn;
        this.whiteboard?.sync(this.whiteboard.overrides);
      }
      const total = selected.size + drawn.size;
      const text = this.boxKey?.key === "z" ? "Zoom here" : this.boxKey?.key === "f" ? (selected.size ? `Fit ${selected.size} selected` : "Nothing to fit") : `${total} selected`;
      if (marquee.count.textContent !== text) marquee.count.textContent = text;
    };
    const beginMarquee = e => {
      if (!emptyCanvas(e)) return false;
      const world = $("world").getBoundingClientRect(), zoom = this.hooks.zoom();
      const placements = new Map(this.snapshot.placements.map(p => [p.id,p]));
      const cards = [...$("world").querySelectorAll(".workspace-card[data-placement]")].filter(element => {
        const p = placements.get(element.dataset.placement), item = this.snapshot.items[p?.itemId];
        return p && !p.removedAt && !p.deletedAt && item && !item.deletedAt;
      }).map(element => ({id:element.dataset.placement,element}));
      const decorations = this.mode === "canvas" ? [...$("world").querySelectorAll("[data-decoration]")].map(element => ({id:element.dataset.decoration,element,
        region:element.classList.contains("decoration-region") && !element.classList.contains("whiteboard-shape")})) : [];
      const groups = this.canvasGroups(new Set(cards.filter(({id}) => {
        const p = placements.get(id);
        return !p.archivedAt && !this.snapshot.items[p.itemId]?.archivedAt;
      }).map(({id}) => id)));
      const originalDecorations = new Set([...this.decorationSelection, ...(this.activeDecoration ? [this.activeDecoration] : [])]);
      marquee = {pointerId:e.pointerId,x:e.clientX,y:e.clientY,last:{x:e.clientX,y:e.clientY},groups,
        anchor:{x:(e.clientX - world.left) / zoom,y:(e.clientY - world.top) / zoom},
        original:new Set(this.selection),additive:e.shiftKey,cards,active:false,
        decorations,originalDecorations,originalActive:this.activeDecoration,originalMixed:this.mixedGroup};
      this.pointerGesture = true;
      this.updateHistoryControls();
      // The toolbar keeps its existing visibility until this gesture finishes.
      // Only the count and card selection state change while the box is active.
      e.preventDefault();
      e.stopImmediatePropagation();
      return true;
    };
    // The drawn box in board units, clipped to the canvas as it was shown; null when too
    // small to mean an area (a click).
    const marqueeArea = done => {
      const bounds = viewport.getBoundingClientRect(), world = $("world").getBoundingClientRect(), zoom = this.hooks.zoom();
      const anchor = {x:world.left + done.anchor.x * zoom,y:world.top + done.anchor.y * zoom};
      const left = Math.max(bounds.left,Math.min(anchor.x,done.last.x)), right = Math.min(bounds.right,Math.max(anchor.x,done.last.x));
      const top = Math.max(bounds.top,Math.min(anchor.y,done.last.y)), bottom = Math.min(bounds.bottom,Math.max(anchor.y,done.last.y));
      if (Math.max(right - left,bottom - top) < 24 || right <= left || bottom <= top) return null;
      return {x:(left - world.left) / zoom - this.origin.x,y:(top - world.top) / zoom - this.origin.y,width:(right - left) / zoom,height:(bottom - top) / zoom};
    };
    const finishMarquee = cancelled => {
      if (!marquee) return;
      const done = marquee;
      if (done.active && !cancelled) renderMarquee();
      // Released with Z held: zoom to the drawn box; with F held: fit what it selected
      // (nothing selected, nothing moves). Either way it selects as usual first.
      const held = !cancelled && done.active && this.mode === "canvas" ? this.boxKey?.key : null;
      const area = held && marqueeArea(done);
      if (done.active && this.boxKey) this.boxKey.used = true;
      marquee = null;
      if (cancelled) setSelection(new Set(done.original));
      else if (!done.active) setSelection(new Set(done.additive ? done.original : []));
      done.layer?.remove();
      viewport.classList.remove("workspace-marquee-active");
      if (done.active) suppressedClick = true;
      if (!cancelled && done.active && this.activeDecoration && (!done.additive || this.selection.size)) {
        const old = this.snapshot.decorations.find(d => d.id === this.activeDecoration);
        this.activeDecoration = null;
        if (old) this.updateDecorationElement(old);
      }
      // Drawn elements: cards with them make a mixed group; on their own they become
      // Whiteboard's multi-selection (one is an ordinary selection).
      if (cancelled) {
        if (done.originalMixed) this.setMixedGroup(done.originalDecorations);
        else if (done.originalActive) this.whiteboard?.select(done.originalActive);
        else this.whiteboard?.selectDecorations([...done.originalDecorations]);
      } else if (!done.active) {
        if (!done.additive) { this.mixedGroup = false; if (this.decorationSelection.size) { this.decorationSelection = new Set(); this.whiteboard?.sync(this.whiteboard.overrides); } }
      } else if (this.decorationSelection.size && this.selection.size) this.setMixedGroup(this.decorationSelection);
      else if (this.decorationSelection.size) { this.mixedGroup = false; this.whiteboard?.selectDecorations([...this.decorationSelection]); }
      const before = viewport.getBoundingClientRect();
      this.selectionMenu();
      const after = viewport.getBoundingClientRect();
      this.hooks.shiftViewport?.(before.left - after.left,before.top - after.top);
      this.pointerGesture = false;
      this.updateHistoryControls();
      try { viewport.releasePointerCapture(done.pointerId); } catch {}
      drainRefresh();
      // The box's live count goes with it; the result is said once, on release (as UI SDK's lasso does).
      if (done.active && !cancelled) announce(`${this.selection.size + (this.decorationSelection.size || (this.activeDecoration ? 1 : 0))} selected.`);
      if (area && held === "z") this.hooks.fit?.("area",area);
      else if (area && held === "f" && this.clipboardCandidates().length) this.hooks.fit?.("selection");
    };
    this.refreshMarquee = () => { if (marquee?.active) renderMarquee(); };
    const hint = document.createElement("div");
    hint.id = "workspace-drop-hint";
    hint.className = "workspace-drop-hint";
    hint.setAttribute("role", "status");
    hint.hidden = true;
    document.body.append(hint);
    const clearTarget = () => {
      document.querySelectorAll(".workspace-drop-target").forEach(el => el.classList.remove("workspace-drop-target"));
      highlighted = null;
      hint.hidden = true;
      hint.textContent = "";
    };
    const setHint = message => {
      if (hint.textContent !== message) hint.textContent = message;
      hint.hidden = false;
    };
    const parentReady = gesture => {
      const parent = $("workspace-parent");
      parent?.classList.toggle("workspace-parent-drop-ready", !!gesture && !gesture.copy && !gesture.resize && !gesture.decorations &&
        !!this.resolvedParent && !this.dropDestination(gesture, this.resolvedParent.id, parent, "parent").invalid);
    };
    const showTarget = target => {
      const next = target && !target.invalid ? target.card : null;
      const count = drag?.lifted ? 1 : drag?.entries.length || 1;
      const idleHint = () => {
        if (drag?.lifted) setHint(`Lifted ${drag.lifted.item.title} · drop on the canvas or a board`);
        else if (count > 1) setHint(`Moving ${count} selected items`);
      };
      if (highlighted === next) { if (!next) idleHint(); return; }
      clearTarget();
      if (!next) {
        idleHint();
        return;
      }
      highlighted = next;
      target.card.classList.add("workspace-drop-target");
      setHint(target.kind === "canvas" ? `Place ${drag.lifted.item.title} on ${target.title}`
        : count > 1 ? `Move ${count} items into ${target.title}` : `Move into ${target.title}`);
    };
    const stopHold = gesture => {
      clearTimeout(gesture.holdTimer);
      gesture.hold?.tile.classList.remove("workspace-cover-holding");
      gesture.holdTimer = null;
    };
    const restore = gesture => {
      if (gesture.copy) return;
      for (const {element,p} of gesture.entries) {
        const box = this.whiteboard?.renderedPlacement(p) || p;
        element.classList.remove("workspace-dragging");
        Object.assign(element.style, {
          left: `${box.x + this.origin.x}px`, top: `${box.y + this.origin.y}px`,
          width: `${box.width}px`, height: `${box.height}px`,
        });
      }
      this.syncGeometry();
    };
    const finishVisuals = gesture => {
      this.showGuides([]);
      this.showContainerDrop(null);
      gesture.copyLayer?.remove();
      if (gesture.copy) viewport.classList.remove("workspace-copy-drag");
      gesture.entries.forEach(entry => entry.element.classList.remove("workspace-dragging"));
      stopHold(gesture);
      gesture.lifted?.tile.classList.remove("workspace-cover-lifted");
      gesture.lifted?.proxy.remove();
      parentReady(null);
      clearTarget();
    };
    const activate = gesture => {
      gesture.active = true;
      const selection = window.getSelection();
      if (selection?.anchorNode && gesture.element.contains(selection.anchorNode)) selection.removeAllRanges();
      try { viewport.setPointerCapture(gesture.pointerId); } catch {}
      parentReady(gesture);
    };
    const withContainerMembers = ids => {
      const wanted = new Set(expandContainerSelection(this.snapshot.decorations,ids));
      return this.snapshot.decorations.filter(d => wanted.has(d.id));
    };
    const eligibleCopy = p => p && !p.removedAt && !p.deletedAt && !p.archivedAt &&
      this.snapshot.items[p.itemId] && !this.snapshot.items[p.itemId].deletedAt && !this.snapshot.items[p.itemId].archivedAt;
    const withContainedCards = (entries, decorations, visible) => {
      const selected=new Set(entries.map(({p})=>p.id));
      const members=new Set((decorations||[]).flatMap(d=>containerPlacementIds(d.container)));
      const attached=this.snapshot.placements.filter(p=>members.has(p.id)&&!selected.has(p.id)&&eligibleCopy(p)&&visible.has(p.id));
      return [...entries,...attached.map(p=>({p:{...p},element:visible.get(p.id)}))];
    };
    const beginCopyPreview = gesture => {
      const world = $("world"), layer = document.createElement("div");
      layer.className = "workspace-copy-layer";
      layer.setAttribute("aria-hidden","true");
      let stills = 0;
      for (const {p,element} of gesture.entries) {
        const ghost = copyCardPreview(element,this.snapshot.items[p.itemId].title,() => stills++ < 6);
        ghost.classList.add("workspace-copy-ghost");
        layer.append(ghost);
      }
      const template = document.createElement("template");
      for (const drawing of gesture.decorations) {
        const rendered = this.whiteboard?.renderedDecoration(drawing) || drawing;
        template.innerHTML = decorationMarkup({...rendered,id:`copy-${crypto.randomUUID()}`},this.snapshot,this.origin,false,this.whiteboard?.effectiveOverrides());
        const ghost = template.content.firstElementChild;
        ghost.classList.add("workspace-copy-ghost");
        ghost.removeAttribute("data-decoration");
        ghost.inert = true;
        layer.append(ghost);
      }
      world.append(layer);
      gesture.copyLayer = layer;
      viewport.classList.add("workspace-copy-drag");
      const count = gesture.entries.length + gesture.decorations.length;
      setHint(count > 1 ? `Copying ${count} selected objects` : "Release to place a copy");
    };
    const finishCopy = async gesture => {
      const board = this.snapshot, cut = this.cutIntent.active();
      const placements = gesture.entries.map(entry => entry.p);
      const stillDrawn = gesture.decorations.map(decorationUnchanged);
      const linePoints = (d,snapshot) => {
        const {from,to} = resolveLine(d,snapshot);
        return [from.x,from.y,to.x,to.y].join(",");
      };
      this.duplicatePending = true;
      this.movePending = true;
      this.moveCommitting = true;
      let result;
      try {
        result = await this.writeArrangement("duplicateOccurrences",{
          boardId:board.id,placementIds:placements.map(p => p.id),decorationIds:gesture.decorations.map(d => d.id),
          ...gesture.translation,
        }, latest => placements.every(p => JSON.stringify(p) === JSON.stringify(latest.placements.find(saved => saved.id === p.id))) &&
          stillDrawn.every(unchanged => unchanged(latest)) && gesture.decorations.every(d => d.type !== "line" || linePoints(d,latest) === linePoints(d,board)) &&
          sameGroups(board,latest,placements.map(p => p.id),gesture.decorations.map(d => d.id)));
        this.cutIntent.clear(cut);
        this.moveCommitting = false;
        await this.refresh({saveReview:false,afterRender:() => {
          if (result.placementIds.length) {
            this.whiteboard?.clearSelection({finishEdit:false,focus:false});
            this.selection = new Set(result.placementIds);
            this.setMixedGroup(result.decorationIds);
            this.syncSelection();
            this.selectionMenu();
          } else this.whiteboard?.selectDecorations(result.decorationIds);
          this.focusCreated(result);
        }});
        const count = result.placementIds.length + result.decorationIds.length;
        toast(count > 1 ? `Placed ${count} copies.` : "Placed a copy.");
      } catch (error) {
        this.moveCommitting = false;
        if (!result) try { await this.refresh({saveReview:false}); } catch {}
        toast(result ? "Copy saved. Reload to see it." : error.conflict ? `Copy not saved. ${error.message}` : `Could not confirm the copy. ${error.message}`);
      } finally {
        this.duplicatePending = false;
        this.movePending = false;
        this.updateHistoryControls();
        drainRefresh();
      }
    };
    const positionProxy = (proxy, x, y) => {
      const rect = proxy.getBoundingClientRect();
      Object.assign(proxy.style, {
        left:`${Math.max(12, Math.min(innerWidth - rect.width - 12, x + 16))}px`,
        top:`${Math.max(12, Math.min(innerHeight - rect.height - 12, y + 16))}px`,
      });
    };
    const beginHold = gesture => {
      if (gesture.resize) return;
      const owner = this.snapshot.items[gesture.p.itemId];
      const cover = [...gesture.element.querySelectorAll("[data-cover-board]")]
        .find(el => el.dataset.coverBoard === owner?.childBoardId);
      if (!cover) return;
      const tile = [...cover.querySelectorAll("[data-cover-tile]")].find(el => {
        const rect = el.getBoundingClientRect();
        return gesture.x > rect.left && gesture.x < rect.right && gesture.y > rect.top && gesture.y < rect.bottom;
      });
      const derived = this.snapshot.boardCovers?.[owner.childBoardId];
      const represented = [...(derived?.tiles || []), ...(derived?.layout?.tiles || [])]
        .find(t => t.id === tile?.dataset.coverTile && t.itemId === tile?.dataset.coverItem);
      if (!represented) return;
      gesture.hold = {tile, boardId:owner.childBoardId, placementId:represented.id, itemId:represented.itemId};
      tile.classList.add("workspace-cover-holding");
      setHint(`Hold to lift ${represented.title}`);
      gesture.holdTimer = setTimeout(() => {
        if (drag !== gesture || gesture.active) return;
        stopHold(gesture);
        const board = this.workspaceGraph?.boards.find(b => b.id === gesture.hold.boardId);
        const p = board?.placements.find(p => p.id === represented.id && p.itemId === represented.itemId);
        const item = this.workspaceGraph?.items.find(i => i.id === represented.itemId);
        const boardOwner = this.workspaceGraph?.items.find(i => i.id === board?.ownerItemId);
        if (!p || p.removedAt || p.deletedAt || p.archivedAt || !item || item.deletedAt || item.archivedAt ||
            !boardOwner || boardOwner.deletedAt || boardOwner.archivedAt) { clearTarget(); return; }
        const proxy = document.createElement("div");
        proxy.id = "workspace-child-drag";
        proxy.className = "workspace-child-drag";
        proxy.setAttribute("aria-hidden", "true");
        proxy.innerHTML = `<span aria-hidden="true">↗</span><div><strong>${esc(item.title)}</strong><small>From ${esc(board.title)}</small></div>`;
        document.body.append(proxy);
        positionProxy(proxy, gesture.x, gesture.y);
        gesture.lifted = {boardId:board.id,p:{...p},item,tile,proxy,source:this.structuralSource()};
        tile.classList.add("workspace-cover-lifted");
        activate(gesture);
        setHint(`Lifted ${item.title} · drag to place`);
      }, 450);
    };
    const drainRefresh = () => this.drainGeometryRefresh();
    // Drawn elements belong to this board, so a group holding them never drops into another.
    const dropTarget = (gesture, x, y) => gesture.copy || gesture.decorations ? null : this.boardDropTarget(gesture, x, y);
    const containerTarget = (gesture,x,y) => {
      if(gesture.copy||gesture.resize||gesture.lifted)return null;
      const member=gesture.fromDecoration?{decorationId:gesture.fromDecoration}:{placementId:gesture.p.id};
      const allowed=!gesture.fromDecoration&&gesture.entries.length===1&&!gesture.decorations?.length&&
        !this.groupForOccurrence(member)&&eligibleCopy(gesture.p);
      const screen={x,y}, inside=this.containerCanvasContains(screen);
      return {member,inside,source:allowed?containerMemberFor(this.snapshot,member):null,
        hit:this.containerDragTarget(member,screen,allowed)};
    };
    // A press on a drawn element in a mixed group drags the whole group. Window capture
    // runs before Whiteboard's own handler, which would otherwise select just that element.
    // Whiteboard clears drawn elements on any other press, so a press on a grouped
    // card keeps them aside for the card drag below.
    // One Escape clears a whole mixed group (window capture runs before Whiteboard's,
    // which would clear only the drawn elements).
    window.addEventListener("keydown", e => {
      if (e.key === "Escape" && drag?.copy) { cancel(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      // An open UI SDK menu or popover takes its own Escape (it closes one layer and returns focus).
      if (e.key === "Escape" && inPopup(e)) return;
      if (e.key === "Escape" && this.panTool && !document.querySelector(MODAL_OPEN) && !inPopup(e)) {
        this.setCanvasTool("pointer");e.preventDefault();e.stopImmediatePropagation();return;
      }
      if (e.key !== "Escape" || !this.mixedGroup || this.whiteboard?.editor || this.context || this.addPopup ||
          document.querySelector(MODAL_OPEN) || e.target.closest?.("input,textarea,select,[contenteditable]") || inPopup(e)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.whiteboard?.clearSelection({finishEdit:true,focus:false});
      this.mixedGroup = false;
      const fromBar = !!e.target.closest?.("#workspace-selection");
      this.selection.clear(); this.build(this.hooks.concepts());
      if (fromBar) this.boardFocus.afterBar();
    }, true);
    window.addEventListener("pointerdown", e => {
      this.heldGroup = this.mixedGroup && e.target.closest?.("#world .workspace-card.selected") ? this.decorationSelection : null;
    }, true);
    // Whiteboard handles single drawn elements on document capture. Take their
    // Option-drag first, without changing either selection or persisted objects.
    window.addEventListener("pointerdown", e => {
      // A press that closes an open menu belongs to the menu (popups.js), never starts a drag.
      if (menuOpen() || this.panTool || !e.altKey || e.shiftKey || this.mode !== "canvas" || e.button !== 0 || e.isPrimary === false || e.pointerType === "touch" ||
          this.commandBusy() || this.whiteboard?.editing || this.documentEditing || drag || marquee || pointers.size) return;
      const element = e.target.closest?.("#world [data-decoration]");
      if (!element || e.target.closest("button,input,textarea,select,[contenteditable],[data-endpoint],[data-decoration-resize],[data-port]")) return;
      const decoration = this.snapshot.decorations.find(d => d.id === element.dataset.decoration);
      if (!decoration) return;
      if (decoration.type === "region" && !decoration.shape && !decoration.container && !e.target.closest("[data-decoration-label]")) {
        const r = element.getBoundingClientRect();
        if (e.clientX > r.left + 6 && e.clientX < r.right - 6 && e.clientY > r.top + 28 && e.clientY < r.bottom - 6) return;
      }
      const persistentGroup = this.groupForOccurrence({decorationId:decoration.id});
      const grouped = this.decorationSelection.has(decoration.id);
      const visible = new Map([...$("world").querySelectorAll(".workspace-card[data-placement]")].map(card => [card.dataset.placement,card]));
      const copiedCards = grouped && this.mixedGroup ? this.clipboardCandidates() :
        this.snapshot.placements.filter(p => persistentGroup?.placementIds.includes(p.id));
      const copiedDrawings = grouped ? [...this.decorationSelection] : persistentGroup?.decorationIds || [decoration.id];
      const decorations=withContainerMembers(copiedDrawings);
      const entries = withContainedCards(copiedCards.filter(p=>eligibleCopy(p)&&visible.has(p.id)).map(p => ({p,element:visible.get(p.id)})),decorations,visible);
      drag = {element,entries,decorations,
        copy:true,x:e.clientX,y:e.clientY,pointerId:e.pointerId,zoom:this.hooks.zoom(),active:false,threshold:6};
      suppressedClick = null;
      pointers.add(e.pointerId);
      this.pointerGesture = true;
      this.updateHistoryControls();
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    window.addEventListener("pointerdown", e => {
      if (menuOpen() || this.panTool || this.mode !== "canvas" || e.button !== 0 || e.isPrimary === false || e.pointerType === "touch" ||
          e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || this.movePending || this.arranging > 1 || drag || marquee || pointers.size) return;
      const element = e.target.closest?.("#world [data-decoration]");
      if (!element ||
          e.target.closest("button,input,textarea,select,[contenteditable],[data-endpoint],[data-decoration-resize],[data-port]")) return;
      const decorationId = element.dataset.decoration;
      const persistentGroup = this.groupForOccurrence({decorationId});
      if (persistentGroup && !this.whiteboard?.editing && !this.documentEditing) this.selectCanvasGroup(persistentGroup);
      if (!this.decorationSelection.has(decorationId) || !this.keyboardDecorations().length) return;
      suppressedClick = null;
      pointers.add(e.pointerId);
      const visible = new Map([...$("world").querySelectorAll(".workspace-card[data-placement]")].map(card => [card.dataset.placement,card]));
      const decorations=withContainerMembers(this.keyboardDecorations().map(d=>d.id));
      const entries = withContainedCards(this.snapshot.placements.filter(p => this.selection.has(p.id) && visible.has(p.id) && !p.removedAt && !p.deletedAt && !p.archivedAt)
        .map(p => ({p:{...p},element:visible.get(p.id)})),decorations,visible);
      drag = {id:null,p:{x:0,y:0,width:0,height:0},x:e.clientX,y:e.clientY,pointerId:e.pointerId,resize:false,element,
        zoom:this.hooks.zoom(),active:false,threshold:6,entries,decorations,
        fromDecoration:decorationId};
      this.pointerGesture = true;
      this.updateHistoryControls();
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    // Every dragged placement is still active with its gesture-start geometry.
    const unmoved = (latest, gesture) => {
      const placements = gesture.entries.map(entry => entry.p), drawings = gesture.decorations || [];
      return placementsUnchanged(latest,placements) && drawings.every(d => decorationUnchanged(d)(latest)) &&
        sameGroups(this.snapshot,latest,placements.map(p => p.id),drawings.map(d => d.id));
    };
    const cancel = () => {
      if (marquee) { finishMarquee(true); return; }
      if (!drag) return;
      const done = drag;
      drag = null;
      this.pointerGesture = false;
      this.updateHistoryControls();
      if (done.active) suppressedClick = true;
      restore(done);
      finishVisuals(done);
      try {
        viewport.releasePointerCapture(done.pointerId);
      } catch {}
      drainRefresh();
    };
    // A fresh pointer gesture cannot inherit the click suppressed after a drag.
    document.addEventListener(
      "pointerdown",
      e => {
        suppressedClick = null;
        lastPointerType = e.pointerType;
        pointers.add(e.pointerId);
        if (pointers.size > 1) {
          const selecting = !!marquee;
          cancel();
          if (selecting) { e.preventDefault(); e.stopImmediatePropagation(); }
        }
      },
      true,
    );
    document.addEventListener(
      "click",
      (e) => {
        if (!suppressedClick || e.detail === 0) return;
        // Pointer capture may synthesize this click on either the source,
        // destination or viewport. A fresh pointerdown restores normal clicks.
        e.preventDefault();
        e.stopImmediatePropagation();
        suppressedClick = null;
      },
      true,
    );
    document.addEventListener("click", e => {
      if (this.mode !== "canvas" || e.button !== 0 || e.detail === 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const card = e.target.closest?.("#world .workspace-card[data-placement]");
      if (!card || e.target.closest("[data-w],input,textarea,a[href],[contenteditable],.workspace-tile-toolbar,.workspace-file-versions,[data-placement-select],[data-item-controls],[data-child-board],[data-resize],[data-resize-edge]")) return;
      const group = this.groupForOccurrence({placementId:card.dataset.placement});
      if (!group) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.selectCanvasGroup(group,{only:true});
    }, true);
    viewport.addEventListener(
      "pointerdown",
      (e) => {
        if (this.panTool || this.mode !== "canvas" || e.button !== 0 || this.movePending || this.arranging > 1 || pointers.size > 1) return;
        if (drag && drag.pointerId !== e.pointerId) {
          cancel();
          return;
        }
        const card = e.target.closest(".workspace-card");
        if (!card) { beginMarquee(e); return; }
        const handle = e.target.closest("[data-drag],[data-resize],[data-resize-edge]");
        const resize = handle?.dataset.resizeEdge || (handle?.dataset.resize ? "se" : "");
        const preview = e.target.closest(".workspace-preview-launch,.workspace-icon-entry,.workspace-panel-title,.workspace-card-copy h3 [data-open]");
        if (
          !handle &&
          !preview &&
          e.target.closest(
            "button,a,input,textarea,select,label,[contenteditable],.workspace-review,[data-w]",
          )
        )
          return;
        const id = card.dataset.placement;
        const p = this.snapshot.placements.find((p) => p.id === id);
        if (!p) return;
        const copy = e.altKey && e.pointerType !== "touch" && !resize;
        if (copy && (!eligibleCopy(p) || this.commandBusy() || this.whiteboard?.editing || this.documentEditing)) return;
        const persistentGroup = !resize && this.groupForOccurrence({placementId:id});
        if (!resize && !(e.shiftKey || e.metaKey || e.ctrlKey)) {
          if (this.heldGroup?.size && this.selection.has(id)) this.setMixedGroup(this.heldGroup);
          if (persistentGroup && !copy) this.selectCanvasGroup(persistentGroup);
          this.heldGroup = null;
        }
        drag = {
          id,
          p: { ...p },
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
          resize,
          copy,
          element: card,
          zoom: this.hooks.zoom(),
          active: false,
          threshold:e.pointerType === "touch" ? 8 : 6,
        };
        const visible = new Map([...$("world").querySelectorAll(".workspace-card[data-placement]")]
          .map(element => [element.dataset.placement,element]));
        const sourceIds = this.selection.has(id) ? this.selection : new Set(persistentGroup?.placementIds || []);
        const selected = drag.resize ? [] : this.snapshot.placements.filter(p => sourceIds.has(p.id) && visible.has(p.id) && eligibleCopy(p));
        drag.entries = (selected.some(p => p.id === id) ? selected : [p])
          .map(p => ({p:{...p},element:visible.get(p.id)}));
        // A mixed group's drawn elements travel with its cards.
        if (this.heldGroup?.size && this.selection.has(id)) { this.setMixedGroup(this.heldGroup); this.heldGroup = null; }
        if (!drag.resize && this.mixedGroup && this.selection.has(id) && this.groupDecorations().length)
          drag.decorations = withContainerMembers(this.groupDecorations().map(d => d.id));
        else if (copy && persistentGroup?.decorationIds.length)
          drag.decorations = withContainerMembers(persistentGroup.decorationIds);
        if (copy) drag.decorations ||= [];
        drag.entries=withContainedCards(drag.entries,drag.decorations,visible);
        this.pointerGesture = true;
        this.updateHistoryControls();
        if (!copy && (!this.workspaceGraph || this.workspaceGraph.revision !== this.snapshot.revision))
          this.client.get("/api/workspace?view=graph&covers=0").then(ws => {
            if (!this.workspaceGraph || ws.revision >= this.workspaceGraph.revision) this.workspaceGraph = ws;
          }).catch(() => {});
        if (!drag.decorations && !persistentGroup) beginHold(drag);
        if (drag.resize) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    document.addEventListener(
      "pointermove",
      (e) => {
        if (marquee?.pointerId === e.pointerId) {
          marquee.last = {x:e.clientX,y:e.clientY};
          if (!marquee.active && Math.hypot(e.clientX - marquee.x,e.clientY - marquee.y) >= 6) {
            marquee.active = true;
            const layer = document.createElement("div");
            layer.className = "workspace-marquee-layer";
            layer.innerHTML = '<div id="workspace-marquee"><span id="workspace-marquee-count" role="status"></span></div>';
            document.body.append(layer);
            Object.assign(marquee,{layer,box:layer.firstElementChild,count:layer.querySelector("#workspace-marquee-count")});
            viewport.classList.add("workspace-marquee-active");
            const selection = window.getSelection();
            if (selection?.anchorNode && viewport.contains(selection.anchorNode)) selection.removeAllRanges();
            try { viewport.setPointerCapture(e.pointerId); } catch {}
          }
          renderMarquee();
          e.preventDefault(); e.stopImmediatePropagation();
          return;
        }
        if (!drag || drag.pointerId !== e.pointerId) return;
        const screenX = e.clientX - drag.x,
          screenY = e.clientY - drag.y;
        const moved = Math.hypot(screenX, screenY) >= drag.threshold;
        if (!drag.active && !moved) return;
        if (!drag.active) {
          stopHold(drag);
          clearTarget();
          activate(drag);
          if (drag.copy) beginCopyPreview(drag);
          else drag.entries.forEach(entry => entry.element.classList.add("workspace-dragging"));
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        parentReady(drag);
        if (drag.lifted) {
          drag.moved ||= moved;
          positionProxy(drag.lifted.proxy, e.clientX, e.clientY);
          showTarget(dropTarget(drag, e.clientX, e.clientY));
          return;
        }
        let dx = screenX / drag.zoom,
          dy = screenY / drag.zoom;
        // Smart guides: the moving group's (or resized card's) edges and centres snap to
        // other objects within six screen pixels; ⌘ (Ctrl off macOS) held turns it off.
        const startOf = entry => this.whiteboard?.renderedPlacement(entry.p) || entry.p;
        const resizeStart = drag.resize ? (drag.entries[0] ? startOf(drag.entries[0]) : (this.whiteboard?.renderedPlacement(drag.p) || drag.p)) : drag.p;
        if (!snapDisabled(e, isMacPlatform())) {
          drag.snapTargets ||= this.snapTargets(new Set(drag.entries.map(entry => entry.p.id)), new Set((drag.decorations || []).map(d => d.id)));
          const moving = [...drag.entries.map(startOf), ...(drag.decorations || []).map(d => decorationBounds(d,this.snapshot,this.whiteboard?.effectiveOverrides()))];
          const box = drag.resize ? resizePlacementBox(resizeStart,drag.resize,dx,dy) : moving.length ? boundsOf(moving) : null;
          if (box) {
            const snap = snapBox(drag.resize ? box : {...box,x:box.x + dx,y:box.y + dy}, drag.snapTargets, 6 / drag.zoom, {resize:drag.resize});
            dx += snap.dx; dy += snap.dy;
            this.showGuides(snap.guides);
          }
        } else this.showGuides([]);
        drag.translation = {dx:Math.round(dx),dy:Math.round(dy)};
        if (drag.copy) {
          drag.copyLayer.style.transform = `translate(${drag.translation.dx}px,${drag.translation.dy}px)`;
          return;
        }
        const singleCard=!drag.fromDecoration&&drag.entries.length===1;
        const primaryStart = singleCard ? startOf(drag.entries[0]) : drag.p;
        drag.patch = drag.resize
          ? resizePlacementBox(resizeStart,drag.resize,dx,dy)
          : singleCard ? {x:Math.round(primaryStart.x + dx),y:Math.round(primaryStart.y + dy)}
          : { x:drag.p.x + drag.translation.dx, y:drag.p.y + drag.translation.dy };
        for (const entry of drag.entries) {
          const box = startOf(entry);
          const patch = drag.resize || singleCard ? drag.patch : {
            x:box.x + drag.translation.dx, y:box.y + drag.translation.dy,
          };
          for (const [key,value] of Object.entries(patch))
            entry.element.style[key === "x" ? "left" : key === "y" ? "top" : key] =
              (key === "x" ? value + this.origin.x : key === "y" ? value + this.origin.y : value) + "px";
        }
        this.syncGeometry({placements:new Map(drag.entries.map(entry => {
          const box = startOf(entry);
          return [entry.p.id, drag.resize || singleCard ? drag.patch : {x:box.x + drag.translation.dx,y:box.y + drag.translation.dy}];
        })),
          ...(drag.decorations ? {decorations:new Map(drag.decorations.map(d => [d.id,this.shiftedDecoration(this.whiteboard?.renderedDecoration(d) || d,drag.translation.dx,drag.translation.dy)]))} : {})});
        const container=containerTarget(drag,e.clientX,e.clientY), target=dropTarget(drag,e.clientX,e.clientY);
        this.showContainerDrop(container?.hit);
        if(container?.hit||container?.inside&&container.source&&!target) {
          showTarget(null);
          setHint(containerDropLabel(container.hit,container.source));
        } else showTarget(target);
      },
      true,
    );
    document.addEventListener(
      "pointerup",
      async (e) => {
        if (marquee?.pointerId === e.pointerId) {
          marquee.last = {x:e.clientX,y:e.clientY};
          pointers.delete(e.pointerId);
          finishMarquee(false);
          e.preventDefault(); e.stopImmediatePropagation();
          return;
        }
        if (!drag || drag.pointerId !== e.pointerId) return;
        const done = drag;
        const container=done.active?containerTarget(done,e.clientX,e.clientY):null;
        const target=done.active&&!container?.hit?dropTarget(done,e.clientX,e.clientY):null;
        drag = null;
        this.pointerGesture = false;
        this.updateHistoryControls();
        done.element.classList.remove("workspace-dragging");
        if (done.copy) {
          if (done.active) { suppressedClick = true; e.preventDefault(); }
          const box = viewport.getBoundingClientRect();
          const inside = e.clientX >= box.left && e.clientX < box.right && e.clientY >= box.top && e.clientY < box.bottom;
          if (inside && done.active && done.translation && (done.translation.dx || done.translation.dy)) {
            this.hooks.holdView?.();
            this.showGuides([]); clearTarget();
            try { await finishCopy(done); } finally { finishVisuals(done); }
          } else { finishVisuals(done); drainRefresh(); }
          return;
        }
        finishVisuals(done);
        if (!done.active || (done.lifted ? !done.moved : !done.patch)) {
          if (done.active) suppressedClick = true;
          else if (done.fromDecoration) {
            const group = this.groupForOccurrence({decorationId:done.fromDecoration});
            if (group) this.selectCanvasGroup(group,{only:true});
            else this.whiteboard?.select(done.fromDecoration);
          }
          drainRefresh(); return;
        }
        e.preventDefault();
        suppressedClick = true;
        // A direct arrangement ends the resting view, so changed board bounds
        // cannot recenter the canvas away from the drop.
        this.hooks.holdView?.();
        try {
          viewport.releasePointerCapture(e.pointerId);
        } catch {}
        if(container?.source&&!container.inside&&!target){restore(done);drainRefresh();return;}
        if(container?.hit&&!container.hit.blocked||container?.source&&!target) {
          this.movePending=true;this.moveCommitting=true;this.updateHistoryControls();
          try {await this.transferContainerMember(container.member,container.source,container.hit,done.patch);}
          catch(error){restore(done);try{await this.refresh({saveReview:false});}catch{}toast(error.message);}
          finally{this.movePending=false;this.moveCommitting=false;this.updateHistoryControls();drainRefresh();}
          return;
        }
        if (target || done.lifted) {
          if (!target || target.invalid) { restore(done); drainRefresh(); return; }
          // The dropped source stays where it was released until the atomic move
          // lands; a rejection restores its saved geometry below.
          const subject = done.lifted || {boardId:this.snapshot.id};
          const movedIds = done.lifted ? [done.lifted.p.id] : done.entries.map(entry => entry.p.id);
          const sources = done.lifted ? [done.lifted.p] : done.entries.map(entry => entry.p);
          this.movePending = true;
          this.moveCommitting = true;
          let moved = false;
          try {
            await this.writeArrangement("move", {
              sourceBoardId: subject.boardId,
              placementIds:movedIds,
              targetBoardId: target.boardId,
              ...(target.targetPosition ? {targetPosition:target.targetPosition} : {}),
            }, latest => placementsUnchanged(latest, sources), {boardId:subject.boardId,...(done.lifted?{source:done.lifted.source}:{})});
            this.moveCommitting = false;
            moved = true;
            if (!done.lifted) {
              movedIds.forEach(id => this.selection.delete(id));
              if (movedIds.includes(this.contextPlacement)) this.closeContext();
            }
            await this.refresh({ saveReview: false });
            toast(movedIds.length > 1 ? `Moved ${movedIds.length} items into ${target.title}.` : `Moved into ${target.title}.`);
          } catch (error) {
            this.moveCommitting = false;
            restore(done);
            // Reconcile conflicts with the server without flushing or discarding
            // local note drafts, and keep failure feedback nonmodal.
            try { await this.refresh({ saveReview: false }); } catch {}
            toast(moved ? `Moved into ${target.title}. The board could not refresh; reload to see it.`
              : error.conflict ? `Move not saved. ${error.message}`
              : `Could not confirm the move. Check the latest board before trying again. ${error.message}`);
          } finally {
            this.moveCommitting = false;
            this.movePending = false;
            this.updateHistoryControls();
            drainRefresh();
          }
          return;
        }
        // The next drag may start while a drop is being saved; its own drop then waits.
        if (!done.resize && (done.entries.length > 1 || done.decorations?.length)) {
          this.moveCommitting = true;
          let saved = false;
          try {
            await this.writeArrangement("translatePlacements", {
              boardId:this.snapshot.id,
              placementIds:done.entries.map(entry => entry.p.id),
              ...(done.decorations?.length ? {decorationIds:done.decorations.map(d => d.id)} : {}),
              ...done.translation,
              // The drop comes forward only if it newly overlaps something above it.
              restack:"drop",
            }, latest => unmoved(latest, done));
            saved = true;
            this.moveCommitting = false;
            await this.refresh({saveReview:false});
          } catch (error) {
            this.moveCommitting = false;
            restore(done);
            try { await this.refresh({saveReview:false}); } catch {}
            toast(saved ? "Positions saved. The board could not refresh; reload to see it."
              : error.conflict ? `Positions not saved. ${error.message}`
              : `Could not confirm the positions. Check the latest board before trying again. ${error.message}`);
          } finally {
            this.moveCommitting = false;
            this.updateHistoryControls();
            drainRefresh();
          }
          return;
        }
        this.moveCommitting = true;
        try {
          await this.writeArrangement("updatePlacement", {
            boardId: this.snapshot.id,
            placementId: done.id,
            patch: done.patch,
            // A dragged drop may come forward; resizing never reorders.
            ...(done.resize ? {} : {restack:"drop"}),
          }, latest => unmoved(latest, done));
          this.moveCommitting = false;
          await this.refresh({saveReview:false});
        } catch (error) {
          showFailure(error);
          this.rebuild();
        } finally {
          this.moveCommitting = false;
          this.updateHistoryControls();
          drainRefresh();
        }
      },
      true,
    );
    document.addEventListener(
      "pointercancel", (e) => {
        if (marquee?.pointerId === e.pointerId) { pointers.delete(e.pointerId); cancel(); e.preventDefault(); e.stopImmediatePropagation(); }
        else if (drag?.pointerId === e.pointerId) cancel();
      }, true,
    );
    document.addEventListener("pointerup", e => pointers.delete(e.pointerId), true);
    document.addEventListener("pointercancel", e => pointers.delete(e.pointerId), true);
    viewport.addEventListener("lostpointercapture", e => { if (drag?.pointerId === e.pointerId || marquee?.pointerId === e.pointerId) cancel(); });
    viewport.addEventListener("contextmenu", e => { if (marquee) cancel(); if (drag?.hold || drag?.lifted) e.preventDefault(); });
    viewport.addEventListener("contextmenu", e => {
      if (e.pointerType === "touch" || (!e.pointerType && lastPointerType === "touch") || e.target.closest("input,textarea,[contenteditable]")) return;
      const card = e.target.closest(".workspace-card[data-placement]");
      if (!card) return;
      e.preventDefault(); e.stopImmediatePropagation();
      // Shift+F10 or the context-menu key on a focused card: under its ⋯, focus on the first item.
      if (keyboardContextMenu(e)) { const more = card.querySelector('[data-controls-focus="menu"]'); this.tileMenu(card.dataset.placement, null, more?.getClientRects().length ? more : card, e); }
      else this.tileMenu(card.dataset.placement, { x: e.clientX, y: e.clientY }, null, e);
    });
    let marqueeFrame;
    const updateMarquee = () => {
      if (!marquee?.active) return;
      cancelAnimationFrame(marqueeFrame);
      marqueeFrame = requestAnimationFrame(renderMarquee);
    };
    viewport.addEventListener("wheel", updateMarquee, {passive:true});
    viewport.addEventListener("scroll", updateMarquee, {passive:true});
    window.addEventListener("resize", () => { if (marquee) cancel(); });
    window.addEventListener("blur", () => { pointers.clear(); cancel(); });
    document.addEventListener("keydown", e => {
      if ((drag || marquee) && e.key === "Escape") { cancel(); e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  decorations() {
    return (this.snapshot.decorations || []).map(d => this.decorationMarkup(d)).join("");
  }
  decorationMarkup(d) { return this.whiteboard?.markup(d) || this.boardFocus.decorationMarkup(decorationMarkup(d,this.snapshot,this.origin,this.activeDecoration === d.id),d.id); }
  updateDecorationElement(d) {
    if (this.whiteboard) { this.whiteboard.patch(d); return; }
    const old = document.querySelector(`[data-decoration="${CSS.escape(d.id)}"]`);
    if (old && !old.querySelector("[contenteditable]")) old.outerHTML = this.decorationMarkup(d);
  }
  // The Add menu: one under the Add button (its trigger), and the same items as the board's context menu, opened at
  // the pointer by a right-click on empty canvas (a created object lands there) or at the canvas centre by Shift+F10.
  // Two menu elements so a right-click never marks Add as expanded; both live at the end of <body> (popups.js).
  addMenuItems() {
    const options = [
      ["text","T","Text"],["sticky","▣","Sticky note"],["document","≣","Document"],["sticker","☺","Sticker"],
      ["region","▧","Colored region"],["container","▤","Container"],["arrow","↗","Arrow"],
      ["rounded","▢","Process"],["diamond","◇","Decision"],["ellipse","⬭","Start / end"],
    ];
    const addKeys = {text:"t", sticky:"s", document:"d"};   // the keys that add the same at the pointer
    const choice = ([type, glyph, label]) => menuItem(type, label, {icon:`<span class="add-glyph">${glyph}</span>`, shortcut:addKeys[type], attrs:`data-add="${type}"`});
    return options.map(choice).join("") + menuSeparator + [["widget","☑","Widget…"],["idea","◇","Item…"],["board","▱","New board…"]].map(choice).join("");
  }
  addMenuElement() {
    if (this.addMenuUI) return this.addMenuUI;
    const build = (id, label) => {
      const ui = sharedMenu({id, label, className:"workspace-add-menu"});
      ui.content.innerHTML = this.addMenuItems();
      ui.content.setAttribute("collision-padding", "8");
      ui.root.addEventListener("action", e => this.runAdd(e.detail.value, ui.root.api.getPayload()?.point, ui === this.addMenuUI ? $("workspace-add") : null));
      ui.root.addEventListener("openchange", e => { if (e.detail.value) { this.closeStickerPicker(); this.closeContext(); } });
      return ui;
    };
    this.addMenuUI = build("workspace-add-menu", "Add to board");
    this.addMenuUI.content.setAttribute("align", "end");
    this.addMenuUI.content.setAttribute("side-offset", "6");
    // Opening Add closes the board Inspector, as before.
    this.addMenuUI.root.addEventListener("openchange", e => { if (e.detail.value) closePanel($("board-info")); });
    this.boardMenuUI = build("board-context-menu", "Add to board");
    this.boardMenuUI.content.setAttribute("side", "bottom");
    this.boardMenuUI.content.setAttribute("align", "start");
    this.boardMenuUI.content.setAttribute("side-offset", "2");
    return this.addMenuUI;
  }
  get addPopup() { return !!(this.addMenuUI?.root.open || this.boardMenuUI?.root.open); }
  closeAddMenu() { for (const ui of [this.addMenuUI, this.boardMenuUI]) if (ui?.root.open) ui.root.api.close({reason:"imperative"}); }
  // The board's context menu: point is where a right-click landed (a created object lands there); at is where a
  // keyboard-opened one sits (the canvas centre, where the object lands anyway).
  addMenu(anchor, point, event, at) {
    this.addMenuElement();
    openMenu(this.boardMenuUI.root, {anchor: point || at || anchor, payload: {point}, event, returnTo: anchor || undefined});
  }
  runAdd(type, point, opener) {
    if (["text", "region", "container", "arrow", "sticky", "rounded", "diamond", "ellipse"].includes(type)) this.createDecoration(type, point);
    else if (type === "sticker") this.openStickerPicker(opener || $("workspace-add"), point);
    else if (type === "document") this.createDocument(point);
    else if (type === "widget") void this.widgets.addDialog(point, opener || $("workspace-add"));
    else if (type === "board") this.newBoard();
    else if (type === "idea") itemForm(this.client, {snapshot:this.structuralSource(), boardId:this.snapshot.id, opener:opener || $("workspace-add"), refresh:() => this.refresh()});
  }
  // The emoji sticker picker (emoji-picker.js): a UI SDK popover beside its opener. Pressing the opener again closes it.
  openStickerPicker(anchor, point) {
    if(this.hooks.viewOnly||this.commandBusy())return;
    const alreadyOpen=this.stickerPicker?.anchor===anchor;
    this.closeStickerPicker({focus:alreadyOpen});
    if(alreadyOpen)return;
    this.closeContext();
    this.whiteboard.closeMenu();
    if(this.mode!=="canvas")this.setMode("canvas");
    let attempt;
    const picker=openEmojiPicker({
      anchor,
      choose:emoji=>{
        if(attempt?.value!==emoji)attempt={value:emoji,operationId:crypto.randomUUID()};
        return this.createEmojiSticker(emoji,point,attempt);
      },
      onClosed:()=>{if(this.stickerPicker===picker)this.stickerPicker=null;},
    });
    this.stickerPicker=picker;
  }
  closeStickerPicker({focus=false}={}) {
    const picker=this.stickerPicker;
    if(!picker)return;
    this.stickerPicker=null;
    picker.close({focus});
  }
  async createEmojiSticker(value, screen, attempt={}) {
    const emoji=emojiSticker(value);
    if(!emoji||this.hooks.viewOnly||this.commandBusy())return false;
    if(this.mode!=="canvas")this.setMode("canvas");
    const size=112;
    if(!attempt.decoration){
      const decoration={id:crypto.randomUUID(),type:'text',text:emoji,sticker:true,color:'palette:neutral',x:0,y:0,width:size,height:size};
      const point=screen?this.canvasPoint(screen):null;
      Object.assign(decoration,point?{x:point.x-size/2,y:point.y-size/2}:this.pastePosition({placements:[],decorations:[decoration]}));
      attempt.decoration=decoration;
    }
    const {decoration,operationId}=attempt;
    this.decorationCommitting=true;
    try {
      this.hooks.holdView?.();
      await this.writeStructural('createDecoration',{boardId:this.snapshot.id,decoration},{operationId});
      await this.refresh({saveReview:false});
      this.whiteboard.select(decoration.id);
      $("world").querySelector(`[data-decoration="${CSS.escape(decoration.id)}"]`)?.focus({preventScroll:true});
      return true;
    } finally {this.decorationCommitting=false;this.hooks.liveReady?.();}
  }
  canvasPoint(screen) {
    const viewport = $("viewport").getBoundingClientRect(), world = $("world").getBoundingClientRect();
    const point = screen || { x: viewport.left + viewport.width / 2, y: viewport.top + viewport.height / 2 };
    return { x: Math.round((point.x - world.left) / this.hooks.zoom() - (this.origin?.x || 0)), y: Math.round((point.y - world.top) / this.hooks.zoom() - (this.origin?.y || 0)) };
  }
  // Board keys pressed while an undo, redo or save is in flight would otherwise be dropped:
  // they wait here and replay in order once the board is idle. Escape clears the queue.
  installKeyQueue() {
    this.keyQueue = [];
    window.addEventListener("keydown", e => {
      if (e.key === "Escape") { this.keyQueue.length = 0; return; }
      if (this.replayingKey || !this.keysBusy() || !this.queueableKey(e)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.keyQueue.push({at:Date.now(), init:{key:e.key, code:e.code, keyCode:e.keyCode, shiftKey:e.shiftKey, metaKey:e.metaKey, ctrlKey:e.ctrlKey, altKey:e.altKey}});
      this.watchKeyQueue();
    }, true);
  }
  // Idle is reached through several paths (history, writes, gestures), so a short check runs
  // only while keys are waiting.
  watchKeyQueue() {
    if (this.keyQueueTimer) return;
    const tick = () => {
      this.keyQueueTimer = null;
      if (!this.keyQueue.length) return;
      this.flushKeys();
      if (this.keyQueue.length) this.keyQueueTimer = setTimeout(tick, 16);
    };
    this.keyQueueTimer = setTimeout(tick, 16);
  }
  keysBusy() {
    return !!(this.movePending || this.historyBusy || this.history?.busy || this.pasteBusy || this.arranging || this.client.pendingWrites || this.saving || this.decorationCommitting);
  }
  // Board commands only: plain keys, arrows, Delete/Backspace/Enter, and ⌘/Ctrl-Z, -D, -A, -G. Native
  // clipboard and browser shortcuts, fields, editors, dialogs and IME composition pass through.
  queueableKey(e) {
    const arrow = e.key?.startsWith("Arrow");
    if (e.isComposing || e.keyCode === 229 || e.repeat || (e.altKey && !arrow) || this.editorHold || this.whiteboard?.editing || this.documentEditing) return false;
    if (document.querySelector(MODAL_OPEN) || document.activeElement?.tagName === "IFRAME" ||
        e.target.closest?.("input,textarea,select,[contenteditable],[role=dialog],[role=textbox]") || inPopup(e) || widgetOwnsKey(e)) return false;
    const key = e.key.toLowerCase();
    // Duplicate on an in-flight duplicate's new selection would copy twice.
    // Let the scoped handler consume the shortcut without queuing it then.
    if (e.metaKey || e.ctrlKey) {
      if (key === "g") return !e.shiftKey && !!this.groupAction();
      return key === "d" ? !this.duplicatePending : ["z","a"].includes(key);
    }
    // Arrows write only as Option/Alt-arrow moves and on a resize corner; plain arrows move focus or pan at once.
    if (arrow) return e.altKey || !!e.target.closest?.("#world .workspace-resize,#world [data-decoration-resize]");
    // Space and Enter on a button or link are its native press: queuing (preventDefault) would swallow the press.
    if ((key === " " || key === "enter") && e.target.closest?.("button,a[href],[role=button]")) return false;
    // Space and Enter on a focused item act on that item at once (select, open, go in); they write nothing, and a replay
    // later would land on whatever has focus by then.
    if ((key === " " || key === "enter") && this.boardFocus.item(e.target) === e.target) return false;
    return key.length === 1 || ["delete","backspace","enter"].includes(key);
  }
  // Replays queued keys while the board is idle (or while a new text or sticky is holding keys
  // for its editor, which then receives them); stops again as soon as one makes it busy.
  flushKeys() {
    if (this.flushingKeys) return;
    this.flushingKeys = true;
    try {
      while (this.keyQueue?.length && (this.editorHold || !this.keysBusy())) {
        const {at, init} = this.keyQueue.shift();
        if (Date.now() - at > 5000) continue;
        this.replayingKey = true;
        try { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", {...init, bubbles:true, cancelable:true})); }
        finally { this.replayingKey = false; }
      }
    } finally { this.flushingKeys = false; }
  }
  // Keys typed between T/S (or a double-click, or the palette) and the editor taking focus
  // are held here and replayed into it in order; Escape among them finishes the edit.
  holdEditorKeys() {
    const early = {keys:[]};
    early.listener = e => {
      if (e.isComposing || e.keyCode === 229 || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" || e.key === "Enter" || e.key === "Backspace" || e.key.length === 1) { e.preventDefault(); e.stopImmediatePropagation(); early.keys.push(e.key); }
    };
    window.addEventListener("keydown", early.listener, true);
    this.editorHold = early;
    early.release = () => { clearTimeout(early.timer); window.removeEventListener("keydown", early.listener, true); if (this.editorHold === early) this.editorHold = null; };
    early.timer = setTimeout(early.release, 15000);
    return early;
  }
  // Waits for the real readiness signal (this decoration's editor textarea has focus), then replays.
  async replayEditorKeys(early, id) {
    const deadline = Date.now() + 3000;
    let area;
    while (Date.now() < deadline) {
      area = this.whiteboard?.editor?.id === id ? this.whiteboard.editor.textarea : null;
      if (area && document.activeElement === area) break;
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    early.release();
    if (!area || document.activeElement !== area) return;
    const line = this.snapshot.decorations.find(d => d.id === id)?.type === "line";
    for (const key of early.keys) {
      if (key === "Escape" || (key === "Enter" && line)) { this.whiteboard.commitEdit({focus:true}); return; }
      const {selectionStart:start, selectionEnd:end} = area;
      if (key === "Backspace") area.setRangeText("", start === end ? Math.max(0, start - 1) : start, end, "end");
      else area.setRangeText(key === "Enter" ? "\n" : key, start, end, "end");
      area.dispatchEvent(new InputEvent("input", {bubbles:true, inputType:key === "Backspace" ? "deleteContentBackward" : "insertText", data:key.length === 1 ? key : null}));
    }
  }
  async createDecoration(type, screen) {
    if (type === "container") {
      if (this.mode !== "canvas") this.setMode("canvas");
      const early = this.holdEditorKeys();
      try {
        const initialTextId=await this.whiteboard.createContainer(screen);
        if (early&&initialTextId) await this.replayEditorKeys(early,initialTextId);
      } catch (error) { showFailure(error); }
      finally { early?.release(); }
      return;
    }
    // Quick jot types into its own field; every other creation holds early keys for the editor.
    const early = type !== "arrow" && !document.querySelector(".quick-jot") ? this.holdEditorKeys() : null;
    if (this.mode !== "canvas") this.setMode("canvas");
    const point = this.canvasPoint(screen), shaped = ["sticky","rounded","diamond","ellipse"].includes(type), region = type === "region" || shaped;
    // New drawings are stored with a palette colour (Tinka 1.3): a sticky's gold, neutral text, and slate (the palette's
    // desk blue-grey, where upstream uses sage) for shapes, regions and arrows. The 15 hues render as stored (drawing-palette.js).
    const d = { id: crypto.randomUUID(), type: type === "arrow" ? "line" : region ? "region" : type,
      x: point.x, y: point.y, width: shaped ? type === "sticky" ? 220 : 240 : region ? 420 : type === "arrow" ? 200 : 360,
      height: shaped ? type === "sticky" ? 200 : type === "diamond" ? 180 : 130 : region ? 280 : type === "arrow" ? 90 : 48,
      text: type === "text" ? "Write something" : type === "sticky" ? "A thought to keep" : shaped ? ({rounded:"Process",diamond:"Decision",ellipse:"Start / end"}[type]) : region ? "A new area" : "",
      color: type === "sticky" ? "palette:gold" : type === "text" ? "palette:neutral" : "palette:slate",
      ...(shaped ? {shape:type === "sticky" ? "rectangle" : type} : {}),
      ...(type === "arrow" ? {endArrow:true,flipY:true} : type === "text" ? {textSizing:"auto"} : {}) };
    if (!screen) {
      const overrides = this.whiteboard?.effectiveOverrides();
      const occupied = [...this.snapshot.placements.filter(p => !p.removedAt && !p.archivedAt).map(p => this.whiteboard?.renderedPlacement(p) || p), ...(this.snapshot.decorations || []).filter(d => region || d.type !== "region").map(d => decorationBounds(d,this.snapshot,overrides))];
      const free = point => !occupied.some(p => point.x < p.x + p.width + 16 && point.x + d.width + 16 > p.x && point.y < p.y + p.height + 16 && point.y + d.height + 16 > p.y);
      const bounds = $("viewport").getBoundingClientRect();
      const topLeft = this.canvasPoint({ x: bounds.left + 20, y: bounds.top + 20 });
      const bottomRight = this.canvasPoint({ x: bounds.right - 20, y: bounds.bottom - 20 });
      const candidates = [];
      for (let y = topLeft.y; y + d.height <= bottomRight.y; y += 30)
        for (let x = topLeft.x; x + d.width <= bottomRight.x; x += 30)
          if (free({ x, y })) candidates.push({ x, y });
      candidates.sort((a,b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y));
      if (candidates.length) Object.assign(d, candidates[0]);
      else { d.x = Math.max(point.x, ...occupied.map(p => p.x + p.width)) + 35; d.y = point.y; }
    }
    try {
      this.activeDecoration = d.id; this.selection.clear();
      if (type === "arrow") {
        const {from,to}=resolveLine(d,this.snapshot);
        d.from={x:from.x,y:from.y}; d.to={x:to.x,y:to.y};
        d.route="curved"; d.bend=defaultArrowBend(from,to);
      }
      await this.writeStructural("createDecoration",{boardId:this.snapshot.id,decoration:d});
      await this.refresh({saveReview:false});
      const element = document.querySelector(`[data-decoration="${CSS.escape(d.id)}"]`);
      element?.scrollIntoView({ block: "nearest", inline: "nearest" });
      element?.focus({ preventScroll: true });
      if (type !== "arrow") this.editDecoration(d.id, true);
      if (early) await this.replayEditorKeys(early, d.id);
    } catch (error) { showFailure(error); }
    finally { early?.release(); }
  }
  // Document creation and editing live in board-document.js (loaded on first use).
  // point is the same screen (client) point createDecoration takes, or undefined
  // for the viewport centre; this.canvasPoint(point) converts it to board units.
  // The compact toolbar shares the board's creation actions and keyboard shortcuts.
  // It is tucked behind a small Tools handle: hover or tap opens it, and it tucks away
  // after a drawing tool is used or soon after the pointer leaves. A (or the zoom-pill
  // button) pins it open; the saved edit-tools setting "on" means pinned.
  editToolsKey() { return `tinka/${this.config.workspaceId}/edit-tools`; }
  installEditTools() {
    if (this.hooks.viewOnly || $("edit-tools")) return;
    try { this.editToolsOpen = localStorage.getItem(this.editToolsKey()) === "on"; } catch { this.editToolsOpen = false; }
    this.editToolsExpanded = false;
    const palette = document.createElement("ui-toolbar");
    palette.id = "edit-tools";
    palette.className = "edit-tools";
    palette.setAttribute("aria-label", "Canvas tools");
    const toolButton = ([tool,label,key]) => {
      const icon = tool === "comment" ? COMMENT_ICON : `<svg viewBox="0 0 20 20" aria-hidden="true">${EDIT_TOOL_ICONS[tool]}</svg>`;
      return `<button type="button" class="tk-btn tk-icon" data-edit-tool="${tool}" aria-label="${label}" data-tip="${label}"${key?` aria-keyshortcuts="${key}"`:""}${tool==="sticker"?' aria-haspopup="dialog"':""}>${icon}</button>`;
    };
    palette.innerHTML = EDIT_TOOL_GROUPS.map(([group,tools,kind]) => {
      const list = tools.filter(([tool])=>tool!=="sticker"||typeof this.openStickerPicker==="function");
      return kind === "choice"
        ? `<ui-toggle-group class="edit-tool-group" aria-label="${group}" data-edit-choice${group==="Navigation"?' deselectable="false" default-value="pointer"':""}>${list.map(tool => `<ui-toggle value="${tool[0]}">${toolButton(tool)}</ui-toggle>`).join("")}</ui-toggle-group>`
        : `<ui-toolbar-group class="edit-tool-group" aria-label="${group}">${list.map(tool => `<ui-toolbar-button>${toolButton(tool)}</ui-toolbar-button>`).join("")}</ui-toolbar-group>`;
    }).join("");
    // A press on an action makes something. The choice groups report through valuechange (below).
    palette.onclick = e => {
      const button = e.target.closest("[data-edit-tool]");
      if (!button || button.closest("ui-toggle") || this.boardCommandBlocked()) return;
      const tool = button.dataset.editTool;
      this.setCanvasTool("pointer");
      // The sticker picker is anchored to its button, so the rail waits for it to close.
      if (tool === "sticker") this.openStickerPicker(button);
      else { this.createDecoration(tool); this.tuckEditTools(); }
    };
    // The current tool is the board's to own: a choice asks for it here, syncEditTools() writes the answer back.
    palette.querySelectorAll("[data-edit-choice]").forEach(group => onChoose(group, tool => {
      if (this.boardCommandBlocked()) return;
      this.setCanvasTool(tool || "pointer");
      if (tool === "comment") this.tuckEditTools();
    }));
    palette.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !this.editToolsExpanded || this.editToolsOpen || event.defaultPrevented || inPopup(event)) return;
      event.preventDefault(); event.stopPropagation();
      this.tuckEditTools({focusHandle:true});
    });
    followVisibility(palette);
    tips(palette);
    const handle = document.createElement("button");
    handle.id = "edit-tools-handle";
    handle.type = "button";
    handle.className = "tk-btn edit-tools-handle";
    handle.setAttribute("aria-label", "Canvas tools");
    handle.setAttribute("aria-controls", "edit-tools");
    handle.setAttribute("aria-expanded", "false");
    handle.innerHTML = `${EDIT_TOOLS_ICON}<span>Tools</span>`;
    // A handle that appears under a resting pointer (the rail just tucked) waits for the pointer to leave it first.
    handle.addEventListener("pointerenter", event => { if (event.pointerType === "mouse" && !this.editToolsHoverHeld) this.expandEditTools(); });
    handle.addEventListener("pointerleave", () => { this.editToolsHoverHeld = false; });
    document.addEventListener("pointermove", event => { this.toolsPointer = { x: event.clientX, y: event.clientY }; }, { passive: true, capture: true });
    handle.addEventListener("click", () => {
      this.expandEditTools({ tuckAfter: 2500 });
      // Carry focus into the rail, onto its Tab stop (a pointer's focus lets the rail tuck again, pointer-focus.js).
      requestAnimationFrame(() => (palette.querySelector('button[tabindex="0"]') || palette.querySelector("button"))?.focus());
    });
    // A rail that appeared under a still pointer is not what a press in the next moment was aimed at.
    let astray = false;
    for (const type of ["pointerdown","pointerup","mousedown","mouseup","click"]) palette.addEventListener(type, event => {
      const at = this.railUnderPointer;
      if (type === "pointerdown") astray = !!at && performance.now() - at.time < 500 && Math.hypot(event.clientX - at.x, event.clientY - at.y) < 6;
      if (!astray || type === "click" && !event.detail) return;
      event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    palette.addEventListener("pointerenter", () => clearTimeout(this.editToolsTuckTimer));
    palette.addEventListener("pointerleave", () => this.scheduleTuckEditTools());
    palette.addEventListener("focusout", event => { if (!palette.contains(event.relatedTarget)) this.scheduleTuckEditTools(); });
    // A press anywhere else tucks an opened (unpinned) rail away.
    document.addEventListener("pointerdown", event => {
      if (this.editToolsExpanded && !this.editToolsOpen && !palette.contains(event.target) && !handle.contains(event.target) && !event.target.closest?.("#edit-tools-toggle,.workspace-sticker-picker")) this.tuckEditTools();
    }, true);
    document.body.append(palette, handle);
    const toggle = document.createElement("button");
    toggle.id = "edit-tools-toggle";
    toggle.type = "button";
    toggle.className = "tk-btn tk-icon edit-tools-toggle";
    toggle.setAttribute("aria-controls", "edit-tools");
    toggle.setAttribute("aria-label", "Keep canvas tools open");
    toggle.setAttribute("aria-keyshortcuts", "A");
    toggle.dataset.tip = "Keep canvas tools open";
    toggle.innerHTML = EDIT_TOOLS_ICON;
    // A pressed/unpressed item of the view pill (ui-toggle): the board owns whether the tools stay open.
    const item = document.createElement("ui-toggle");
    item.append(toggle);
    onPress(item, () => this.toggleEditTools());
    const map = $("board-map-toggle");
    // Beside the map toggle, outside whatever wrappers (toggle, tooltip trigger) it already has.
    let before = map;
    while (before?.parentElement && !before.parentElement.matches("ui-toolbar")) before = before.parentElement;
    before?.parentElement?.insertBefore(item, before);
    tips(item);
    window.addEventListener("resize",()=>this.positionEditTools());
    this.syncEditTools();
  }
  setCanvasTool(tool) {
    this.panTool = tool === "pan";
    const comment = tool === "comment";
    if (!!this.commentPins?.armed !== comment) this.commentPins?.arm(comment);
    this.syncEditTools();
  }
  // A pins the rail open or lets it tuck behind the handle again.
  toggleEditTools(open = !this.editToolsOpen) {
    this.editToolsOpen = open;
    this.editToolsExpanded = false;
    clearTimeout(this.editToolsTuckTimer);
    try { localStorage.setItem(this.editToolsKey(), open ? "on" : "off"); } catch {}
    this.syncEditTools();
  }
  expandEditTools({ tuckAfter = 0 } = {}) {
    clearTimeout(this.editToolsTuckTimer);
    if (this.editToolsOpen || this.mode !== "canvas") return;
    if (!this.editToolsExpanded) { this.editToolsExpanded = true; this.syncEditTools(); }
    // The timer waits while the pointer is over the rail, so a pointer that never crosses it still lets it tuck.
    this.scheduleTuckEditTools(tuckAfter || 1200);
  }
  tuckEditTools({ focusHandle = false } = {}) {
    clearTimeout(this.editToolsTuckTimer);
    if (this.editToolsOpen || !this.editToolsExpanded) return;
    const palette = $("edit-tools"), hadFocus = palette?.contains(document.activeElement);
    this.editToolsExpanded = false;
    this.syncEditTools();
    const handle = $("edit-tools-handle"), r = handle?.getBoundingClientRect(), p = this.toolsPointer;
    this.editToolsHoverHeld = !!(r && p && p.x >= r.left - 8 && p.x <= r.right + 8 && p.y >= r.top - 8 && p.y <= r.bottom + 8);
    if (focusHandle || hadFocus) handle?.focus({ preventScroll: true });
  }
  // Tuck after the pointer has been away a moment; never while it is over the rail or
  // keyboard focus is inside it.
  scheduleTuckEditTools(delay = 1200) {
    clearTimeout(this.editToolsTuckTimer);
    if (this.editToolsOpen || !this.editToolsExpanded) return;
    this.editToolsTuckTimer = setTimeout(() => {
      const palette = $("edit-tools");
      const focused = palette?.contains(document.activeElement) && !document.activeElement.hasAttribute("data-pointer-focus");
      const picking = !!this.stickerPicker && palette?.contains(this.stickerPicker.anchor);
      if (palette?.matches(":hover") || $("edit-tools-handle")?.matches(":hover") || focused || picking) this.scheduleTuckEditTools(delay);
      else this.tuckEditTools();
    }, delay);
  }
  positionEditTools() {
    const palette = $("edit-tools"), handle = $("edit-tools-handle"), selection = $("workspace-selection");
    if (!palette || (palette.hidden && (!handle || handle.hidden))) return;
    const selectedTop = selection && !selection.hidden ? selection.getBoundingClientRect().top : innerHeight;
    const footer = document.querySelector('.canvas-footer');
    const foot = footer?.getBoundingClientRect(), narrow = innerWidth <= 720 || foot?.width > 0 && foot.width < 440;
    // Centred on the foot, which is what the open panels leave of the board (a selection bar has already centred it).
    if (!palette.style.left && foot?.width) palette.style.left = `${foot.left + foot.width / 2}px`;
    // Between two panels the rail folds into rows, so none of it lies under them.
    const folds = narrow && innerWidth > 720;
    palette.toggleAttribute("data-folds", folds);
    palette.style.maxWidth = folds ? `${foot.width}px` : "";
    const footerSpace = innerWidth <= 720 && footer?.querySelector('.update-chip') ? innerHeight-footer.getBoundingClientRect().top+4 : 60;
    // Where the open board map takes the width above the footer (a phone, two open panels), the tools go above it.
    const map = narrow ? $("board-map") : null;
    const mapTop = map && !map.hidden ? map.getBoundingClientRect().top : innerHeight;
    palette.style.bottom = `${Math.max(footerSpace,innerHeight-selectedTop+8,innerHeight-mapTop+8)}px`;
    if (handle && !handle.hidden && !this.positionToolsHandle(handle, footer, palette.style.bottom))
      palette.style.bottom = `${parseFloat(palette.style.bottom) + handle.offsetHeight + 10}px`;
  }
  // The handle rests in the footer's own row, between the legend (or the status words) and the view pill, where it covers
  // none of the board that the footer does not already; without room there it sits above the row. Its rail opens over it
  // either way, never in its place, so the press that follows the hover lands on the handle and not on a tool.
  positionToolsHandle(handle, footer, above) {
    handle.style.left = $("edit-tools").style.left;
    handle.style.bottom = above;
    const pill = footer?.querySelector(".zoom-pill")?.getBoundingClientRect(), h = handle.getBoundingClientRect();
    if (!pill?.width || !h.width) return false;
    // The row's own parts say when they change size (a count, the Back key, a status message).
    this.footerParts ||= {seen:new WeakSet(), observer:new ResizeObserver(() => this.positionEditTools())};
    const parts = [...footer.querySelectorAll(".kind-legend, .status-line")];
    for (const el of [...parts, footer.querySelector(".zoom-pill")]) if (!this.footerParts.seen.has(el)) { this.footerParts.seen.add(el); this.footerParts.observer.observe(el); }
    const space = 12, left = Math.max(footer.getBoundingClientRect().left, ...parts.map(el => el.getBoundingClientRect()).filter(r => r.width && r.left < pill.left).map(r => r.right)) + space;
    if (pill.left - space - left < h.width) return false;
    const middle = Math.min(Math.max(h.left + h.width / 2, left + h.width / 2), pill.left - space - h.width / 2);
    handle.style.left = `${middle}px`;
    handle.style.bottom = `${innerHeight - (pill.top + pill.height / 2) - h.height / 2}px`;
    return true;
  }
  syncEditTools() {
    const palette = $("edit-tools"), toggle = $("edit-tools-toggle");
    if (!palette) return;
    const canvas = this.mode === "canvas";
    if (!canvas) this.panTool = false;
    $("viewport").classList.toggle("canvas-pan-tool",!!this.panTool);
    if (!canvas) this.editToolsExpanded = false;
    const open = canvas && (this.editToolsOpen || this.editToolsExpanded);
    const appears = open && palette.hidden;
    palette.hidden = !open;
    palette.classList.toggle("edit-tools-pinned", !!this.editToolsOpen);
    const handle = $("edit-tools-handle");
    const rests = handle && !handle.hidden;
    if (handle) { handle.hidden = !canvas || this.editToolsOpen; handle.setAttribute("aria-expanded", String(open)); }
    const current = this.panTool ? "pan" : this.commentPins?.armed ? "comment" : "pointer";
    for (const group of palette.querySelectorAll("[data-edit-choice]")) setChoice(group, [...group.querySelectorAll("[data-edit-tool]")].some(b => b.dataset.editTool === current) ? current : null);
    if (toggle) { toggle.hidden = !canvas; setPressed(toggle, !!this.editToolsOpen); }
    if (handle && rests === handle.hidden) this.hooks.fitFoot?.();
    this.positionEditTools();
    if (appears) {
      const r = palette.getBoundingClientRect(), p = this.toolsPointer;
      this.railUnderPointer = p && p.x >= r.left && p.x <= r.right && p.y >= r.top - 8 && p.y <= r.bottom + 8 ? { ...p, time:performance.now() } : null;
    }
  }
  // A mixed group: cards (this.selection) with drawn elements (this.decorationSelection),
  // made by the selection box or ⌘A. It moves, deletes and duplicates together.
  groupKey() { return JSON.stringify([...this.selection].sort()); }
  selectedCount() { return this.selection.size + (this.mixedGroup ? this.decorationSelection.size : 0); }
  canvasGroups(visiblePlacementIds) {
    const groups = this.mode === "canvas" ? this.snapshot.groups || [] : [];
    if (!groups.length) return groups;
    const visible = visiblePlacementIds || new Set(this.renderedPlacements().filter(p =>
      !p.archivedAt && !this.snapshot.items[p.itemId]?.archivedAt).map(p => p.id));
    return groups.filter(group => group.placementIds.every(id => visible.has(id)));
  }
  groupForOccurrence({placementId,decorationId}) {
    return this.canvasGroups().find(group => group.placementIds.includes(placementId) ||
      group.decorationIds.includes(decorationId));
  }
  // Bring to front / Send to back act on the selected cards and drawn elements.
  stackSelection() {
    if (this.mode !== "canvas" || this.hooks.viewOnly || !this.snapshot?.id) return null;
    const placementIds = this.clipboardCandidates().map(p => p.id);
    const decorationIds = [...new Set([...(this.decorationSelection || []), this.activeDecoration].filter(Boolean))];
    return placementIds.length || decorationIds.length ? {placementIds, decorationIds} : null;
  }
  async restackSelection(to) {
    const selection = this.stackSelection();
    if (!selection || this.commandBusy() || this.history?.busy) return;
    const present = latest => selection.placementIds.every(id => latest.placements.some(p => p.id === id && !p.removedAt && !p.deletedAt)) &&
      selection.decorationIds.every(id => (latest.decorations || []).some(d => d.id === id));
    try {
      await this.writeArrangement("restackOccurrences", {boardId:this.snapshot.id, ...selection, to}, present);
      await this.refresh({saveReview:false});
    } catch (error) { toast(error.message); }
  }
  groupSelectionIds() {
    const contained = containedOccurrences(this.snapshot.decorations || []);
    const placementIds = new Set(this.clipboardCandidates().filter(p =>
      !p.archivedAt && !this.snapshot.items[p.itemId]?.archivedAt && !contained.placements.has(p.id)).map(p => p.id));
    const decorationIds = new Set([...this.decorationSelection, this.activeDecoration].filter(id => id && !contained.drawings.has(id)));
    return {placementIds,decorationIds};
  }
  groupAction() {
    if (this.mode !== "canvas" || !this.snapshot?.id || this.hooks.viewOnly) return null;
    const {placementIds,decorationIds} = this.groupSelectionIds();
    const count = placementIds.size + decorationIds.size;
    if (count < 2 || this.clipboardCandidates().some(p => p.archivedAt || this.snapshot.items[p.itemId]?.archivedAt)) return null;
    const relevantGroups = selectedGroups(this.snapshot.groups || [],placementIds,decorationIds);
    const group = relevantGroups.length === 1 && relevantGroups[0];
    if (group && group.placementIds.length + group.decorationIds.length === count &&
        group.placementIds.every(id => placementIds.has(id)) && group.decorationIds.every(id => decorationIds.has(id)))
      return {label:"Ungroup",type:"ungroupOccurrences",data:{groupId:group.id}};
    if (completeGroups(relevantGroups,placementIds,decorationIds).length !== relevantGroups.length) return null;
    return {label:"Group",type:"groupOccurrences",data:{placementIds:[...placementIds],decorationIds:[...decorationIds]}};
  }
  async toggleCanvasGroup() {
    const action = this.groupAction();
    if (!action || this.commandBusy() || this.history?.busy || this.whiteboard?.editing || this.documentEditing) return;
    const groupButtons = '[data-bulk="canvas-group"],[data-whiteboard-action="canvas-group"]';
    const restoreFocus = document.activeElement?.matches(groupButtons);
    const before = this.snapshot, {placementIds,decorationIds} = this.groupSelectionIds();
    const stillSelected = latest => {
      const live = new Set(latest.placements.filter(p => !p.removedAt && !p.deletedAt && !p.archivedAt &&
        latest.items[p.itemId] && !latest.items[p.itemId].deletedAt && !latest.items[p.itemId].archivedAt).map(p => p.id));
      const contained = containedOccurrences(latest.decorations);
      const drawings = new Set(latest.decorations.map(d => d.id));
      return [...placementIds].every(id => live.has(id) && !contained.placements.has(id)) &&
        [...decorationIds].every(id => drawings.has(id) && !contained.drawings.has(id)) &&
        sameGroups(before,latest,placementIds,decorationIds);
    };
    this.movePending = true;
    this.updateHistoryControls();
    let pending = true;
    const settle = () => {
      if (!pending) return;
      pending = false;
      this.movePending = false;
      this.updateHistoryControls();
    };
    try {
      const result = await this.writeArrangement(action.type,{boardId:before.id,...action.data},stillSelected);
      await this.refresh({saveReview:false,afterRender:() => {
        this.selectOccurrences(result.placementIds,result.decorationIds);
        if (restoreFocus) document.querySelector(groupButtons)?.focus({preventScroll:true});
        settle();
      }});
    } catch (error) {
      if (error.conflict) try { await this.refresh({saveReview:false}); } catch {}
      showFailure(error);
    } finally {
      settle();
      this.drainGeometryRefresh();
    }
  }
  selectOccurrences(placementIds, decorationIds) {
    if (!placementIds.length && decorationIds.length) {
      this.whiteboard?.selectDecorations(decorationIds);
      return;
    }
    if (this.activeDecoration || this.whiteboard?.editing)
      this.whiteboard?.clearSelection({finishEdit:true,focus:false});
    this.selection = new Set(placementIds);
    this.setMixedGroup(decorationIds);
    this.syncSelection();
    this.selectionMenu();
  }
  toggleOccurrence(ref) {
    const group = this.groupForOccurrence(ref);
    const placements = new Set(this.selection);
    const drawings = new Set(this.mode === "canvas" ? [...this.decorationSelection,this.activeDecoration].filter(Boolean) : []);
    const targets = group || {placementIds:ref.placementId ? [ref.placementId] : [],decorationIds:ref.decorationId ? [ref.decorationId] : []};
    const remove = ref.placementId ? placements.has(ref.placementId) : drawings.has(ref.decorationId);
    for (const id of targets.placementIds) remove ? placements.delete(id) : placements.add(id);
    for (const id of targets.decorationIds) remove ? drawings.delete(id) : drawings.add(id);
    this.selectOccurrences([...placements],[...drawings]);
  }
  selectCanvasGroup(group,{only=false}={}) {
    const hasExtras = this.selection.size !== group.placementIds.length || this.decorationSelection.size !== group.decorationIds.length;
    if ((only && hasExtras) || !group.placementIds.every(id => this.selection.has(id)) ||
        !group.decorationIds.every(id => this.decorationSelection.has(id)))
      this.selectOccurrences(group.placementIds,group.decorationIds);
  }
  selectSection(id) {
    const section = this.snapshot.decorations.find(d => d.id === id);
    if (this.mode !== "canvas" || section?.type !== "region" || section.shape) return;
    const inside = box => box.x >= section.x && box.y >= section.y &&
      box.x + box.width <= section.x + section.width && box.y + box.height <= section.y + section.height;
    const overrides = this.whiteboard?.effectiveOverrides();
    const cards = this.renderedPlacements().filter(p => !p.archivedAt && !this.snapshot.items[p.itemId].archivedAt && inside(this.whiteboard?.renderedPlacement(p) || p));
    const drawn = this.snapshot.decorations.filter(d => inside(decorationBounds(d,this.snapshot,overrides)));
    const cardIds = new Set(cards.map(p => p.id));
    const drawnIds = new Set(drawn.map(d => d.id));
    const contained = endpoint => (!endpoint?.decorationId || drawnIds.has(endpoint.decorationId)) &&
      (!endpoint?.placementId || cardIds.has(endpoint.placementId));
    const objects = drawn.filter(d => contained(d.from) && contained(d.to)).map(d => d.id);
    if (!cards.length) this.whiteboard.selectDecorations(objects);
    else {
      this.whiteboard.clearSelection({finishEdit:true,focus:false});
      this.selection = cardIds;
      this.setMixedGroup(objects);
      this.syncSelection();
      this.selectionMenu();
    }
    $("world").querySelector(`[data-decoration="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  }
  setMixedGroup(ids) {
    this.decorationSelection = new Set(ids);
    this.mixedGroup = !!(this.decorationSelection.size && this.selection.size);
    this.groupSignature = this.groupKey();
    this.whiteboard?.sync(this.whiteboard.overrides);
  }
  // Drawn elements the keyboard acts on as a group: a mixed group's, or Whiteboard's
  // decoration-only multi-selection.
  keyboardDecorations() {
    if (this.mixedGroup) return this.groupDecorations();
    return !this.selection.size && this.decorationSelection.size > 1
      ? (this.snapshot.decorations || []).filter(d => this.decorationSelection.has(d.id)) : [];
  }
  groupDecorations() {
    return this.mixedGroup ? (this.snapshot.decorations || []).filter(d => this.decorationSelection.has(d.id)) : [];
  }
  // Any other selection change (a click, Escape, a single decoration) ends the group.
  checkMixedGroup() {
    if (!this.mixedGroup || this.pointerGesture) return;
    const same = this.groupKey() === this.groupSignature;
    if (!this.activeDecoration && this.decorationSelection.size && this.selection.size && same) return;
    this.mixedGroup = false;
    // Cards picked some other way drop the drawn elements; an emptied card selection means
    // Whiteboard took over (its own single or multi-selection), so its set stays.
    if (this.selection.size && !same && this.decorationSelection.size) {
      this.decorationSelection = new Set();
      this.whiteboard?.sync(this.whiteboard.overrides);
    }
  }
  // Align, distribute and tidy treat each complete group as a single object.
  // An attached arrow follows its target.
  arrangeObjects() {
    const overrides = this.whiteboard?.effectiveOverrides();
    const cards = this.clipboardCandidates().map(p => { const box = this.whiteboard?.renderedPlacement(p) || p; return {kind:"placement",id:p.id,box:{x:box.x,y:box.y,width:box.width,height:box.height}}; });
    const drawn = this.keyboardDecorations().filter(d => !(d.from?.placementId || d.from?.decorationId || d.to?.placementId || d.to?.decorationId))
      .map(d => ({kind:"decoration",id:d.id,d,box:decorationBounds(d,this.snapshot,overrides)}));
    const cardMap = new Map(cards.map(object => [object.id,object]));
    const drawnMap = new Map(drawn.map(object => [object.id,object]));
    const groups = completeGroups(this.canvasGroups(),this.selection,this.decorationSelection);
    const units = [];
    for (const group of groups) {
      const members = [];
      for (const [ids,map] of [[group.placementIds,cardMap],[group.decorationIds,drawnMap]]) {
        for (const id of ids) {
          const member = map.get(id);
          if (member) members.push(member);
          map.delete(id);
        }
      }
      if (members.length) units.push({members,box:boundsOf(members.map(member => member.box))});
    }
    return [...cardMap.values(),...drawnMap.values(),...units];
  }
  // Arrange: align, distribute, tidy. A UI SDK menu (popups.js) opened from the selection bar's Arrange or the
  // drawn-object bar's, from code against the pressed button. A menu is a vertical list (arrows move up and down,
  // typeahead finds "Align …" or "Distribute …" by name), so each icon carries its name beside it. It opens on the side
  // of its bar away from the selection, so the objects stay in view while they move, and follows the bar as the
  // view pans or zooms.
  get arrangeUI() { return this.arrangeMenuUI ||= new ArrangeMenu({run:kind => this.arrange(kind)}); }
  get arrangePopup() { return !!this.arrangeMenuUI?.isOpen; }
  closeArrangeMenu() { this.arrangeMenuUI?.close(); }
  // The side of the bar away from the selection: above a bar that sits above the objects, else below (the SDK flips
  // it when there is no room).
  arrangeSide(anchor) {
    const box = boundsOf(this.arrangeObjects().map(object => object.box));
    const top = this.boardToScreen({x:box.x,y:box.y}).y, bottom = this.boardToScreen({x:box.x+box.width,y:box.y+box.height}).y;
    const bar = (anchor.closest("[role=toolbar]") || anchor).getBoundingClientRect();
    return bar.top + bar.bottom < top + bottom ? "top" : "bottom";
  }
  // Called when the view moves (canvas.js), so the menu keeps to its bar.
  positionArrangeMenu() {
    if (!this.arrangePopup) return;
    const {anchor} = this.arrangeUI;
    if (!anchor?.isConnected || !anchor.getClientRects().length || this.arrangeObjects().length < 2) { this.closeArrangeMenu(); return; }
    this.arrangeUI.setSide(this.arrangeSide(anchor));
  }
  arrangeMenu(anchor, event) {
    const count = this.arrangeObjects().length;
    if (count < 2 || !anchor) return;
    this.selectionActions?.close();
    const returnTo = anchor.matches("[data-arrange-open]") ? "#workspace-selection [data-arrange-open]" : anchor.matches("[data-whiteboard-action=arrange]") ? '.whiteboard-toolbar [data-whiteboard-action="arrange"]' : undefined;
    this.arrangeUI.open(anchor, {event, count, side:this.arrangeSide(anchor), returnTo});
  }
  // One arrangePlacements write: one revision and one Undo step.
  async arrange(kind) {
    const objects = this.arrangeObjects();
    if (objects.length < (kind.startsWith("distribute") ? 3 : 2) || this.commandBusy?.() || this.movePending) return;
    const next = arrangePositions(kind, objects);
    const placements = [], decorations = [];
    objects.forEach((o,i) => {
      const dx = Math.round(next[i].x - o.box.x), dy = Math.round(next[i].y - o.box.y);
      if (!dx && !dy) return;
      for (const member of o.members || [o]) {
        if (member.kind === "placement")
          placements.push({id:member.id,x:member.box.x + dx,y:member.box.y + dy});
        else decorations.push({id:member.id,x:member.d.x + dx,y:member.d.y + dy});
      }
    });
    if (!placements.length && !decorations.length) { toast("Already arranged."); return; }
    const before = this.snapshot.placements.filter(p => placements.some(e => e.id === p.id));
    this.movePending = true; this.updateHistoryControls();
    try {
      await this.writeArrangement("arrangePlacements", {boardId:this.snapshot.id,
        ...(placements.length ? {placements} : {}), ...(decorations.length ? {decorations} : {})}, latest => placementsUnchanged(latest, before));
      this.hooks.holdView?.();
      await this.refresh({saveReview:false});
    } catch (error) { showFailure(error); try { await this.refresh({saveReview:false}); } catch {} }
    finally { this.movePending = false; this.updateHistoryControls(); }
  }
  // Smart-guide targets: every rendered card and drawn element (arrows aside) not moving.
  snapTargets(placementIds = new Set(), decorationIds = new Set()) {
    const overrides = this.whiteboard?.effectiveOverrides();
    const cards = this.renderedPlacements().filter(p => !placementIds.has(p.id) && !p.archivedAt).map(p => { const box = this.whiteboard?.renderedPlacement(p) || p; return {x:box.x,y:box.y,width:box.width,height:box.height}; });
    const drawn = (this.snapshot.decorations || []).filter(d => d.type !== "line" && !decorationIds.has(d.id))
      .map(d => decorationBounds(d,this.snapshot,overrides));
    return [...cards, ...drawn];
  }
  boardToScreen(point) {
    const world = $("world").getBoundingClientRect(), zoom = this.hooks.zoom();
    return {x:world.left + (point.x + (this.origin?.x || 0)) * zoom, y:world.top + (point.y + (this.origin?.y || 0)) * zoom};
  }
  showGuides(guides) { if (guides?.length) this.guides.show(guides, point => this.boardToScreen(point)); else this.guides.hide(); }
  // A decoration's position after a group move: free arrow ends move, attached ends follow.
  shiftedDecoration(d, dx, dy) {
    const shift = end => end && !end.placementId && !end.decorationId ? {...end, x:end.x + dx, y:end.y + dy} : end;
    return {x:d.x + dx, y:d.y + dy, ...(d.from ? {from:shift(d.from)} : {}), ...(d.to ? {to:shift(d.to)} : {})};
  }
  // Chips in comment threads: revealRef pans to what a ref names and pulses it;
  // openRef opens it (an item in the reader, a board by navigating, a drawn element selected).
  revealRef(ref) {
    if (ref?.boardId && ref.boardId !== this.snapshot.id && ref.kind !== "board") {
      location.href = `/boards/${encodeURIComponent(ref.boardId)}/${ref.kind === "placement" ? `#items/${encodeURIComponent(ref.id)}` : ""}`; return false;
    }
    const box = refBox(this.whiteboard?.renderedBoard() || this.snapshot, ref);
    if (!box) { toast(ref?.label ? `${ref.label} is not on this board now.` : "That is not on this board now."); return false; }
    if (this.mode !== "canvas") this.setMode("canvas");
    this.hooks.revealPlacements?.([{id:box.placement?.id || `ref-${ref.id}`, x:box.x, y:box.y, width:box.width, height:box.height}]);
    if (box.placement) this.pulse(box.placement.id);
    else {
      const el = document.querySelector(`[data-decoration="${CSS.escape(box.decoration.id)}"]`);
      el?.classList.remove("comment-ref-pulse"); void el?.offsetWidth; el?.classList.add("comment-ref-pulse");
      setTimeout(() => document.querySelector(`[data-decoration="${CSS.escape(box.decoration.id)}"]`)?.classList.remove("comment-ref-pulse"), 1800);
    }
    return true;
  }
  openRef(ref) {
    if (ref?.kind === "board") { location.href = `/boards/${encodeURIComponent(ref.id)}/`; return; }
    if (!this.revealRef(ref)) return;
    const box = refBox(this.whiteboard?.renderedBoard() || this.snapshot, ref);
    if (box?.decoration) { this.whiteboard?.select(box.decoration.id); return; }
    const card = [...$("world").querySelectorAll(".workspace-card[data-placement]")].find(c => c.dataset.placement === box.placement.id);
    card?.querySelector("[data-open]:not(:disabled)")?.click();
  }
  // A local Markdown document item (the same test as the card's documentContent).
  editableDocument(item) { return item?.content?.kind === "markdown" && !!item.content.resource && !item.content.url; }
  selectedDocument() {
    if (this.selection.size !== 1) return null;
    const p = this.snapshot.placements.find(p => p.id === [...this.selection][0]), item = this.snapshot.items[p?.itemId];
    return this.editableDocument(item) ? item : null;
  }
  // Documents are edited in place on their card (board-document.js); options: point (client
  // point for the caret), placementId, source (Markdown source), selectTitle.
  editDocument(itemId, options = {}) {
    return import("./board-document.js").then(m => m.editBoardDocument(this, itemId, options)).catch(showFailure);
  }
  documentWordsLeft(itemId) {
    const words = this.documentWords ||= new TypedWords(this.config.workspaceId, "documents");
    return words.others().some(entry => entry.id === itemId);
  }
  quickJot(options) {
    if (this.mode !== "canvas") this.setMode("canvas");
    return import("./quick-jot.js").then(m => m.openQuickJot(this, options)).catch(showFailure);
  }
  copyNotes() {
    return import("./board-notes-export.js").then(m => m.copyBoardNotes(this)).catch(showFailure);
  }
  createDocument(point) {
    if (this.mode !== "canvas") this.setMode("canvas");
    return import("./board-document.js").then(m => m.createBoardDocument(this, point)).catch(showFailure);
  }
  editDecoration(id, select = false) { return this.whiteboard.edit(id,select); }
  canvasEditing() {
    const viewport = $("viewport");
    viewport.addEventListener('dragover',event=>{
      if(!event.dataTransfer?.types.includes(EMOJI_STICKER_MIME)||this.hooks.viewOnly||this.mode!=="canvas")return;
      event.preventDefault();event.dataTransfer.dropEffect='copy';
    });
    viewport.addEventListener('drop',event=>{
      if(!event.dataTransfer?.types.includes(EMOJI_STICKER_MIME)||this.hooks.viewOnly||this.mode!=="canvas")return;
      event.preventDefault();
      this.createEmojiSticker(event.dataTransfer.getData(EMOJI_STICKER_MIME),{x:event.clientX,y:event.clientY}).then(created=>{
        if(created)this.closeStickerPicker();
      }).catch(error=>toast(error.message));
    });
    document.addEventListener("pointerdown", e => {
    }, true);
    viewport.addEventListener("contextmenu", e => {
      if (e.target.closest(".workspace-card,.workspace-decoration,button,input,textarea")) return;
      e.preventDefault();
      // Shift+F10 or the context-menu key on the focused canvas: at its centre, where the object would land anyway.
      if (keyboardContextMenu(e)) { const r = viewport.getBoundingClientRect(); this.addMenu(null, null, e, {x:r.left + r.width / 2, y:r.top + r.height / 2}); }
      else this.addMenu(null, { x: e.clientX, y: e.clientY }, e);
    });
    viewport.addEventListener("click", e => {
      if (!e.target.closest(".workspace-card,.workspace-decoration,.whiteboard-ports")) {
        this.whiteboard?.clearSelection({finishEdit:true,focus:false});
      }
    });
    document.addEventListener("keydown", async e => {
      if (document.querySelector("#reader-dialog[open],.workspace-dialog:is([open],[data-open])")) return;
      // The board map owns its keys: the stage its arrows, Escape and +/−; the head its toolbar keys and Escape.
      if (e.target.closest?.(".board-map")) return;
      // An open UI SDK menu, popover or Inspector panel owns every key, Escape included.
      if (inPopup(e)) return;
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      // A held arrow keeps moving focus across the board; nothing else repeats.
      if (e.repeat) { if (!widgetOwnsKey(e)) this.boardFocus.repeatKey(e); return; }
      if (this.menuKey(e)) return;
      if (this.feedback?.consumeEscape(e)) return;
      if (this.whiteboard?.handleEscape(e)) return;
      if (e.key === "Escape") {
        if (this.context) { this.closeContext(true); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (this.activeDecoration) { this.whiteboard?.clearSelection({finishEdit:true,focus:false}); this.boardFocus.keepOn(this.boardFocus.key(this.boardFocus.item(e.target))); e.preventDefault(); return; }
        if (this.selection.size) {
          // Escape inside the selection bar clears the selection and the bar goes: focus returns to the board's roving
          // item (the one focused last) rather than falling to <body>.
          const fromBar = !!e.target.closest?.("#workspace-selection");
          this.selection.clear(); this.build(this.hooks.concepts()); e.preventDefault();
          if (fromBar) this.boardFocus.afterBar();
          return;
        }
        // Last: Escape on an item inside a container goes back out to the container.
        if (!this.cutIntent.active() && this.boardFocus.escapeKey(e)) return;
      }
      // A focused UI SDK widget (toolbar, radio group, listbox …) owns its other keys. Escape is handled above first:
      // the item Inspector is role=dialog, and its Escape must still close it.
      if (widgetOwnsKey(e)) return;
      if (e.target.closest("input,textarea,select,[contenteditable],[role=textbox],[role=dialog]")) return;
      if (e.metaKey || e.ctrlKey) return;
      // UI SDK canvas keys (board-focus.js): arrows move focus, Space selects, Enter opens or goes into a container,
      // arrows on a resize corner resize, Option/Alt-arrow moves.
      if (this.boardFocus.keydown(e)) return;
      if (e.altKey) return;
      if ((this.activeDecoration || !this.selection.size && this.decorationSelection.size > 1) && ["Delete", "Backspace"].includes(e.key)) { e.preventDefault(); this.deleteDecoration(); return; }
      if (["Delete", "Backspace"].includes(e.key)) {
        if (e.repeat || e.shiftKey || this.clipboardBlocked() || this.history?.busy) return;
        const ids = this.clipboardCandidates().map(p => p.id);
        // Delete removes the selection only, never an item that merely has focus: removing is the one board command
        // whose slip costs work, and the card's menu prints no Delete key. With nothing selected it says how instead
        // of doing nothing silently.
        if (!ids.length && this.focusedTarget() && e.target === this.boardFocus.item(e.target)) {
          e.preventDefault();
          const message = `Nothing is selected. Press Space to select ${this.boardFocus.label(e.target)}, then Delete.`;
          announce(message); toast(message);
          return;
        }
        if (!ids.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        this.removePlacements(ids);
        return;
      }
    }, true);
    // The focused card or drawn element keeps the board's Tab stop (UI SDK roving focus: the item focused last).
    // Focus bookkeeping runs on focus events only, never on pointer moves.
    // Tab onto an item brings it into view, as an arrow does (UI SDK viewport: focus-in): the browser's own focus
    // scrolling (carried over from the cushion as a pan) skips an item it already shows in part. Only a Tab: a press is
    // already where the user pointed, and focus coming back (after the reader, a menu) leaves the board where it was.
    let tabbedAt = -1;
    document.addEventListener("keydown", e => { if (e.key === "Tab") tabbedAt = e.timeStamp; }, true);
    $("world").addEventListener("focusin", e => {
      const item = this.boardFocus.item(e.target);
      if (!item) return;
      this.boardFocus.setStop(this.boardFocus.key(item));
      if (e.target === item) this.boardFocus.roveReach(item); else this.boardFocus.rove(e.target);
      if (tabbedAt >= 0 && e.timeStamp - tabbedAt < 100) { tabbedAt = -1; this.boardFocus.revealElement(item); }
    });
  }
  // Focus follows a press: a press on any board item (card, drawn element, sticker, container member) makes it the
  // focused item, so Option-arrow, Space and the board's commands act on what was just pressed, never on an item
  // focused earlier. A card takes focus natively, but Whiteboard's pointerdown prevents that for drawn elements and
  // stops the event on document capture, and a press that starts a group drag can stop it on window capture. So this
  // listens on window capture, registered before any of those, and only notes the press; focus moves a frame later,
  // by the item's key, because the press's own selection may re-render the element. A press on the empty canvas (or a
  // plain region's open middle, which works as empty canvas) takes focus off the items. One check per press; nothing
  // on pointer moves.
  // What the app just created and selected takes keyboard focus (the first of it), so Option-arrow, Space and the
  // board's commands act on what was made, never on the item focused before: ⌘D, then ⌥→ moves the copy, as in Figma,
  // tldraw and Excalidraw (ui-sdk.md § Board canvas, "Focus follows what the app creates"). Focus in a field, an editor
  // or a modal dialog stays where it is.
  focusCreated({placementIds = [], decorationIds = []} = {}) {
    const key = placementIds[0] ? `placement:${placementIds[0]}` : decorationIds[0] ? `decoration:${decorationIds[0]}` : null;
    const el = key && this.boardFocus?.element(key);
    if (!el) return;
    const active = document.activeElement;
    if (active?.matches?.("input,textarea,select,[contenteditable],iframe") ||
        active?.closest?.(".whiteboard-editor,dialog:modal,ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]")) return;
    this.boardFocus.setStop(key);
    if (active !== el) el.focus({preventScroll:true});
    this.boardFocus.keepOn(key);
  }
  // The board item a press lands on: its roving key, null for the empty canvas (or a plain region's open middle, which
  // works as empty canvas), undefined for a press that is not the board's (outside the canvas, or on a control).
  pressedKey(e) {
    if (this.mode !== "canvas" || !e.target.closest?.("#viewport")) return undefined;
    if (e.target.closest("[data-w],button,a,input,textarea,select,[contenteditable],[role=button],[data-deco-task],.whiteboard-editor,[data-port],.board-map,.whiteboard-ports")) return undefined;
    let item = this.boardFocus.item(e.target);
    if (item?.matches(".decoration-region:not(.whiteboard-shape,.whiteboard-container)") && !e.target.closest("[data-decoration-label]")) {
      const r = item.getBoundingClientRect();
      if (e.clientX > r.left + 6 && e.clientX < r.right - 6 && e.clientY > r.top + 28 && e.clientY < r.bottom - 6) item = null;
    }
    return item ? this.boardFocus.key(item) : null;
  }
  pressFocus() {
    // A press that closes a popup (a menu swallows it; a popover lets it through) gives focus to what it pressed, as it
    // would with no popup open: the pressed item, or the canvas (popups.js, focusAfterOutsidePress).
    focusAfterOutsidePress(e => {
      const key = this.pressedKey(e);
      return key === undefined ? undefined : key ? this.boardFocus.element(key) : $("viewport");
    });
    window.addEventListener("pointerdown", e => {
      if (e.button !== 0 || e.isPrimary === false || menuOpen() || this.panTool) return;
      const key = this.pressedKey(e);
      if (key === undefined) return;
      // Where focus was before the press, by element and by board item (a re-render replaces the element).
      const before = document.activeElement, beforeItem = before && this.boardFocus.item(before), beforeKey = beforeItem && this.boardFocus.key(beforeItem);
      requestAnimationFrame(() => {
        const active = document.activeElement;
        // A field or editor keeps focus that code gave it on this press, and a field on the board itself (an editor
        // the press finishes) keeps it too. A field the press left (Find, a panel's comment field) gives it up, as a
        // press on any other focusable place takes it.
        const field = active?.matches?.("input,textarea,select,[contenteditable]") || active?.closest?.(".whiteboard-editor");
        if (field && (active !== before || active.closest("#viewport"))) return;
        const target = key ? this.boardFocus.element(key) : $("viewport");
        if (!target?.isConnected || active === target) return;
        // Focus that moved on before this frame (code acting on the press, a click that an assistive technology
        // sends in one go, a key pressed straight after) is left where it went: only focus still where it was, or
        // dropped to <body> by a re-render, is moved to the pressed item.
        const activeItem = active && active !== document.body ? this.boardFocus.item(active) : null;
        if (active && active !== document.body && active !== before && !target.contains(active) &&
            !(beforeKey && activeItem && this.boardFocus.key(activeItem) === beforeKey)) return;
        // A press on a card's own control area keeps native focus where it landed inside the card. A control inside a
        // drawn element focused since the press (an arrow's end handle, focused straight after the press that selected
        // the arrow) keeps it too: moving focus off it would hand its next key (Delete) to the whole arrow.
        if (target.contains(active) && active !== target &&
          (key?.startsWith("placement:") || (active !== before && active.matches?.("button,a[href],[role=button]")))) return;
        if (key) this.boardFocus.setStop(key);
        target.focus({preventScroll:true});
      });
    }, true);
  }
  // Moves cards and drawn elements by dx, dy board units in one write (one undo step), as a keyboard move does:
  // {placements, decorations} together, or {single} drawn element on its own. Returns what moveMessage announces.
  async translateOccurrences({placements = [], decorations = [], single = null, focus = null, dx, dy}) {
    const label = ref => this.boardFocus.label(this.boardFocus.element(ref?.placementId ? `placement:${ref.placementId}` : `decoration:${ref?.decorationId}`));
    if (single) {
      const d = single;
      let patch = {x:d.x + dx, y:d.y + dy};
      if (d.type === "line") { const r = resolveLine(d,this.snapshot,this.whiteboard?.effectiveOverrides()), from = {x:r.from.x + dx,y:r.from.y + dy}, to = {x:r.to.x + dx,y:r.to.y + dy}; patch = {...lineBox(from,to),from,to}; }
      await this.whiteboard.save(d.id,patch,undefined,decorationUnchanged(d));
      return {keys:[d.id], label:label({decorationId:d.id}), at:{x:Math.round(patch.x), y:Math.round(patch.y)}};
    }
    const board = this.snapshot;
    const placementIds = placements.map(p => p.id), decorationIds = decorations.map(d => d.id);
    const unchangedDrawings = decorations.map(d => decorationUnchanged(d));
    await this.writeArrangement("translatePlacements", {boardId:board.id,placementIds,...(decorationIds.length ? {decorationIds} : {}),dx,dy},
      latest => placementsUnchanged(latest,placements) && unchangedDrawings.every(unchanged => unchanged(latest)) &&
        sameGroups(board,latest,placementIds,decorationIds));
    await this.refresh({saveReview:false});
    const first = placements.find(p => p.id === focus?.placementId) || decorations.find(d => d.id === focus?.decorationId) || placements[0] || decorations[0];
    const firstRef = placements.includes(first) ? {placementId:first.id} : {decorationId:first.id};
    const at = first.type === "line" ? decorationBounds(first,board,this.whiteboard?.effectiveOverrides()) : first;
    return {keys:[...placementIds,...decorationIds], label:label(firstRef), at:{x:Math.round(at.x + dx), y:Math.round(at.y + dy)}};
  }
  // A keyboard move or resize holds the board busy until its write and refresh land, so the next press (queued by
  // installKeyQueue while busy) starts from the new geometry instead of overwriting it.
  async keyMoveRunning(work) {
    this.movePending = true;
    this.updateHistoryControls();
    try { await work(); }
    catch (error) { showFailure(error); }
    finally {
      this.movePending = false;
      this.updateHistoryControls();
      this.drainGeometryRefresh();
    }
  }
  placementsUnchanged(latest, placements) { return placementsUnchanged(latest, placements); }
  resizePlacementBox(p, edge, dx, dy) { return resizePlacementBox(p, edge, dx, dy); }
  // Focus the card for a placement, keeping the board's Tab stop on it (the board step and the reader's return use it).
  focusPlacement(id, options) { return this.boardFocus.focusKey(`placement:${id}`, options); }
  async deleteDecoration() { await this.whiteboard.remove(); this.boardFocus.afterBar(); }
  async saveBackground(background, original = this.snapshot) {
    await this.client.guarded('updateBoard', {boardId:original.id,patch:{background}},
      [fieldFact('boardField',{boardId:original.id},original,'background')]);
    await this.refresh({saveReview:false});
  }
  backgroundImageDialog(opener) {
    const original = structuredClone({id:this.snapshot.id,...(Object.hasOwn(this.snapshot,'background')?{background:this.snapshot.background}:{})});
    const resource = original.background?.resource;
    const dialog = makeDialog(
      "Background image",
      `<label>Resource root<input name="root" value="${esc(resource?.rootId)}" autofocus></label><label>Image path<input name="path" value="${esc(resource?.path)}"></label>${resource ? '<button type="button" data-remove-image>Remove image</button>' : ''}<button type="submit" class="workspace-primary">Save image</button>`,
      async (f) => {
        const rootId = f.get("root").trim(), path = f.get("path").trim();
        if (Boolean(rootId) !== Boolean(path)) throw new Error("Enter both the resource root and image path.");
        const {resource, ...background} = original.background || {};
        if (rootId) background.resource = {rootId,path};
        await this.saveBackground(background, original);
      }, {opener,compact:true,keep:{workspaceId:this.config.workspaceId,id:`background:${original.id}`}},
    );
    dialog.querySelector("[data-remove-image]")?.addEventListener("click", () => {
      const form = dialog.querySelector("form");
      form.elements.root.value = ""; form.elements.path.value = "";
      form.requestSubmit();
    });
  }
  // Comparison order: a reorderable list (order-list.js; ui-sdk.md § Comparison order). One Tab stop, ↑/↓ move focus;
  // Space/Enter picks a row up, ↑/↓ carry it, Space/Enter drops it, Escape puts it back; ⌥↑/↓ moves at once (⇧ to an
  // end), as a container's members move on the board; a pointer drags a row.
  async orderForm() {
    await import("./order-list.js");
    const original = {id:this.snapshot.id,reviewOrder:[...this.snapshot.reviewOrder]};
    const active = this.snapshot.placements.filter((p) => !p.removedAt && !p.deletedAt), set = orderIsSet(this.snapshot);
    const placements = new Map(stepSequence(this.snapshot).map((id) => [id, active.find((p) => p.id === id)]));
    const title = id => this.snapshot.items[placements.get(id)?.itemId]?.title || placements.get(id)?.itemId || "Item";
    const hint = "workspace-order-keys";
    let followBoard = false;
    const d = makeDialog(
      "Comparison order",
      `<p>${set ? "Next follows this order. New items come at its end." : "Next follows the board as you see it, area by area and row by row. Save an order here to use that instead."} Drag a row, or press Space to pick it up, ↑ or ↓ to move it and Space to drop it; Escape puts it back.</p><p id="${hint}" class="sr-only">Space picks up the item, the up and down arrows move it, Space drops it, Escape puts it back. Option or Alt with an arrow moves it one place at once.</p><fr-order-list id="workspace-order" class="workspace-order-list" aria-label="Comparison order" aria-describedby="${hint}">${[...placements.keys()].map((id, i) => `<fr-order-item value="${esc(id)}"><div class="workspace-order-row" aria-describedby="${hint}"><svg class="workspace-order-grip" viewBox="0 0 12 16" aria-hidden="true"><circle cx="4" cy="4" r="1.2"/><circle cx="8" cy="4" r="1.2"/><circle cx="4" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="8" cy="12" r="1.2"/></svg><span class="workspace-order-number" aria-hidden="true">${i + 1}</span><span class="workspace-order-title">${esc(title(id))}</span></div></fr-order-item>`).join("")}</fr-order-list>${set ? '<button type="button" class="tk-btn tk-sm tk-tonal" data-order-seen>Follow the board instead</button>' : ""}<button type="submit" class="workspace-primary">Save order</button>`,
      async () => {
        await this.client.guarded("updateBoard", {
          boardId: original.id,
          patch: { reviewOrder: followBoard ? active.map((p) => p.id) : list.api.order() },
        }, [fieldFact("boardField",{boardId:original.id},original,"reviewOrder")]);
        await this.refresh();
      },
    );
    const list = d.querySelector("#workspace-order");
    // The order of adding is what a board has when nobody has set one: saving that goes back to the board as seen.
    d.querySelector("[data-order-seen]")?.addEventListener("click", () => { followBoard = true; d.querySelector("form").requestSubmit(); });
    list.label = title;
    list.value = [...placements.keys()];
    list.addEventListener("valuechange", event => { list.value = event.detail.value; });
    // Draw the rows in the list's order (a row still held moves as it is carried). The row being carried, or the
    // focused one, never moves in the DOM, so it keeps focus and its pointer capture; the others are placed around it.
    let shown = [...placements.keys()].join();
    list.api.subscribe(order => {
      if (order.join() === shown) return;
      shown = order.join();
      const nodes = new Map([...list.querySelectorAll("fr-order-item")].map(node => [node.getAttribute("value"), node]));
      const fixedKey = order.find(key => list.api.held(key)) ?? document.activeElement?.closest?.("fr-order-item")?.getAttribute("value");
      const fixed = nodes.get(fixedKey) || null, at = fixed ? order.indexOf(fixedKey) : -1;
      let after = fixed;
      order.forEach((key, index) => {
        const node = nodes.get(key);
        if (!node) return;
        node.querySelector(".workspace-order-number").textContent = String(index + 1);
        if (node === fixed) return;
        if (!fixed) { list.append(node); return; }
        if (index < at) list.insertBefore(node, fixed);
        else { after.after(node); after = node; }
      });
    });
    // Focus starts in the list, on its first row (dialog.md: the first control of the body).
    requestAnimationFrame(() => { if (d.isConnected && d.contains(document.activeElement) && !list.contains(document.activeElement)) list.api.focus(); });
  }
  persistDrafts() {
    try {
      localStorage.setItem(
        this.draftKey,
        JSON.stringify(Object.fromEntries(this.pendingReview)),
      );
      localStorage.setItem(this.reviewBaselineKey, JSON.stringify(Object.fromEntries(this.reviewBaselines)));
    } catch {
      this.hooks.saveStatus(
        "Feedback is pending · browser storage unavailable",
        "error",
      );
    }
    const b = $("workspace-retry-drafts");
    if (b) b.hidden = !this.pendingReview.size;
  }
  captureReview(concepts, notes) {
    for (const c of concepts) {
      if (!c?.graphItem || !notes[c.key]) continue;
      const id = c.graphItem.id;
      const n = notes[c.key];
      const before = c.graphItem.review || {};
      const inFlight = this.inFlightReview.get(id) || {};
      const patch = { ...(this.pendingReview.get(id) || {}) };
      // A reverted edit cancels a queued field. If an older write is already
      // in flight, retain the latest value as a compensating write after its ACK.
      for (const field of ["note", "star"]) {
        const value = field === "note" ? n.note || "" : !!n.star;
        const baseline = field === "note" ? before.note || "" : !!before.star;
        if (
          value !== baseline ||
          (Object.hasOwn(inFlight, field) && value !== inFlight[field])
        ) {
          patch[field] = value;
          const saved = this.reviewBaselines.get(id) || {};
          // A restored legacy draft with no baseline cannot safely claim current
          // state. Keep it available, but require deliberate reconciliation.
          if (!Object.hasOwn(saved,field) && !Object.hasOwn(this.pendingReview.get(id) || {},field))
            this.reviewBaselines.set(id,{...saved,[field]:baseline});
        }
        else {
          delete patch[field];
          const saved={...this.reviewBaselines.get(id)};delete saved[field];
          if(Object.keys(saved).length)this.reviewBaselines.set(id,saved);else this.reviewBaselines.delete(id);
        }
      }
      if (!Object.keys(patch).length) this.pendingReview.delete(id);
      else if (
        JSON.stringify(patch) !== JSON.stringify(this.pendingReview.get(id))
      )
        this.pendingReview.set(id, patch);
    }
    this.persistDrafts();
  }
  // Explicit tile editors own their draft until ACK. A failed attempt never
  // enters the shared autosave queue, so Cancel cannot leak it through a star.
  async saveTileNote(itemId, note, baseline) {
    if(this.saving)await this.savePromise;
    const priorNote=this.pendingReview.get(itemId)?.note;
    let failure;
    this.saving=true;
    this.savePromise=(async()=>{
      try {
        if(typeof baseline !== 'string')throw new Error('This retained note has no original baseline. Copy your draft, Cancel, and reopen Notes to review the latest note.');
        await this.client.guarded('review',{itemId,patch:{note}},reviewFacts(itemId,{note:baseline},['note']));
        const item=this.snapshot.items[itemId];
        if(item)item.review={...item.review,note};
        for(const c of this.hooks.concepts())if(c.graphItem.id===itemId)c.graphItem.review={...c.graphItem.review,note};
        const pending=this.pendingReview.get(itemId);
        // Supersede only the note this editor started from, never a newer edit
        // or the independent star field in this or another item's pending patch.
        if(pending && Object.hasOwn(pending,'note') && pending.note===priorNote){
          const remaining={...pending};delete remaining.note;
          const saved={...this.reviewBaselines.get(itemId)};delete saved.note;
          if(Object.keys(saved).length)this.reviewBaselines.set(itemId,saved);else this.reviewBaselines.delete(itemId);
          if(Object.keys(remaining).length)this.pendingReview.set(itemId,remaining);else this.pendingReview.delete(itemId);
        }
        this.persistDrafts();this.rebuild();
        this.hooks.saveStatus('Item note saved on this Mac','saved');
        return true;
      } catch(error) {failure=error;return false;}
      finally {this.saving=false;this.savePromise=null;}
    })();
    const saved=await this.savePromise;
    // Autosaves requested during the explicit write retain their own patches.
    if(this.pendingReview.size)void this.saveReview([],{});
    if(!saved)throw failure;
  }
  reviewConflict(error, attempted) {
    if (!attempted) return showFailure(error);
    const {id,patch}=attempted;
    const note=Object.hasOwn(patch,'note') ? `<label>Your retained note<textarea rows="4" readonly>${esc(patch.note)}</textarea></label>` : '';
    const dialog=makeDialog('Change not saved',
      `<p>${esc(error.message)}</p>${note}<p>Keep this draft to copy or review it. Discard loads the latest saved feedback for the fields in this attempt.</p><button type="button" data-keep-review autofocus>Keep draft</button><button type="submit">Discard this draft and load latest</button>`,
      async()=>{
        // Fetch first. Losing the connection or dismissing this dialog never
        // discards text. A newer local edit is also outside this attempt.
        const snapshot=await this.client.get(`/api/boards/${encodeURIComponent(this.snapshot.id)}`);
        if(snapshot.revision<this.client.revision)throw new Error('Work changed while loading. Your draft is retained; try again.');
        const remaining={...this.pendingReview.get(id)},baseline={...this.reviewBaselines.get(id)};
        for(const field of Object.keys(patch))if(Object.hasOwn(remaining,field)&&remaining[field]===patch[field]){
          delete remaining[field];delete baseline[field];
        }
        if(Object.keys(remaining).length)this.pendingReview.set(id,remaining);else this.pendingReview.delete(id);
        if(Object.keys(baseline).length)this.reviewBaselines.set(id,baseline);else this.reviewBaselines.delete(id);
        this.persistDrafts();this.hooks.data(this.adapt(snapshot));
        this.hooks.saveStatus(this.pendingReview.size?'Other feedback drafts remain in this browser':'Latest item feedback loaded',this.pendingReview.size?'local':'saved');
      });
    dialog.querySelector('[data-keep-review]').onclick=()=>dialog.querySelector('.workspace-close').click();
    return dialog;
  }
  async saveReview(concepts = [], notes = {}) {
    this.captureReview(concepts, notes);
    if (this.saving) return this.savePromise;
    this.saving = true;
    this.savePromise = (async () => {
      let attempted;
      try {
        while (this.pendingReview.size) {
          const [id, patch] = this.pendingReview.entries().next().value;
          attempted={id,patch};
          this.inFlightReview.set(id, patch);
          const baseline=this.reviewBaselines.get(id);
          if (!baseline || Object.keys(patch).some(field => !Object.hasOwn(baseline,field))) {
            const error=new Error('This retained feedback has no original baseline. Keep or copy your draft, then load the latest saved feedback before editing again.');
            error.code='REVIEW_BASELINE_MISSING';throw error;
          }
          await this.client.guarded('review',{itemId:id,patch},reviewFacts(id,baseline,Object.keys(patch)));
          const item = this.snapshot.items[id];
          if (item) item.review = { ...item.review, ...patch };
          for (const c of this.hooks.concepts())
            if (c.graphItem.id === id)
              c.graphItem.review = { ...c.graphItem.review, ...patch };
          this.inFlightReview.delete(id);
          if (this.pendingReview.get(id) === patch) {
            this.pendingReview.delete(id);this.reviewBaselines.delete(id);
          } else {
            // Later typing starts from this confirmed ACK, not an unrelated read.
            const baseline={...this.reviewBaselines.get(id)};
            for(const field of Object.keys(patch))baseline[field]=patch[field];
            this.reviewBaselines.set(id,baseline);
          }
          this.persistDrafts();
        }
        this.hooks.saveStatus("Item notes saved on this Mac", "saved");
        return true;
      } catch (e) {
        this.inFlightReview.clear();
        this.persistDrafts();
        this.hooks.saveStatus(
          "Feedback saved in this browser · retry unsaved feedback",
          "local",
        );
        // A conflict offers the latest board; other failures report quietly
        // without stealing focus from the note being written.
        if (['GUARDED_PRECONDITION_CHANGED','REVIEW_BASELINE_MISSING'].includes(e.code)) this.reviewConflict(e,attempted);
        else if (e.conflict) showFailure(e);
        else toast(`Notes remain in this browser. ${e.message}`);
        return false;
      } finally {
        this.saving = false;
        this.savePromise = null;
      }
    })();
    return this.savePromise;
  }
}
