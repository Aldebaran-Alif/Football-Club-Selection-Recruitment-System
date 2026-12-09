let currentClub = null;

async function requireAuth() {
  const { authenticated } = await api('/api/admin/session');
  if (!authenticated) window.location.href = '/admin/index.html';
}

async function loadRoster() {
  if (!currentClub) return;
  const data = await api(`/api/admin/roster/${currentClub}`);

  const warningsEl = document.getElementById('warnings');
  warningsEl.innerHTML = (data.warnings || []).map((w) => {
    const isCritical = w.startsWith('Critical');
    return `<div class="${isCritical ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'} px-3 py-2 rounded text-sm">${w}</div>`;
  }).join('');

  const active = [...(data.starters || []), ...(data.subs || [])];
  document.getElementById('active-roster').innerHTML = active.length === 0
    ? '<p class="text-gray-500">No players accepted yet. Accept players from the Applicants page.</p>'
    : `<table class="w-full text-sm"><thead><tr class="text-left text-gray-500 border-b">
        <th class="py-2 w-12">#</th><th class="py-2">Name</th><th>Position</th><th>Role</th><th></th>
      </tr></thead><tbody>
        ${active.map((p) => `
          <tr class="border-b">
            <td class="py-2 font-bold text-green-700">${p.jersey_number ?? '—'}</td>
            <td class="py-2 font-medium">${p.name}</td>
            <td>${p.primary_position}</td>
            <td>${statusBadge(p.role)}</td>
            <td><button class="remove-btn text-xs text-red-600 underline" data-id="${p.id}">Remove</button></td>
          </tr>
        `).join('')}
      </tbody></table>`;

  document.getElementById('standby-roster').innerHTML = (data.standby || []).length === 0
    ? '<p class="text-gray-500">No standby players. Click "Generate Standby List" to auto-assign ranks 17–20.</p>'
    : `<div class="standby-list">
        ${data.standby.map((p) => `
          <div class="standby-card">
            <strong>#${p.jersey_number ?? '?'}</strong> ${p.name}<br>
            <span class="text-gray-600">${p.primary_position}</span>
          </div>
        `).join('')}
      </div>`;

  document.querySelectorAll('.remove-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Remove player? Standby will auto-promote if available.')) return;
      await api(`/api/admin/roster/${currentClub}/players/${btn.dataset.id}`, { method: 'DELETE' });
      loadRoster();
    });
  });
}

document.getElementById('generate-standby').addEventListener('click', async () => {
  await api(`/api/admin/standby/${currentClub}`, { method: 'POST' });
  loadRoster();
});

async function runAutoAccept(clearExisting) {
  const msg = clearExisting
    ? 'Clear current roster and rebuild squad from auto-ranking?'
    : 'Auto-accept top ranked players to fill empty squad slots?';
  if (!confirm(msg)) return;

  const result = await api(`/api/admin/auto-select/${currentClub}`, {
    method: 'POST',
    body: JSON.stringify({ clear_existing: clearExisting })
  });
  alert(`Accepted ${result.accepted.length} players.${result.failed.length ? ` ${result.failed.length} skipped.` : ''}`);
  loadRoster();
}

document.getElementById('auto-accept-btn').addEventListener('click', () => runAutoAccept(false));
document.getElementById('clear-auto-accept-btn').addEventListener('click', () => runAutoAccept(true));

document.getElementById('logout-btn').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  window.location.href = '/admin/index.html';
});

async function init() {
  await requireAuth();
  const clubs = await api('/api/clubs');
  const sel = document.getElementById('club-filter');
  sel.innerHTML = clubs.map((c) => `<option value="${c.id}">${c.name} (${c.formation})</option>`).join('');
  currentClub = clubs[0]?.id;

  sel.addEventListener('change', (e) => {
    currentClub = parseInt(e.target.value, 10);
    loadRoster();
  });

  loadRoster();
}

init();
