const { getDatabase } = require('../config/db');

const AuditChainState = {
  getGlobal() {
    const db = getDatabase();
    return (
      db
        .prepare("SELECT id, last_sequence, last_hash FROM audit_chain_state WHERE id = 'global'")
        .get() || null
    );
  },

  ensureGlobal(genesisHash) {
    const db = getDatabase();
    db.prepare(
      `INSERT OR IGNORE INTO audit_chain_state (id, last_sequence, last_hash)
       VALUES ('global', 0, ?)`
    ).run(genesisHash);

    return this.getGlobal();
  },

  advanceGlobal({ previousSequence, nextSequence, nextHash }) {
    const db = getDatabase();
    const result = db
      .prepare(
        `UPDATE audit_chain_state
         SET last_sequence = ?, last_hash = ?
         WHERE id = 'global' AND last_sequence = ?`
      )
      .run(nextSequence, nextHash, previousSequence);

    return result.changes === 1;
  },
};

module.exports = { AuditChainState };
