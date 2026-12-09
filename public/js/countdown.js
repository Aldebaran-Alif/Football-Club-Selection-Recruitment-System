let countdownInterval = null;

async function initCountdown(elementId, onLock) {
  const el = document.getElementById(elementId);
  if (!el) return;

  async function tick() {
    try {
      const config = await api('/api/config');
      const deadline = new Date(config.registration_deadline);
      const now = new Date(config.server_time || Date.now());
      const diff = deadline - now;

      if (config.is_locked || diff <= 0) {
        el.innerHTML = '<span class="text-red-400 font-bold">REGISTRATION CLOSED</span>';
        el.classList.add('locked');
        if (onLock) onLock(true);
        return;
      }

      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);

      el.innerHTML = `
        <span class="countdown-digit">${String(days).padStart(2, '0')}</span>d
        <span class="countdown-digit">${String(hours).padStart(2, '0')}</span>h
        <span class="countdown-digit">${String(mins).padStart(2, '0')}</span>m
        <span class="countdown-digit">${String(secs).padStart(2, '0')}</span>s
      `;
      if (onLock) onLock(false);
    } catch {
      el.textContent = 'Unable to load countdown';
    }
  }

  await tick();
  if (countdownInterval) clearInterval(countdownInterval);
  countdownInterval = setInterval(tick, 1000);
}

function disableFormOnLock(formId) {
  initCountdown('countdown', (locked) => {
    const form = document.getElementById(formId);
    if (!form) return;
    form.querySelectorAll('input, select, button[type=submit]').forEach((el) => {
      el.disabled = locked;
    });
    const notice = document.getElementById('lock-notice');
    if (notice) notice.classList.toggle('hidden', !locked);
  });
}
