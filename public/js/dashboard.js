async function lookup(regNumber) {
  const errEl = document.getElementById('lookup-error');
  const content = document.getElementById('dashboard-content');
  errEl.classList.add('hidden');

  try {
    const player = await api(`/api/players/${encodeURIComponent(regNumber)}`);
    const rankings = await api(`/api/players/${encodeURIComponent(regNumber)}/rankings`);

    document.getElementById('profile-info').innerHTML = `
      <div><span class="text-gray-500">Registration #</span><br><strong class="font-mono">${player.registration_number}</strong></div>
      <div><span class="text-gray-500">Name</span><br><strong>${player.name}</strong></div>
      <div><span class="text-gray-500">Height / Weight</span><br><strong>${player.height} cm / ${player.weight} kg</strong></div>
      <div><span class="text-gray-500">Speed / Stamina</span><br><strong>${player.speed} / ${player.stamina}</strong></div>
      <div><span class="text-gray-500">Primary Position</span><br><strong>${player.primary_position}</strong></div>
      <div><span class="text-gray-500">Secondary Position</span><br><strong>${player.secondary_position || '—'}</strong></div>
      <div><span class="text-gray-500">Status</span><br>${statusBadge(player.status)}</div>
    `;

    document.getElementById('applications-info').innerHTML = `
      <table class="w-full text-sm">
        <thead><tr class="border-b text-left text-gray-500">
          <th class="py-2">Choice</th><th>Club</th><th>Status</th>
        </tr></thead>
        <tbody>
          ${player.applications.map((a) => `
            <tr class="border-b">
              <td class="py-2">Choice ${a.choice_rank}</td>
              <td>${a.club_name}</td>
              <td>${statusBadge(a.status)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    document.getElementById('rankings-info').innerHTML = rankings.rankings.length === 0
      ? '<p class="text-gray-500">No active applications.</p>'
      : `<div class="grid md:grid-cols-${Math.min(rankings.rankings.length, 3)} gap-4">
          ${rankings.rankings.map((r) => `
            <div class="border rounded-lg p-4 ${r.application_status === 'revoked' ? 'opacity-50' : ''}">
              <h3 class="font-semibold">${r.club_name}</h3>
              <p class="text-xs text-gray-500">Choice ${r.choice_rank} · ${r.position}</p>
              ${r.position_rank
                ? `<p class="text-3xl font-bold text-green-600 mt-2">#${r.position_rank}</p>
                   <p class="text-sm text-gray-500">of ${r.total_in_position} ${r.position} applicants</p>
                   <p class="text-xs text-gray-400 mt-1">Score: ${r.total_score}</p>`
                : '<p class="text-gray-400 mt-2">Not ranked</p>'}
              <div class="mt-2">${statusBadge(r.application_status)}</div>
            </div>
          `).join('')}
        </div>`;

    content.classList.remove('hidden');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
    content.classList.add('hidden');
  }
}

document.getElementById('lookup-btn').addEventListener('click', () => {
  const reg = document.getElementById('reg-input').value.trim();
  if (reg) lookup(reg);
});

document.getElementById('reg-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const reg = e.target.value.trim();
    if (reg) lookup(reg);
  }
});

const params = new URLSearchParams(window.location.search);
if (params.get('reg')) {
  document.getElementById('reg-input').value = params.get('reg');
  lookup(params.get('reg'));
}
