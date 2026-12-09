function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function playerCardHTML(player, compact = false) {
  const num = player.jersey_number;
  if (compact) {
    return `${num != null ? `<span class="jersey-badge">${num}</span>` : ''}<span class="player-name">${escapeHtml(player.name)}</span><span class="player-pos">${player.primary_position}</span>`;
  }
  return `${num != null ? `<span class="jersey-badge">${num}</span>` : ''}<span class="player-name">${escapeHtml(player.name)}</span><span class="player-pos">${player.primary_position}</span>`;
}

function buildRosterListHTML(roster) {
  const all = [
    ...(roster.starters || []).map((p) => ({ ...p, roleLabel: 'Starter' })),
    ...(roster.subs || []).map((p) => ({ ...p, roleLabel: 'Substitute' })),
    ...(roster.standby || []).map((p) => ({ ...p, roleLabel: 'Standby' }))
  ].sort((a, b) => (a.jersey_number || 99) - (b.jersey_number || 99));

  if (!all.length) return '';

  let html = '<div class="roster-list mt-8"><h3 class="text-lg font-bold text-white mb-4">Squad List</h3>';
  html += '<div class="roster-list-table overflow-x-auto rounded-xl border border-gray-700">';
  html += '<table class="w-full text-sm"><thead class="bg-gray-800 text-gray-300">';
  html += '<tr><th class="px-4 py-3 text-left w-16">#</th><th class="px-4 py-3 text-left">Name</th><th class="px-4 py-3 text-left">Position</th><th class="px-4 py-3 text-left">Role</th></tr>';
  html += '</thead><tbody>';

  for (const p of all) {
    html += `<tr class="border-t border-gray-700 hover:bg-gray-800/50">
      <td class="px-4 py-3 font-bold text-green-400 text-lg">${p.jersey_number ?? '—'}</td>
      <td class="px-4 py-3 font-medium text-white">${escapeHtml(p.name)}</td>
      <td class="px-4 py-3 text-gray-300">${p.primary_position}</td>
      <td class="px-4 py-3 text-gray-400">${p.roleLabel}</td>
    </tr>`;
  }

  html += '</tbody></table></div></div>';
  return html;
}

