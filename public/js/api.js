const API_BASE = '';

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function statusBadge(status) {
  const colors = {
    applied: 'bg-gray-200 text-gray-800',
    invited: 'bg-blue-100 text-blue-800',
    accepted: 'bg-green-100 text-green-800',
    standby: 'bg-yellow-100 text-yellow-800',
    rejected: 'bg-red-100 text-red-800',
    revoked: 'bg-red-100 text-red-800'
  };
  const cls = colors[status] || 'bg-gray-100 text-gray-600';
  return `<span class="px-2 py-1 rounded-full text-xs font-medium ${cls}">${status}</span>`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString();
}
