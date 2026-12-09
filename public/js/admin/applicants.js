let clubs = [];
let currentClub = null;
let currentTier = '';
let useRankedView = false;
let recommendedIds = new Set();

async function requireAuth() {
  const { authenticated } = await api('/api/admin/session');
  if (!authenticated) window.location.href = '/admin/index.html';
}

async function loadClubs() {
  clubs = await api('/api/clubs');
  const sel = document.getElementById('club-filter');
  sel.innerHTML = clubs.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  currentClub = clubs[0]?.id;
  if (currentClub) {
    const club = clubs.find((c) => c.id === currentClub);
    document.getElementById('formation-select').value = club.formation;
  }
}

async function loadApplicants() {
  if (!currentClub) return;

  if (useRankedView) {
    const data = await api(`/api/admin/applicants/ranked?club_id=${currentClub}`);
    renderWarnings(data.warnings);
    renderTable(data.applicants);
    return;
  }

  const params = new URLSearchParams({ club_id: currentClub });
  if (currentTier) params.set('choice_tier', currentTier);

  const data = await api(`/api/admin/applicants?${params}`);
  renderWarnings(data.warnings);
  renderTable(data.applicants);
}

function renderWarnings(warnings) {
  const el = document.getElementById('warnings');
  if (!warnings?.length) { el.innerHTML = ''; return; }
  el.innerHTML = warnings.map((w) => {
    const isCritical = w.startsWith('Critical');
    return `<div class="${isCritical ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'} px-3 py-2 rounded text-sm">${w}</div>`;
  }).join('');
}

function renderTable(applicants) {
  const tbody = document.getElementById('applicants-table');
  if (!applicants.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="px-4 py-8 text-center text-gray-500">No applicants</td></tr>';
    return;
  }

  tbody.innerHTML = applicants.map((a, i) => {
    const isRec = recommendedIds.has(a.application_id);
    return `
    <tr class="border-t hover:bg-gray-50 ${isRec ? 'bg-emerald-50' : ''}" data-app-id="${a.application_id}" data-player-id="${a.id}">
      <td class="px-4 py-3 font-mono">${a.position_rank || i + 1}</td>
      <td class="px-4 py-3 font-medium">${a.name}</td>
      <td class="px-4 py-3 font-mono text-xs">${a.registration_number}</td>
      <td class="px-4 py-3">${a.primary_position}</td>
      <td class="px-4 py-3">${a.choice_rank}</td>
      <td class="px-4 py-3 font-semibold">${a.total_score}</td>
      <td class="px-4 py-3">${statusBadge(a.app_status)}</td>
      <td class="px-4 py-3">
        ${a.app_status === 'invited' || a.app_status === 'accepted' ? `
          <div class="trial-form space-y-1" data-player-id="${a.id}">
            <input type="number" step="0.01" placeholder="100m sprint" class="trial-sprint w-24 border rounded px-1 text-xs" value="${a.sprint_100m || ''}">
            <input type="number" placeholder="Pass %" class="trial-pass w-20 border rounded px-1 text-xs" value="${a.passing_accuracy || ''}">
            <input type="number" placeholder="Shoot" class="trial-shoot w-20 border rounded px-1 text-xs" value="${a.shooting_power || ''}">
            <button class="save-trial text-xs text-blue-600 underline">Save</button>
          </div>
        ` : '<span class="text-gray-400 text-xs">—</span>'}
      </td>
      <td class="px-4 py-3 space-x-1">
        ${a.app_status === 'applied' ? `<button class="action-btn text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded" data-action="invited" data-id="${a.application_id}">Invite</button>` : ''}
        ${['applied', 'invited'].includes(a.app_status) ? `
          <button class="action-btn text-xs bg-green-100 text-green-700 px-2 py-1 rounded" data-action="accepted" data-id="${a.application_id}">Accept</button>
          <button class="action-btn text-xs bg-red-100 text-red-700 px-2 py-1 rounded" data-action="rejected" data-id="${a.application_id}">Reject</button>
        ` : ''}
      </td>
    </tr>
  `;
  }).join('');

  tbody.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/admin/applications/${btn.dataset.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: btn.dataset.action })
      });
      loadApplicants();
    });
  });

  tbody.querySelectorAll('.save-trial').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const form = btn.closest('.trial-form');
      const playerId = form.dataset.playerId;
      await api(`/api/admin/trials/${playerId}`, {
        method: 'PUT',
        body: JSON.stringify({
          sprint_100m: parseFloat(form.querySelector('.trial-sprint').value) || null,
          passing_accuracy: parseFloat(form.querySelector('.trial-pass').value) || null,
          shooting_power: parseFloat(form.querySelector('.trial-shoot').value) || null
        })
      });
      loadApplicants();
    });
  });
}