function buildPitchHTML(container, roster, pitchSlots, editable = false) {
  const starters = roster.starters || [];
  const subs = roster.subs || [];

  const slotMap = {};
  starters.forEach((p) => {
    if (p.pitch_slot != null) slotMap[p.pitch_slot] = p;
  });

  const unassignedStarters = starters.filter((p) => p.pitch_slot == null);
  let unassignedIdx = 0;
  const autoFill = !editable;

  const rows = {};
  pitchSlots.forEach((slot) => {
    if (!rows[slot.row]) rows[slot.row] = [];
    rows[slot.row].push(slot);
  });

  const useAbsolute = pitchSlots.length > 0 && pitchSlots[0].top != null;

  let html = '';

  if (editable) {
    const placedOnPitch = new Set(Object.values(slotMap).map((p) => p.id));
    const placedOnBench = new Set(subs.filter((p) => p.pitch_slot != null).map((p) => p.id));
    const poolPlayers = [...starters, ...subs].filter((p) => !placedOnPitch.has(p.id) && !placedOnBench.has(p.id));

    if (poolPlayers.length > 0) {
      html += '<div class="reserves-pool mb-4 p-3 bg-gray-200 rounded-lg"><h3 class="text-sm font-semibold text-gray-700 mb-2">Squad Pool — drag onto pitch or bench</h3>';
      html += '<div class="flex flex-wrap gap-2" id="reserves-pool">';
      for (const p of poolPlayers) {
        html += `<div class="reserve-card bg-white border-2 border-gray-300 rounded-lg px-3 py-2 text-xs cursor-grab" data-draggable="true" data-player-id="${p.id}">`;
        html += `<strong>${escapeHtml(p.name)}</strong><br><span class="text-gray-500">${p.primary_position}</span></div>`;
      }
      html += '</div></div>';
    }
  }

  html += '<div class="pitch-container"><div class="pitch-stripes"></div><div class="pitch-half-line"></div>';
  html += '<div class="pitch-penalty-top"></div><div class="pitch-penalty-bottom"></div>';
  html += `<div class="pitch-slots${useAbsolute ? ' pitch-slots-abs' : ''}">`;

  if (useAbsolute) {
    for (const slot of pitchSlots) {
      let player = slotMap[slot.slot];
      if (!player && autoFill && unassignedIdx < unassignedStarters.length) {
        player = unassignedStarters[unassignedIdx++];
      }

      const filled = !!player;
      const dragAttr = editable && filled ? ' data-draggable="true"' : '';
      const playerAttr = player ? ` data-player-id="${player.id}"` : '';
      const posLabel = slot.label || slot.position;
      const posGroup = slot.group || slot.position;

      html += `<div class="pitch-slot ${filled ? 'filled' : ''}" style="top:${slot.top}%;left:${slot.left}%" data-slot="${slot.slot}" data-position="${posGroup}" data-label="${posLabel}"${dragAttr}${playerAttr}>`;
      if (player) {
        html += playerCardHTML(player, true);
      } else {
        html += `<span class="slot-label">${posLabel}</span>`;
      }
      html += '</div>';
    }
  } else {
  const rowKeys = Object.keys(rows).sort((a, b) => a - b);
  for (const rowKey of rowKeys) {
    html += '<div class="pitch-row">';
    for (const slot of rows[rowKey]) {
      let player = slotMap[slot.slot];
      if (!player && autoFill && unassignedIdx < unassignedStarters.length) {
        player = unassignedStarters[unassignedIdx++];
      }

      const filled = !!player;
      const dragAttr = editable && filled ? ' data-draggable="true"' : '';
      const playerAttr = player ? ` data-player-id="${player.id}"` : '';

      html += `<div class="pitch-slot ${filled ? 'filled' : ''}" data-slot="${slot.slot}" data-position="${slot.position}"${dragAttr}${playerAttr}>`;
      if (player) {
        html += playerCardHTML(player, true);
      } else {
        html += `<span class="player-pos">${slot.position}</span>`;
      }
      html += '</div>';
    }
    html += '</div>';
  }
  }

  html += '</div></div>';

  html += '<div class="bench-area"><h3 class="text-white text-sm font-semibold mb-2 text-center">Substitutes</h3>';
  html += '<div class="bench-slots" id="bench-slots">';
  const benchMap = {};
  subs.forEach((p) => {
    if (p.pitch_slot != null && p.pitch_slot < 5) benchMap[p.pitch_slot] = p;
  });
  let unassignedSubIdx = 0;
  const unassignedSubs = subs.filter((p) => p.pitch_slot == null);

  for (let i = 0; i < 5; i++) {
    let sub = benchMap[i];
    if (!sub && autoFill && unassignedSubIdx < unassignedSubs.length) {
      sub = unassignedSubs[unassignedSubIdx++];
    }
    const filled = !!sub;
    const dragAttr = editable && filled ? ' data-draggable="true"' : '';
    html += `<div class="bench-slot ${filled ? 'filled' : ''}" data-bench="${i}"${dragAttr}${sub ? ` data-player-id="${sub.id}"` : ''}>`;
    if (sub) {
      html += playerCardHTML(sub, true);
    } else {
      html += '<span class="player-pos">SUB</span>';
    }
    html += '</div>';
  }
  html += '</div></div>';

  if (roster.standby && roster.standby.length > 0) {
    html += '<div class="mt-4"><h3 class="text-gray-700 text-sm font-semibold mb-2">Standby List</h3>';
    html += '<div class="standby-list">';
    for (const s of roster.standby) {
      const num = s.jersey_number != null ? `#${s.jersey_number} ` : '';
      html += `<div class="standby-card"><strong>${num}${escapeHtml(s.name)}</strong><br>${s.primary_position}</div>`;
    }
    html += '</div></div>';
  }

  container.innerHTML = html;

  if (!editable) {
    container.insertAdjacentHTML('beforeend', buildRosterListHTML(roster));
  }
}

