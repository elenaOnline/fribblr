// The displayed board catches up with this tab's own saved write as soon as the
// server acknowledges it, before the board is read again. Otherwise a drop made
// in between would be guarded on facts from before the tab's own last save.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const records = side => new Map((side || []).map(({value}) => [value.id,value]));
// A receipt names every record its write changed, with the value before and after.
// A record that did not read as `before` was changed by somebody else meanwhile: it
// stays as displayed, so the server still refuses the next write that depends on it.
// The board given is left alone and the new one returned.
// `original` gives the saved record behind one shown at the place it was dropped.
export function applyOwnWrite(board, receipt, original = record => record) {
  const entry = receipt?.boards?.find(entry => entry.id === board.id);
  if (!entry) return board;
  const next = {...board};
  for (const kind of ["placements","decorations","groups"]) {
    if (!entry.before[kind] && !entry.after[kind]) continue;
    const before = records(entry.before[kind]), after = records(entry.after[kind]);
    const list = (board[kind] || []).flatMap(record => {
      if (!before.has(record.id) || !same(original(record),before.get(record.id))) return [record];
      return after.has(record.id) ? [structuredClone(after.get(record.id))] : [];
    });
    for (const {index,value} of entry.after[kind] || []) {
      // A new card needs its item, which only a read of the board brings.
      if (before.has(value.id) || list.some(record => record.id === value.id) || kind === "placements" && !board.items?.[value.itemId]) continue;
      list.splice(index,0,structuredClone(value));
    }
    next[kind] = list;
  }
  if (entry.after.reviewOrder && same(board.reviewOrder,entry.before.reviewOrder)) next.reviewOrder = [...entry.after.reviewOrder];
  return next;
}
