import test from "node:test";
import assert from "node:assert/strict";
import {applyOwnWrite} from "../public/own-writes.js";
const card = (id,x = 0) => ({id,itemId:`item-${id}`,x,y:0});
const at = (value,index) => ({value,index});
const board = () => ({id:"board",items:{"item-a":{},"item-b":{}},placements:[card("a"),card("b")],decorations:[{id:"line",x:0}],groups:[],reviewOrder:["a","b"]});
const receipt = (before,after) => ({boards:[{id:"other",before:{},after:{}},{id:"board",before,after}]});
test("a receipt moves, adds and removes the records it names",() => {
  const shown = applyOwnWrite(board(),receipt(
    {placements:[at(card("a"),0),at(card("b"),1)],reviewOrder:["a","b"],decorations:[]},
    {placements:[at(card("a",40),0)],reviewOrder:["a"],decorations:[at({id:"new",x:5},0)]}));
  assert.deepEqual(shown.placements,[card("a",40)]);
  assert.deepEqual(shown.decorations,[{id:"new",x:5},{id:"line",x:0}]);
  assert.deepEqual(shown.reviewOrder,["a"]);
});
test("a record somebody else changed stays as displayed",() => {
  const shown = applyOwnWrite(board(),receipt({placements:[at(card("a",7),0),at(card("b"),1)],reviewOrder:["b","a"]},{placements:[at(card("a",40),0),at(card("b",9),1)],reviewOrder:["b","a"]}));
  assert.deepEqual(shown.placements,[card("a"),card("b",9)]);
  assert.deepEqual(shown.reviewOrder,["a","b"]);
});
test("a dropped record is compared as it was saved, and an unknown item waits for the board",() => {
  const start = board(), dropped = card("a",40);
  start.placements[0] = dropped;
  const shown = applyOwnWrite(start,receipt({placements:[at(card("a"),0)]},{placements:[at({...card("a",40),z:3},0),at(card("c"),2)]}),
    record => record === dropped ? card("a") : record);
  assert.deepEqual(shown.placements,[{...card("a",40),z:3},card("b")]);
});
test("a receipt for another board changes nothing",() => {
  const shown = applyOwnWrite(board(),{boards:[{id:"other",before:{placements:[at(card("a"),0)]},after:{placements:[]}}]});
  assert.deepEqual(shown,board());
});
