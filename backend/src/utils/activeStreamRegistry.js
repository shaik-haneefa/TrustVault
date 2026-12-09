/**
 * Tracks active in-flight document streaming responses on this server instance
 * keyed by "<documentId>:<userId>" so an active stream can be aborted if access is revoked.
 */
function createActiveStreamRegistry() {
  const streamsByKey = new Map();

  function buildKey(documentId, userId) {
    return `${documentId.toString()}:${userId.toString()}`;
  }

  function register(documentId, userId, res, stream) {
    const key = buildKey(documentId, userId);
    if (!streamsByKey.has(key)) {
      streamsByKey.set(key, new Set());
    }
    const entry = { res, stream };
    const set = streamsByKey.get(key);
    set.add(entry);

    const cleanup = () => {
      set.delete(entry);
      if (set.size === 0) {
        streamsByKey.delete(key);
      }
    };

    res.on('close', cleanup);
    res.on('finish', cleanup);
  }

  function abortStreams(documentId, userId) {
    const key = buildKey(documentId, userId);
    const set = streamsByKey.get(key);
    if (!set) return 0;

    let abortedCount = 0;
    for (const entry of set) {
      try {
        if (entry.stream && typeof entry.stream.destroy === 'function') {
          entry.stream.destroy();
        }
        if (entry.res && !entry.res.writableEnded) {
          entry.res.destroy();
        }
        abortedCount += 1;
      } catch {
        // Ignore cleanup errors on already-closed sockets
      }
    }
    streamsByKey.delete(key);
    return abortedCount;
  }

  return {
    register,
    abortStreams,
  };
}

module.exports = { createActiveStreamRegistry };
