import test from "node:test";
import assert from "node:assert/strict";
import { latest } from "../scripts/merge-warnings.mjs";
const warning = { at: 1, items: [{ title: "Warning" }] };
const clear = { at: 2, items: [] };
test("a delayed batch cannot undo a cancellation published by another run", () => {
  assert.deepEqual(latest({ marine: clear }, { marine: warning }), {
    marine: clear,
  });
  assert.deepEqual(latest({ marine: warning }, { marine: clear }), {
    marine: clear,
  });
});
test("each state advances independently and failed downloads retain prior timestamps", () => {
  assert.deepEqual(
    latest({ marine: warning, nswMarine: clear }, { marine: clear }),
    { marine: clear, nswMarine: clear },
  );
  assert.deepEqual(latest({ marine: warning }, {}), { marine: warning });
});
test("retry can resolve a wind summary without changing the Bureau timestamp", () => {
  const scoped = { at: 1, items: [{ wind: [{ areas: "Byron Coast" }] }] };
  assert.equal(latest({ marine: warning }, { marine: scoped }).marine, scoped);
  assert.equal(latest({ marine: scoped }, { marine: warning }).marine, scoped);
});
