// The board operation a request to /api/operations carries: structural writes send it inside a guarded one, with the
// facts it was made on (public/structural-guard.js).
export const operationOf = request => {
  let body = null; try { body = request.postDataJSON(); } catch {}
  return body?.type === 'guarded' ? {...body.operation, guarded:true} : body;
};
