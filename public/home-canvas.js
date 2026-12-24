import {ArrangeMenu,arrangePositions} from './arrange.js';
import {showFailure,toast} from './workspace.js';
import {SORT_LABELS,homeView} from './workspace-home.js';
import {segmentedHTML,setSegmented,onSegmented} from './ui-segmented.js';
import {setButtonOff,followVisibility} from './ui-toolbar.js';
import {setTip,tips} from './tips.js';
const copy=value=>structuredClone(value || {});
const same=(a,b)=>JSON.stringify(a || {})===JSON.stringify(b || {});
const ARROWS={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
const modalOpen=()=>!!document.querySelector('dialog[open],ui-dialog-content[data-open][aria-modal=true],ui-alert-dialog-content[data-open]');
// Home has board memberships rather than canonical placements. Its optional
// geometry is workspace-owned; the ordinary grid and board URLs remain intact.
// The boards stay Home's one listbox (home-board-list.js) in both layouts: arrows move focus, ⌥ + arrow moves the
// focused board, as on a board (ui-sdk.md, "Home canvas").
export class HomeCanvas {
  constructor(host) {
    this.host=host;this.grid=document.getElementById('board-grid');this.mode='grid';
    this.key=`tinka/${host.config.workspaceId}/home-layout-mode`;
    try{this.mode=localStorage.getItem(this.key)|| (host.workspace.homeLayout?'canvas':'grid');}catch{}
    this.viewport=document.createElement('div');this.viewport.className='home-canvas-viewport';
    this.grid.before(this.viewport);this.viewport.append(this.grid);
    // The layout choice stands before the toolbar, not in it: a segmented control's arrows change it, a toolbar's move along it.
    this.layout=document.createElement('div');this.layout.className='home-layout';
    this.layout.innerHTML=segmentedHTML({label:'Home layout',value:this.mode,items:[
      {value:'grid',label:'Grid',attrs:{'data-home-layout':'grid'}},{value:'canvas',label:'Canvas',tip:'Place the boards yourself',attrs:{'data-home-layout':'canvas'}}]});
    this.row=document.createElement('div');this.row.className='home-organize';
    host.toolbar.before(this.row);this.row.append(this.layout,host.toolbar);
    this.segments=this.layout.firstElementChild;
    onSegmented(this.segments,mode=>this.setMode(mode));
    // Undo and Redo are for the arrangement, so they show with it.
    const key=(name,label,keys)=>`<ui-toolbar-button><button type="button" class="tk-btn tk-sm" data-home-${name} aria-keyshortcuts="${keys}" data-tip="${label} the last move" hidden>${label}</button></ui-toolbar-button>`;
    host.toolbar.insertAdjacentHTML('beforeend',key('undo','Undo','Meta+Z Control+Z')+key('redo','Redo','Meta+Shift+Z Control+Shift+Z'));
    this.undoButton=host.toolbar.querySelector('[data-home-undo]');this.redoButton=host.toolbar.querySelector('[data-home-redo]');
    this.undoButton.onclick=()=>this.replay(false);this.redoButton.onclick=()=>this.replay(true);
    tips(host.toolbar);followVisibility(host.toolbar);
    this.undo=[];this.redo=[];
    this.historyKey=`tinka/${host.config.workspaceId}/home-layout-history`;
    try{const history=JSON.parse(sessionStorage.getItem(this.historyKey));if(history?.version===1&&Array.isArray(history.undo)&&Array.isArray(history.redo)){this.undo=history.undo.slice(-50);this.redo=history.redo.slice(-50);}}catch{}
    this.positions={};this.queued=[];this.waiting=0;this.run=0;
    this.arrangeMenu=new ArrangeMenu({run:kind=>this.arrange(kind)});
    this.gestures();
  }
  /** The displayed positions belong to the user right now: an open Arrange menu, a drag, keys still moving a board, or a
      move waiting for the one before it to be saved. */
  get holding(){return this.arrangeMenu.isOpen||!!this.drag||!!this.moving||!!this.waiting;}
  /** Another write of Home's is under way (not a move's own): its result has to be read before a board can move. */
  get blocked(){return !!this.host.client.pendingWrites&&!this.busy&&!this.waiting;}
  rememberHistory(){try{sessionStorage.setItem(this.historyKey,JSON.stringify({version:1,undo:this.undo,redo:this.redo}));}catch{}}
  cards(){return [...this.grid.querySelectorAll('[data-home-board]')];}
  editableCards(){return this.cards().filter(card=>card.dataset.homeItem);}
  seed() {
    const origin=this.grid.getBoundingClientRect();
    return Object.fromEntries(this.cards().map(card=>{const box=card.getBoundingClientRect();return [card.dataset.homeBoard,{x:Math.round(box.left-origin.left),y:Math.round(box.top-origin.top),width:Math.round(box.width),height:Math.round(box.height)}];}));
  }
  render() {
    this.closeMenu();
    const left=this.viewport.scrollLeft,page=[scrollX,scrollY];
    // Measure the normal responsive grid before assigning canvas geometry.
    this.viewport.classList.remove('is-canvas');this.grid.style.cssText='';
    for(const card of this.cards())card.style.cssText='';
    this.grid.querySelector('.empty-card')?.removeAttribute('style');
    const defaults=this.seed(),saved=this.host.workspace.homeLayout || {};
    this.positions=copy(saved);
    let bottom=Object.values(saved).reduce((value,box)=>Math.max(value,box.y+box.height+40),0);
    for(const card of this.cards()){
      const id=card.dataset.homeBoard;
      if(!this.positions[id]){
        this.positions[id]=Object.keys(saved).length?{...defaults[id],x:0,y:bottom}:defaults[id];
        if(Object.keys(saved).length)bottom+=defaults[id].height+40;
      }
    }
    this.paint();
    if(this.mode==='canvas'){this.viewport.scrollLeft=left;if(scrollY!==page[1])scrollTo(...page);}
  }
  /** The layout chosen. While a move is held or being saved the choice shows at once and is applied when that is done. */
  setMode(mode) {
    mode=mode==='canvas'?'canvas':'grid';
    try{localStorage.setItem(this.key,mode);}catch{}
    this.closeMenu();
    if(this.busy || this.holding){this.wanted=mode;setSegmented(this.segments,mode);this.settle();return;}
    this.wanted=null;this.mode=mode;
    this.render();this.host.syncSelection();
  }
  applyWanted(){if(this.wanted&&!this.busy&&!this.waiting)this.setMode(this.wanted);}
  /** The same positions with these boards last, in their own order: the last one lies on top (paint). The saved layout keeps
      the order of its boards, so what was moved stays on top. */
  raise(ids){
    const entries=Object.entries(this.positions),up=([id])=>ids.includes(id);
    return Object.fromEntries([...entries.filter(entry=>!up(entry)),...entries.filter(up)]);
  }
  paint() {
    const canvas=this.mode==='canvas';this.viewport.classList.toggle('is-canvas',canvas);
    this.grid.dataset.homeCanvas=String(canvas);
    const sort=document.querySelector('.home-sort');
    if(sort&&!!sort.disabled!==canvas){sort.disabled=canvas;setTip(sort,canvas?'Choose Grid to sort boards':'');}
    document.getElementById('sort-label').textContent=canvas?'your arrangement':SORT_LABELS[homeView.sort];
    const order=Object.keys(this.positions);
    for(const card of this.cards()){
      const box=this.positions[card.dataset.homeBoard];
      card.style.cssText=canvas?`position:absolute;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;z-index:${order.indexOf(card.dataset.homeBoard)+1}`:'';
    }
    if(canvas){
      const boxes=this.cards().map(card=>this.positions[card.dataset.homeBoard]);
      const bottom=Math.max(0,...boxes.map(box=>box.y+box.height)),right=Math.max(0,...boxes.map(box=>box.x+box.width));
      const add=this.grid.querySelector('.empty-card');
      if(add)add.style.cssText=`position:absolute;left:0;top:${bottom+40}px;width:280px;min-height:140px`;
      const style=getComputedStyle(this.viewport),room=this.viewport.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      this.grid.style.width=`${Math.max(room,right)}px`;this.grid.style.height=`${bottom+200}px`;
    }else{this.grid.style.cssText='';this.grid.querySelector('.empty-card')?.removeAttribute('style');}
    setSegmented(this.segments,this.wanted || this.mode);
    this.undoButton.hidden=this.redoButton.hidden=!canvas;
    setButtonOff(this.undoButton,this.busy || !this.undo.length);
    setButtonOff(this.redoButton,this.busy || !this.redo.length);
    this.host.tagAges();
  }
  objects(){return this.editableCards().filter(card=>this.host.selected.has(card.dataset.homeItem)).map(card=>({id:card.dataset.homeBoard,box:this.positions[card.dataset.homeBoard]}));}
  closeMenu(){this.arrangeMenu.close();}
  openMenu(anchor,event){
    if(this.arrangeMenu.isOpen){this.closeMenu();return;}
    const count=this.objects().length;if(count<2)return;
    this.arrangeMenu.open(anchor,{event,count,side:'top',returnTo:'.home-selection-bar [data-home-action="arrange"]'});
    if(this.menuWatched)return;
    this.menuWatched=true;
    // What changed on disk while the menu was open waits until it closes.
    this.arrangeMenu.ui.root.addEventListener('openchange',event=>{if(!event.detail.value)queueMicrotask(()=>this.host.drainLive());});
  }
  async arrange(kind){
    const objects=this.objects();if(objects.length<(kind.startsWith('distribute')?3:2))return;
    // Tidy leaves the grid's own gaps (home.css), so a tidied Home is no wider than the grid was.
    const across=arrangePositions(kind,objects,24),down=arrangePositions(kind,objects,46);
    const next=across.map(({x},index)=>({x,y:down[index].y})),layout=copy(this.positions);
    objects.forEach((object,index)=>Object.assign(layout[object.id],next[index]));
    this.mode='canvas';this.wanted=null;try{localStorage.setItem(this.key,'canvas');}catch{}
    await this.save(layout);
  }
  /** Shows a layout at once and saves it, after the moves before it: one made while another is being saved is not lost. If
      that one fails, what was built on it is dropped with it. */
  async save(layout,{history=true}={}){
    const others=Object.entries(this.positions).filter(([id])=>!Object.hasOwn(layout || {},id));
    this.positions={...copy(layout),...Object.fromEntries(others)};
    if(this.busy){
      const run=this.run;
      this.waiting++;this.paint();
      while(this.busy&&run===this.run)await this.saving;
      if(run!==this.run)return false;
      this.waiting--;
    }
    const source=copy(this.host.workspace),before=copy(source.homeLayout);
    if(same(before,layout)){this.paint();this.applyWanted();return false;}
    let done;this.saving=new Promise(resolve=>{done=resolve;});
    this.busy=true;this.paint();
    try{
      // updateWorkspace deliberately uses the strict revision captured from the
      // displayed Home, never a later client watermark or a weaker retry.
      await this.host.client.structural('updateWorkspace',{patch:{homeLayout:layout}},source);
      // What is displayed is now that revision with this layout, also when a next move keeps the refresh waiting.
      this.host.workspace={...this.host.workspace,homeLayout:copy(layout),revision:this.host.client.revision};
      if(history){this.undo.push({before,after:copy(layout)});if(this.undo.length>50)this.undo.shift();this.redo=[];this.rememberHistory();}
      await this.host.refresh();return true;
    }catch(error){this.queued=[];this.drop();showFailure(error);await this.host.refresh().catch(()=>{});return false;}
    finally{
      this.busy=false;this.paint();done();
      // Keys pressed while the move was being saved go on from where it left the board.
      for(const [ids,dx,dy] of this.queued.splice(0))this.nudge(ids,dx,dy);
      this.applyWanted();
      this.host.drainLive();
    }
  }
  /** A move could not be saved: the ones made since go with it, and Home shows what is stored. */
  drop(){this.run++;this.waiting=0;clearTimeout(this.moving?.timer);this.moving=null;if(this.drag){this.drag=null;this.lift(null);}}
  /** ⌥ + arrow. A run of presses moves the boards at once and is saved, and undone, as one move. */
  nudge(ids,dx,dy){
    if(this.blocked){this.queued.push([ids,dx,dy]);return;}
    if(!this.moving){this.moving={layout:copy(this.positions)};this.positions=this.raise(ids);}
    clearTimeout(this.moving.timer);
    dx=Math.max(dx,-Math.min(...ids.map(id=>this.positions[id].x)));dy=Math.max(dy,-Math.min(...ids.map(id=>this.positions[id].y)));
    for(const id of ids)this.positions[id]={...this.positions[id],x:this.positions[id].x+dx,y:this.positions[id].y+dy};
    this.paint();
    this.moving.timer=setTimeout(()=>this.settle(),400);
  }
  settle(){const moving=this.moving;if(!moving)return;clearTimeout(moving.timer);this.moving=null;return this.save(copy(this.positions));}
  async replay(redo){
    // ⌘Z right after a move waits for that move to be saved.
    await this.settle();while(this.busy || this.waiting)await this.saving;
    if(this.drag || this.host.client.pendingWrites)return;
    const from=redo?this.redo:this.undo,to=redo?this.undo:this.redo,entry=from.at(-1);if(!entry)return;
    await this.host.refresh();
    if(!same(this.host.workspace.homeLayout,redo?entry.before:entry.after)){toast('Home’s arrangement changed elsewhere. Review it before undoing.');return;}
    if(await this.save(redo?entry.after:entry.before,{history:false})){from.pop();to.push(entry);this.rememberHistory();this.paint();}
  }
  gestures(){
    let swallow=false;
    this.grid.addEventListener('click',e=>{if(swallow){swallow=false;e.preventDefault();e.stopImmediatePropagation();}},true);
    this.grid.addEventListener('dragstart',e=>{if(this.mode==='canvas')e.preventDefault();});
    this.grid.addEventListener('pointerdown',e=>{
      swallow=false;
      if(this.drag){finish(true);return;}
      const card=e.target.closest('[data-home-item]');
      if(this.mode!=='canvas'||this.blocked||!card||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.target.closest('button,input,textarea,select')||modalOpen())return;
      this.settle();
      const selected=this.host.selected.has(card.dataset.homeItem);
      const ids=selected?this.objects().map(object=>object.id):[card.dataset.homeBoard];
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,layout:copy(this.positions),ids,active:false};
    });
    const lift=this.lift=ids=>{this.grid.classList.toggle('home-dragging',!!ids);for(const card of this.cards())card.classList.toggle('home-lifted',!!ids?.includes(card.dataset.homeBoard));};
    const finish=async(cancel=false)=>{const drag=this.drag;if(!drag)return;this.drag=null;lift(null);if(!drag.active){this.applyWanted();this.host.drainLive();return;}swallow=true;if(cancel){this.positions=drag.layout;this.paint();this.applyWanted();this.host.drainLive();return;}await this.save(this.positions);};
    document.addEventListener('pointermove',e=>{
      const drag=this.drag;if(!drag||drag.id!==e.pointerId)return;
      let dx=Math.round(e.clientX-drag.x),dy=Math.round(e.clientY-drag.y);
      if(!drag.active&&Math.hypot(dx,dy)<6)return;
      if(!drag.active){lift(drag.ids);this.positions=this.raise(drag.ids);}
      drag.active=true;getSelection()?.removeAllRanges();
      dx=Math.max(dx,-Math.min(...drag.ids.map(id=>drag.layout[id].x)));dy=Math.max(dy,-Math.min(...drag.ids.map(id=>drag.layout[id].y)));
      for(const id of drag.ids)this.positions[id]={...drag.layout[id],x:drag.layout[id].x+dx,y:drag.layout[id].y+dy};this.paint();
    });
    document.addEventListener('pointerup',e=>{if(this.drag?.id===e.pointerId)finish();});
    document.addEventListener('pointercancel',()=>finish(true));addEventListener('blur',()=>{finish(true);this.settle();});
    // Escape puts a dragged board back, before anything else hears it.
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&this.drag&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();finish(true);}},true);
    document.addEventListener('keyup',e=>{if(e.key==='Alt')this.settle();});
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.isComposing||this.mode!=='canvas'||e.target.closest?.('input,textarea,select,[contenteditable],[role=dialog],[role=menu]')||modalOpen())return;
      if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='z'){if(!e.repeat&&(this.undo.length||this.redo.length||this.moving)){e.preventDefault();this.replay(e.shiftKey);}return;}
      const step=ARROWS[e.key];
      if(!step||!e.altKey||e.metaKey||e.ctrlKey||this.drag)return;
      // The focused board moves, with the selection it is part of; with no board focused, the selection does.
      const card=document.activeElement?.closest?.('[data-home-item]'),selected=this.objects().map(object=>object.id);
      if(!card&&e.target.closest?.('button,a,summary,[role=button],[role=slider],[role=radio]'))return;
      const ids=card&&!this.host.selected.has(card.dataset.homeItem)?[card.dataset.homeBoard]:selected;
      if(!ids.length)return;
      e.preventDefault();
      const size=e.shiftKey?10:1;
      this.nudge(ids,step[0]*size,step[1]*size);
      card?.scrollIntoView({block:'nearest',inline:'nearest'});
    });
    addEventListener('resize',()=>{this.closeMenu();if(this.holding||this.busy)return;if(this.mode==='grid')this.render();else this.paint();});
  }
}
