const { db, nowIso } = require('../../db/energy_provider/index');
const { ApiError } = require('../../utils/energy_provider/apiError');

const REQUEST_REFERENCE = /^QS-\d{4}-\d{6}$/;

const ServiceRequestSyncModel = {
  isRequestReference(referenceId) {
    return REQUEST_REFERENCE.test(String(referenceId || ''));
  },

  async transitionByReference(referenceId, {
    fromStatuses,
    toStatus,
    assignedEngineerName,
    note,
  }, handle = db) {
    if (!this.isRequestReference(referenceId) || db.driver !== 'postgres') return null;

    const request = await handle.get(
      `SELECT id, status
       FROM public.service_requests
       WHERE request_number = ?
       FOR UPDATE`,
      [referenceId],
    );
    if (!request) return null;
    if (request.status === toStatus) return request;
    if (!fromStatuses.includes(request.status)) {
      throw ApiError.conflict('The customer request is no longer in a state that allows this job action');
    }

    await handle.run(
      `UPDATE public.service_requests
       SET status = ?,
           assigned_engineer_name = COALESCE(?, assigned_engineer_name),
           assigned_at = CASE WHEN ? = 'assigned' THEN ? ELSE assigned_at END,
           completed_at = CASE WHEN ? = 'completed' THEN ? ELSE completed_at END,
           updated_at = ?
       WHERE id = ? AND status = ?`,
      [
        toStatus,
        assignedEngineerName || null,
        toStatus,
        nowIso(),
        toStatus,
        nowIso(),
        nowIso(),
        request.id,
        request.status,
      ],
    );
    await handle.run(
      `INSERT INTO public.service_request_status_history
         (service_request_id, old_status, new_status, changed_by, remarks, changed_at)
       VALUES (?, ?, ?, NULL, ?, ?)`,
      [
        request.id,
        request.status,
        toStatus,
        note || 'Status updated from the partner workflow.',
        nowIso(),
      ],
    );
    return { id: request.id, status: toStatus };
  },
};

module.exports = ServiceRequestSyncModel;
