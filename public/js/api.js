async function request(method, path, body) {
  const opts = {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" }
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // Authentication (work-email sign-in)
  authDirectory: () => request("GET", "/api/auth/directory"),
  authMe: () => request("GET", "/api/auth/me"),
  login: email => request("POST", "/api/auth/login", { email }),
  logout: () => request("POST", "/api/auth/logout", {}),

  bootstrap: () => request("GET", "/api/bootstrap"),
  switchPersona: personaId => request("POST", "/api/auth/persona", { personaId }),
  reassignAm: (clientId, amName) => request("PATCH", `/api/clients/${encodeURIComponent(clientId)}/am`, { amName }),

  // Sheet DB mutations
  addCandidate: payload => request("POST", "/api/db/candidates", payload),
  deployCandidate: payload => request("POST", "/api/db/deploy", payload),
  exportCsvUrl: table => `/api/db/${encodeURIComponent(table)}/export.csv`,

  // Performance (Light 3-state tasks + rollover, Qapita standards + data dump)
  addActionItem: payload => request("POST", "/api/action-items", payload),
  updateActionItem: (id, payload) => request("PATCH", `/api/action-items/${encodeURIComponent(id)}`, payload),
  rolloverTasks: targetDate => request("POST", "/api/action-items/rollover", { targetDate }),
  updateQapitaStandards: standards => request("PATCH", "/api/qapita/standards", { standards }),
  dumpQapitaMetrics: payload => request("POST", "/api/qapita/dump", payload),
  updateMetrics: (candidateId, payload) => request("PATCH", `/api/metrics/${encodeURIComponent(candidateId)}`, payload),

  // Leave
  applyLeave: payload => request("POST", "/api/leaves", payload),
  markManagerChecked: id => request("PATCH", `/api/leaves/${encodeURIComponent(id)}/manager-check`, {}),
  decideLeave: (id, status) => request("PATCH", `/api/leaves/${encodeURIComponent(id)}/decision`, { status }),

  // Tickets & Direct Removal Authority
  createTicket: payload => request("POST", "/api/tickets", payload),
  removeReplace: (candidateId, payload) => request("POST", `/api/candidates/${encodeURIComponent(candidateId)}/remove-replace`, payload),
  executeRemove: (candidateId, payload) => request("POST", `/api/candidates/${encodeURIComponent(candidateId)}/execute-remove`, payload),
  replyTicket: (id, message) => request("POST", `/api/tickets/${encodeURIComponent(id)}/reply`, { message }),
  forwardTicket: (id, to, note) => request("PATCH", `/api/tickets/${encodeURIComponent(id)}/forward`, { to, note }),
  resolveTicket: id => request("PATCH", `/api/tickets/${encodeURIComponent(id)}/resolve`, {}),

  // Full-Fledged AntBox People HRMS Connector (https://people.theantbox.com/)
  clockAttendance: payload => request("POST", "/api/attendance/clock", payload || {}),
  simulateHrmsWebhook: candidateId => request("POST", "/api/integrations/hrms/webhook", { candidateId }),
  getHrmsConfig: () => request("GET", "/api/integrations/hrms/config"),
  saveHrmsConfig: payload => request("PATCH", "/api/integrations/hrms/config", payload),
  probeHrms: () => request("POST", "/api/integrations/hrms/probe", {}),
  pullHrms: () => request("POST", "/api/integrations/hrms/pull", {}),
  flushHrmsOutbox: () => request("POST", "/api/integrations/hrms/flush-outbox", {}),
  importHrmsBulk: payload => request("POST", "/api/integrations/hrms/import", payload),
  syncQapitaSheet: () => request("POST", "/api/integrations/sheets/sync", {}),
  syncWorkPhotos: () => request("POST", "/api/photos/sync", {}),
  updateProfilePhoto: payload => request("PATCH", "/api/people/photo", payload),
  resetDemoDb: () => request("POST", "/api/integrations/reset-demo", {})
};
