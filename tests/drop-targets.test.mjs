import test from "node:test";
import assert from "node:assert/strict";
import {targetsUnchanged} from "../public/structural-guard.js";
const card = (id,more = {}) => ({id,itemId:`item-${id}`,x:0,y:0,width:10,height:10,z:1,...more});
const board = (more = {}) => ({placements:[card("a"),card("b")],groups:[],
  decorations:[{id:"line",type:"line",z:2,from:{placementId:"a",side:"right"},to:{x:1,y:1}},{id:"box",type:"region",z:1,container:{layout:"grid",children:[{placementId:"b"}]}}],...more});
const drop = {type:"updatePlacement",placementId:"a",patch:{x:5},restack:"drop"};
test("unrelated cards, drawings and stacking leave a drop's target as it was",() => {
  assert.equal(targetsUnchanged(drop,board(),board({placements:[card("a",{z:9}),card("b",{x:50}),card("c")],decorations:[]})),true);
});
test("a target moved, resized, removed, archived or regrouped has changed",() => {
  for (const more of [{x:1},{width:11},{removedAt:"now"},{archivedAt:"now"}])
    assert.equal(targetsUnchanged(drop,board(),board({placements:[card("a",more),card("b")]})),false);
  assert.equal(targetsUnchanged(drop,board(),board({placements:[card("b")]})),false);
  assert.equal(targetsUnchanged(drop,board(),board({groups:[{id:"g",placementIds:["a","b"],decorationIds:[]}]})),false);
});
test("a container is a target of what leaves or enters it",() => {
  const emptied = board({decorations:[board().decorations[0],{...board().decorations[1],container:{layout:"grid",children:[]}}]});
  assert.equal(targetsUnchanged({type:"moveContainerMember",member:{placementId:"a"},containerId:"box",index:0},board(),emptied),false);
  assert.equal(targetsUnchanged({type:"moveContainerMember",member:{placementId:"b"},containerId:null,x:0,y:0},board(),emptied),false);
  assert.equal(targetsUnchanged({type:"moveContainerMember",member:{placementId:"a"},containerId:null,x:0,y:0},board(),emptied),true);
});
test("an arrow's new end is a target, and a whole list never passes",() => {
  const op = {type:"updateDecoration",decorationId:"line",patch:{to:{placementId:"b",side:"left"}}};
  assert.equal(targetsUnchanged(op,board(),board()),true);
  assert.equal(targetsUnchanged(op,board(),board({placements:[card("a"),card("b",{removedAt:"now"})]})),false);
  assert.equal(targetsUnchanged({type:"updateBoard",patch:{decorations:[]}},board(),board()),false);
});
