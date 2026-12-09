let currentClub = null;
let clubs = [];

async function requireAuth() {
  const { authenticated } = await api('/api/admin/session');
  if (!authenticated) window.location.href = '/admin/index.html';
}

async function loadPitch() {
  if (!currentClub) return;
  const data = await api(`/api/admin/roster/${currentClub}`);
  const container = document.getElementById('pitch-area');

  buildPitchHTML(container, {
    starters: data.starters,
    subs: data.subs,
    standby: data.standby
  }, data.pitch_slots, true);

  initPitchDragDrop(container, currentClub, async (slots) => {
    await api(`/api/admin/roster/${currentClub}/slots`, {
      method: 'PATCH',
      body: JSON.stringify({ slots })
    });
    const status = document.getElementById('save-status');
    status.classList.remove('hidden');
    setTimeout(() => status.classList.add('hidden'), 2000);
  });
}

document.getElementById('formation-select').addEventListener('change', async (e) => {
  await api(`/api/admin/clubs/${currentClub}`, {
    method: 'PATCH',
    body: JSON.stringify({ formation: e.target.value })
  });
  const club = clubs.find((c) => c.id === currentClub);
  if (club) club.formation = e.target.value;
  loadPitch();
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  window.location.href = '/admin/index.html';
});

async function init() {
  await requireAuth();
  clubs = await api('/api/clubs');
  const sel = document.getElementById('club-filter');
  sel.innerHTML = clubs.map((c) => `<option value="${c.id}">${c.name} (${c.formation})</option>`).join('');
  currentClub = clubs[0]?.id;
  if (currentClub) {
    document.getElementById('formation-select').value = clubs[0].formation;
  }

  sel.addEventListener('change', (e) => {
    currentClub = parseInt(e.target.value, 10);
    const club = clubs.find((c) => c.id === currentClub);
    document.getElementById('formation-select').value = club?.formation || '4-3-3';
    loadPitch();
  });

  loadPitch();
}

init();