document.getElementById('club-filter').addEventListener('change', (e) => {
  currentClub = parseInt(e.target.value, 10);
  const club = clubs.find((c) => c.id === currentClub);
  document.getElementById('formation-select').value = club.formation;
  loadApplicants();
});

document.getElementById('formation-select').addEventListener('change', async (e) => {
  await api(`/api/admin/clubs/${currentClub}`, {
    method: 'PATCH',
    body: JSON.stringify({ formation: e.target.value })
  });
  loadApplicants();
});

document.querySelectorAll('.tier-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tier-btn').forEach((b) => {
      b.className = 'tier-btn bg-gray-200 px-3 py-2 rounded-lg text-sm';
    });
    btn.className = 'tier-btn bg-green-600 text-white px-3 py-2 rounded-lg text-sm';
    currentTier = btn.dataset.tier;
    useRankedView = false;
    recommendedIds = new Set();
    document.getElementById('auto-plan-panel').classList.add('hidden');
    loadApplicants();
  });
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  window.location.href = '/admin/index.html';
});

document.getElementById('auto-rank-btn').addEventListener('click', () => {
  useRankedView = true;
  recommendedIds = new Set();
  document.getElementById('auto-plan-panel').classList.add('hidden');
  loadApplicants();
});

document.getElementById('preview-auto-btn').addEventListener('click', async () => {
  const plan = await api(`/api/admin/auto-select/${currentClub}`);
  recommendedIds = new Set(plan.picks.map((p) => p.application_id));
  useRankedView = true;

  const panel = document.getElementById('auto-plan-panel');
  panel.classList.remove('hidden');
  document.getElementById('auto-plan-summary').textContent =
    `${plan.picks.length} players recommended for ${plan.club.name} (${plan.formation}) — fills formation quotas by score & choice priority.`;

  document.getElementById('auto-plan-list').innerHTML = plan.picks.length
    ? plan.picks.map((p, i) =>
      `<div class="flex justify-between gap-2 py-1 border-b border-purple-100">
        <span><strong>#${i + 1}</strong> ${p.name} <span class="text-gray-500">(${p.position})</span></span>
        <span class="text-gray-600">Score ${p.total_score} · Ch.${p.choice_rank}</span>
      </div>`
    ).join('')
    : '<p class="text-gray-500">No picks available — squad may be full.</p>';

  loadApplicants();
});

document.getElementById('auto-accept-btn').addEventListener('click', async () => {
  if (!confirm('Auto-accept top ranked players to fill squad slots?')) return;
  const result = await api(`/api/admin/auto-select/${currentClub}`, {
    method: 'POST',
    body: JSON.stringify({ clear_existing: false })
  });
  recommendedIds = new Set();
  document.getElementById('auto-plan-panel').classList.add('hidden');
  alert(`Accepted ${result.accepted.length} players.${result.failed.length ? ` ${result.failed.length} skipped.` : ''}`);
  loadApplicants();
});

async function init() {
  await requireAuth();
  await loadClubs();
  const config = await api('/api/admin/config');
  document.getElementById('deadline-display').textContent = formatDate(config.registration_deadline);
  loadApplicants();
}

init();
