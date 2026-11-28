import path from "node:path";

const WATCH_EVENTS = ["add", "change", "unlink", "addDir", "unlinkDir"];

export function createExternalContentWatcher({ name, reload, delay = 125 }) {
  const roots = new Set();
  const subscribedWatchers = new WeakSet();
  let reloadTimer = null;
  let reloadQueue = Promise.resolve();

  return function registerExternalContentWatcher(watcher, nextRoots) {
    if (!watcher) {
      return;
    }

    for (const root of nextRoots) {
      if (!root) {
        continue;
      }

      const resolvedRoot = path.resolve(root);
      if (!roots.has(resolvedRoot)) {
        roots.add(resolvedRoot);
        watcher.add(resolvedRoot);
      }
    }

    if (subscribedWatchers.has(watcher)) {
      return;
    }

    subscribedWatchers.add(watcher);

    const onChange = (changedPath) => {
      if (!changedPath || !isWatchedPath(changedPath, roots)) {
        return;
      }

      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadQueue = reloadQueue
          .then(() => reload())
          .catch((error) => {
            console.error(`[${name}] Failed to reload external content`, error);
          });
      }, delay);
    };

    for (const event of WATCH_EVENTS) {
      watcher.on(event, onChange);
    }
  };
}

function isWatchedPath(changedPath, roots) {
  const resolvedPath = path.resolve(changedPath);
  for (const root of roots) {
    const relative = path.relative(root, resolvedPath);
    if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
      return true;
    }
  }

  return false;
}
