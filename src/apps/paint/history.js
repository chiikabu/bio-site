const MAX_STEPS = 30;

export function createHistory(sheet) {
  const undone = [];
  const done = [];
  let changed = false;

  function step(from, to) {
    if (!from.length) return;
    to.push(sheet.snapshot());
    sheet.restore(from.pop());
  }

  return {
    remember() {
      done.push(sheet.snapshot());
      if (done.length > MAX_STEPS) done.shift();
      undone.length = 0;
      changed = true;
    },
    undo: () => step(done, undone),
    redo: () => step(undone, done),
    canUndo: () => done.length > 0,
    canRedo: () => undone.length > 0,
    hasChanges: () => changed,
    reset() {
      done.length = undone.length = 0;
      changed = false;
    },
  };
}