function initPitchDragDrop(container, clubId, onSave) {
  let draggedEl = null;
  let draggedFromPool = false;

  function bindDraggables() {
    container.querySelectorAll('[data-draggable="true"]').forEach((el) => {
      if (el.dataset.bound) return;
      el.dataset.bound = '1';
      el.setAttribute('draggable', 'true');
      el.classList.add('player-card-draggable');

      el.addEventListener('dragstart', (e) => {
        draggedEl = el;
        draggedFromPool = el.classList.contains('reserve-card');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', el.dataset.playerId || '');
        setTimeout(() => el.classList.add('opacity-50'), 0);
      });

      el.addEventListener('dragend', () => {
        el.classList.remove('opacity-50');
        draggedEl = null;
        draggedFromPool = false;
      });
    });
  }

  function bindDropZones() {
    container.querySelectorAll('.pitch-slot, .bench-slot').forEach((zone) => {
      if (zone.dataset.dropBound) return;
      zone.dataset.dropBound = '1';

      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        zone.classList.add('ring-2', 'ring-yellow-400');
      });

      zone.addEventListener('dragleave', () => {
        zone.classList.remove('ring-2', 'ring-yellow-400');
      });

      zone.addEventListener('drop', async (e) => {
        e.preventDefault();
        zone.classList.remove('ring-2', 'ring-yellow-400');
        if (!draggedEl || draggedEl === zone) return;

        const targetContent = zone.innerHTML;
        const targetPlayerId = zone.dataset.playerId;
        const isPitch = zone.classList.contains('pitch-slot');
        const posLabel = isPitch ? zone.dataset.position : 'SUB';

        zone.innerHTML = draggedEl.querySelector('.player-name')
          ? draggedEl.innerHTML
          : `<span class="player-name">${draggedEl.querySelector('strong')?.textContent || ''}</span><span class="player-pos">${draggedEl.querySelector('.text-gray-500')?.textContent || draggedEl.querySelector('.player-pos')?.textContent || ''}</span>`;
        zone.dataset.playerId = draggedEl.dataset.playerId;
        zone.classList.add('filled');

        if (draggedFromPool) {
          draggedEl.remove();
        } else if (draggedEl.classList.contains('pitch-slot') || draggedEl.classList.contains('bench-slot')) {
          if (targetPlayerId) {
            draggedEl.innerHTML = targetContent;
            draggedEl.dataset.playerId = targetPlayerId;
            draggedEl.classList.add('filled');
          } else {
            draggedEl.innerHTML = `<span class="slot-label">${draggedEl.dataset.label || draggedEl.dataset.position || 'SUB'}</span>`;
            delete draggedEl.dataset.playerId;
            draggedEl.classList.remove('filled');
          }
        }

        await savePitchLayout(container, clubId, onSave);
        bindDraggables();
      });
    });

    const pool = container.querySelector('#reserves-pool');
    if (pool && !pool.dataset.dropBound) {
      pool.dataset.dropBound = '1';
      pool.addEventListener('dragover', (e) => e.preventDefault());
      pool.addEventListener('drop', async (e) => {
        e.preventDefault();
        if (!draggedEl || draggedFromPool) return;
        if (!draggedEl.dataset.playerId) return;

        const name = draggedEl.querySelector('.player-name')?.textContent;
        const pos = draggedEl.querySelector('.player-pos')?.textContent;
        const card = document.createElement('div');
        card.className = 'reserve-card bg-white border-2 border-gray-300 rounded-lg px-3 py-2 text-xs cursor-grab';
        card.dataset.draggable = 'true';
        card.dataset.playerId = draggedEl.dataset.playerId;
        card.innerHTML = `<strong>${name}</strong><br><span class="text-gray-500">${pos}</span>`;
        pool.appendChild(card);

        draggedEl.innerHTML = `<span class="slot-label">${draggedEl.dataset.label || draggedEl.dataset.position || 'SUB'}</span>`;
        delete draggedEl.dataset.playerId;
        draggedEl.classList.remove('filled');

        await savePitchLayout(container, clubId, onSave);
        bindDraggables();
      });
    }
  }

  bindDraggables();
  bindDropZones();
}

async function savePitchLayout(container, clubId, onSave) {
  const slots = [];
  container.querySelectorAll('.pitch-slot[data-player-id]').forEach((el) => {
    slots.push({
      player_id: parseInt(el.dataset.playerId, 10),
      pitch_slot: parseInt(el.dataset.slot, 10),
      role: 'starter'
    });
  });

  container.querySelectorAll('.bench-slot[data-player-id]').forEach((el) => {
    slots.push({
      player_id: parseInt(el.dataset.playerId, 10),
      pitch_slot: parseInt(el.dataset.bench, 10),
      role: 'sub'
    });
  });

  if (onSave) await onSave(slots);
  else await api(`/api/admin/roster/${clubId}/slots`, { method: 'PATCH', body: JSON.stringify({ slots }) });
}
