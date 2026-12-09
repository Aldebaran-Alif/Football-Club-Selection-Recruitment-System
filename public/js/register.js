const POSITIONS = ['GK', 'DEF', 'MID', 'FWD', 'CB', 'LB', 'RB', 'CM', 'CDM', 'CAM', 'LM', 'RM', 'ST', 'CF', 'LW', 'RW'];

async function init() {
  const primary = document.getElementById('primary-pos');
  const secondary = document.getElementById('secondary-pos');

  POSITIONS.forEach((p) => {
    primary.innerHTML += `<option value="${p}">${p}</option>`;
    secondary.innerHTML += `<option value="${p}">${p}</option>`;
  });

  const clubs = await api('/api/clubs');
  document.querySelectorAll('.club-select').forEach((sel) => {
    const isRequired = sel.name === 'choice1';
    if (!isRequired) sel.innerHTML = '<option value="">None</option>';
    clubs.forEach((c) => {
      sel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
  });

  disableFormOnLock('register-form');

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const errEl = document.getElementById('form-error');
    errEl.classList.add('hidden');

    const choices = [form.choice1.value, form.choice2.value, form.choice3.value].filter(Boolean);
    const unique = [...new Set(choices)];
    if (unique.length !== choices.length) {
      errEl.textContent = 'Club choices must be different.';
      errEl.classList.remove('hidden');
      return;
    }

    const body = {
      name: form.name.value,
      height: parseFloat(form.height.value),
      weight: parseFloat(form.weight.value),
      speed: parseFloat(form.speed.value),
      stamina: parseFloat(form.stamina.value),
      primary_position: form.primary_position.value,
      secondary_position: form.secondary_position.value || null,
      club_choices: choices.map((c) => parseInt(c, 10))
    };

    try {
      const result = await api('/api/players', { method: 'POST', body: JSON.stringify(body) });
      document.getElementById('reg-number').textContent = result.registration_number;
      document.getElementById('success-panel').classList.remove('hidden');
      form.classList.add('hidden');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });
}

init();
