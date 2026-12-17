async function writeAuditLog(client, { actorId, action, entityType, entityId, details = {} }) {
  await client.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId || null, action, entityType, entityId === undefined ? null : String(entityId), JSON.stringify(details)]
  );
}

module.exports = { writeAuditLog };
