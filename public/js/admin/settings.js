let clubs = [];

async function requireAuth() {
  const { authenticated } = await api('/api/admin/session');
  if (!authenticated) window.location.href = '/admin/index.html';
}

async function loadConfig() {
  const config = await api('/api/admin/config');
  document.getElementById('lock-status').textContent = config.is_locked ? '🔒 Locked' : '🔓 Open';
  document.getElementById('lock-status').className = config.is_locked ? 'font-semibold mt-1 text-red-600' : 'font-semibold mt-1 text-green-600';
  document.getElementById('publish-status').textContent = config.roster_published ? '📢 Published' : 'Hidden';
  document.getElementById('publish-status').className = config.roster_published ? 'font-semibold mt-1 text-blue-600' : 'font-semibold mt-1 text-gray-500';
  document.getElementById('deadline-display').textContent = formatDate(config.registration_deadline);

  const d = new Date(config.registration_deadline);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  document.getElementById('deadline-input').value = local.toISOString().slice(0, 16);
}

function loadClubForm(clubId) {
  const club = clubs.find((c) => c.id === clubId);
  if (!club) return;
  document.getElementById('club-name').value = club.name;
  document.getElementById('club-formation').value = club.formation;
  document.getElementById('club-max-squad').value = club.max_squad;
}

document.getElementById('unlock-btn').addEventListener('click', async () => {
  await api('/api/admin/config', { method: 'PATCH', body: JSON.stringify({ unlock: true }) });
  loadConfig();
  alert('Registration unlocked. Deadline extended by 7 days.');
});

document.getElementById('lock-btn').addEventListener('click', async () => {
  if (!confirm('Lock registration? Players cannot register or edit profiles.')) return;
  await api('/api/admin/config', { method: 'PATCH', body: JSON.stringify({ lock: true }) });
  loadConfig();
});

document.getElementById('publish-btn').addEventListener('click', async () => {
  await api('/api/admin/config', { method: 'PATCH', body: JSON.stringify({ publish_rosters: true }) });
  loadConfig();
  alert('Rosters are now publicly visible.');
});

document.getElementById('unpublish-btn').addEventListener('click', async () => {
  await api('/api/admin/config', { method: 'PATCH', body: JSON.stringify({ unpublish_rosters: true }) });
  loadConfig();
});

document.getElementById('set-deadline-btn').addEventListener('click', async () => {
  const val = document.getElementById('deadline-input').value;
  if (!val) return;
  const iso = new Date(val).toISOString();
  await api('/api/admin/config', { method: 'PATCH', body: JSON.stringify({ registration_deadline: iso }) });
  loadConfig();
});

document.getElementById('club-select').addEventListener('change', (e) => {
  loadClubForm(parseInt(e.target.value, 10));
});

document.getElementById('save-club-btn').addEventListener('click', async () => {
  const clubId = parseInt(document.getElementById('club-select').value, 10);
  const result = await api(`/api/admin/clubs/${clubId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      name: document.getElementById('club-name').value,
      formation: document.getElementById('club-formation').value,
      max_squad: parseInt(document.getElementById('club-max-squad').value, 10)
    })
  });
  const idx = clubs.findIndex((c) => c.id === clubId);
  if (idx >= 0) clubs[idx] = result.club;
  const msg = document.getElementById('club-save-msg');
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 2000);
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  window.location.href = '/admin/index.html';
});

async function init() {
  await requireAuth();
  clubs = await api('/api/clubs');
  const sel = document.getElementById('club-select');
  sel.innerHTML = clubs.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  if (clubs[0]) loadClubForm(clubs[0].id);
  loadConfig();
}

init();
