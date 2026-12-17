// 资源预约实时事件中心：按项目维护 SSE 订阅者，只广播失效信号，不携带敏感业务数据。
const projectClients = new Map();
let eventSeq = 0;

export function subscribeBookingProject(projectId, res) {
  const id = Number(projectId);
  if (!Number.isInteger(id) || id <= 0) return () => {};
  let set = projectClients.get(id);
  if (!set) {
    set = new Set();
    projectClients.set(id, set);
  }
  set.add(res);
  return () => {
    const current = projectClients.get(id);
    if (!current) return;
    current.delete(res);
    if (!current.size) projectClients.delete(id);
  };
}

export function publishBookingProject(projectId, reason, resourceIds = [], extra = {}) {
  const id = Number(projectId);
  if (!Number.isInteger(id) || id <= 0) return 0;
  const set = projectClients.get(id);
  if (!set || !set.size) return 0;
  const payload = {
    id: ++eventSeq,
    project_id: id,
    reason: String(reason || 'changed'),
    resource_ids: [...new Set((resourceIds || []).map(Number).filter((x) => Number.isInteger(x) && x > 0))],
    at: new Date().toISOString(),
    ...extra,
  };
  const frame = `id: ${payload.id}\nevent: booking\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of [...set]) {
    try {
      res.write(frame);
    } catch {
      set.delete(res);
    }
  }
  if (!set.size) projectClients.delete(id);
  return set.size;
}

export function bookingProjectSubscriberCount(projectId) {
  return projectClients.get(Number(projectId))?.size || 0;
}
