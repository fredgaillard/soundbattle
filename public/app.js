/* ===================================================
   SoundBattle — Main Application Logic
   =================================================== */

const socket = io();
const synth   = new Synthesizer();

let myId    = null;
const users = {};
let gameMap = null;
let myAvatarData = null;

/* ---- DOM References ---- */
const loginScreen   = document.getElementById('login-screen');
const usernameInput = document.getElementById('username-input');
const avatarUpload  = document.getElementById('avatar-upload');
const avatarPreview = document.getElementById('avatar-preview');
const joinBtn       = document.getElementById('join-btn');

const gameScreen    = document.getElementById('game-screen');
const gameMapCanvas = document.getElementById('game-map');
const usersList     = document.getElementById('users-list');
const targetSelect  = document.getElementById('target-select');
const attackBtn     = document.getElementById('attack-btn');
const previewBtn    = document.getElementById('preview-btn');
const notifications = document.getElementById('notifications');
const playerNameHud = document.getElementById('player-name-hud');
const statOnline    = document.getElementById('stat-online');

/* Synth DOM */
const waveBtns       = document.querySelectorAll('.wave-btn');
const freqSlider     = document.getElementById('freq-slider');
const freqDisplay    = document.getElementById('freq-display');
const detuneSlider   = document.getElementById('detune-slider');
const detuneDisplay  = document.getElementById('detune-display');
const attackSlider   = document.getElementById('attack-slider');
const decaySlider    = document.getElementById('decay-slider');
const sustainSlider  = document.getElementById('sustain-slider');
const releaseSlider  = document.getElementById('release-slider');
const filterType     = document.getElementById('filter-type');
const filterFreq     = document.getElementById('filter-freq');
const filterQ        = document.getElementById('filter-q');
const distSlider     = document.getElementById('dist-slider');
const distVis        = document.getElementById('dist-visualizer');
const lfoRate        = document.getElementById('lfo-rate');
const lfoDepth       = document.getElementById('lfo-depth');
const volSlider      = document.getElementById('vol-slider');
const durSlider      = document.getElementById('dur-slider');
const oscilloscope   = document.getElementById('oscilloscope');

/* ===================================================
   AVATAR PIXELATION
   =================================================== */
function pixelateImage(src, pixelSize = 14, outputSize = 28) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const tiny = document.createElement('canvas');
      tiny.width  = pixelSize;
      tiny.height = pixelSize;
      const tCtx = tiny.getContext('2d');
      tCtx.imageSmoothingEnabled = true;
      tCtx.drawImage(img, 0, 0, pixelSize, pixelSize);

      const out = document.createElement('canvas');
      out.width  = outputSize;
      out.height = outputSize;
      const oCtx = out.getContext('2d');
      oCtx.imageSmoothingEnabled = false;
      oCtx.drawImage(tiny, 0, 0, outputSize, outputSize);

      resolve(out.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/* ===================================================
   AVATAR UPLOAD
   =================================================== */
avatarUpload.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const pixelated = await pixelateImage(ev.target.result);
    myAvatarData = pixelated;

    // Update preview
    avatarPreview.innerHTML = '';
    const img = document.createElement('img');
    img.src = pixelated;
    avatarPreview.appendChild(img);

    // Update server if already connected
    if (myId) {
      socket.emit('updateAvatar', { avatar: pixelated });
      if (gameMap) gameMap.loadAvatar(myId, pixelated);
    }
  };
  reader.readAsDataURL(file);
});

/* ===================================================
   LOGIN
   =================================================== */
function doJoin() {
  const username = usernameInput.value.trim();
  if (!username) {
    usernameInput.focus();
    usernameInput.style.borderColor = '#ff2244';
    setTimeout(() => { usernameInput.style.borderColor = ''; }, 800);
    return;
  }
  socket.emit('join', { username, avatar: myAvatarData });
}

joinBtn.addEventListener('click', doJoin);
usernameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doJoin();
});

/* ===================================================
   SOCKET EVENTS
   =================================================== */
socket.on('init', (data) => {
  myId = data.myId;

  // Populate users
  Object.assign(users, data.users);

  // Transition to game screen
  loginScreen.style.display = 'none';
  gameScreen.style.display  = 'flex';

  initGame();
  updateUsersList();

  // Load all existing avatars
  for (const [id, user] of Object.entries(users)) {
    if (user.avatar && gameMap) {
      gameMap.loadAvatar(id, user.avatar);
    }
  }

  const me = users[myId];
  if (me) {
    playerNameHud.textContent = me.username;
  }
});

socket.on('userJoined', (user) => {
  users[user.id] = user;
  if (gameMap && user.avatar) gameMap.loadAvatar(user.id, user.avatar);
  updateUsersList();
  showNotification(`${user.username} A REJOINT !`, 'join');
});

socket.on('userMoved', (data) => {
  if (users[data.id]) {
    users[data.id].x = data.x;
    users[data.id].y = data.y;
  }
});

socket.on('userLeft', (data) => {
  const user = users[data.id];
  const name = (user && user.username) || data.username || 'PLAYER';
  if (gameMap) gameMap.removeUser(data.id);
  delete users[data.id];
  updateUsersList();
  showNotification(`${name} A QUITTÉ`, 'leave');
});

socket.on('avatarUpdated', (data) => {
  if (users[data.id]) {
    users[data.id].avatar = data.avatar;
    if (gameMap) gameMap.loadAvatar(data.id, data.avatar);
    updateUsersList();
  }
});

socket.on('receivedAttack', (data) => {
  synth.playSound(data.synthParams);
  showNotification(`ATTAQUE DE ${data.attackerName} !`, 'attack');
});

socket.on('attackVisualization', (data) => {
  if (gameMap) gameMap.addAttack(data);
});

/* ===================================================
   GAME INIT
   =================================================== */
function initGame() {
  gameMap = new GameMap(gameMapCanvas);

  // Canvas click -> move
  gameMapCanvas.addEventListener('click', (e) => {
    const coords = gameMap.getCanvasCoords(e);
    // Clamp within map bounds with some padding
    const x = Math.max(16, Math.min(784, Math.round(coords.x)));
    const y = Math.max(16, Math.min(464, Math.round(coords.y)));

    if (users[myId]) {
      users[myId].x = x;
      users[myId].y = y;
    }
    socket.emit('move', { x, y });
  });

  // Game loop
  function loop() {
    if (gameMap) gameMap.render(users, myId);
    requestAnimationFrame(loop);
  }
  loop();

  // Oscilloscope
  synth.startOscilloscope(oscilloscope);

  // Wave icons
  initWaveIcons();

  // Initial dist visualizer
  updateDistVisualizer();
}

/* ===================================================
   WAVE ICONS
   =================================================== */
function initWaveIcons() {
  waveBtns.forEach((btn) => {
    const wave   = btn.getAttribute('data-wave');
    const canvas = btn.querySelector('.wave-icon');
    if (canvas) {
      Synthesizer.drawWaveIcon(canvas, wave, '#00ff88');
    }
  });
}

/* ===================================================
   SYNTH CONTROLS
   =================================================== */

// Wave buttons
waveBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    waveBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const wave = btn.getAttribute('data-wave');
    synth.setParam('waveType', wave);
  });
});

// Frequency
freqSlider.addEventListener('input', () => {
  const v = parseFloat(freqSlider.value);
  synth.setParam('frequency', v);
  freqDisplay.textContent = Math.round(v);
});

// Detune
detuneSlider.addEventListener('input', () => {
  const v = parseFloat(detuneSlider.value);
  synth.setParam('detune', v);
  detuneDisplay.textContent = Math.round(v);
});

// ADSR
attackSlider.addEventListener('input',  () => synth.setParam('attack',  parseFloat(attackSlider.value)));
decaySlider.addEventListener('input',   () => synth.setParam('decay',   parseFloat(decaySlider.value)));
sustainSlider.addEventListener('input', () => synth.setParam('sustain', parseFloat(sustainSlider.value)));
releaseSlider.addEventListener('input', () => synth.setParam('release', parseFloat(releaseSlider.value)));

// Filter
filterType.addEventListener('change', () => synth.setParam('filterType', filterType.value));
filterFreq.addEventListener('input',  () => synth.setParam('filterFreq', parseFloat(filterFreq.value)));
filterQ.addEventListener('input',     () => synth.setParam('filterQ',    parseFloat(filterQ.value)));

// Distortion
distSlider.addEventListener('input', () => {
  synth.setParam('distortion', parseFloat(distSlider.value));
  updateDistVisualizer();
});

// LFO
lfoRate.addEventListener('input',  () => synth.setParam('lfoRate',  parseFloat(lfoRate.value)));
lfoDepth.addEventListener('input', () => synth.setParam('lfoDepth', parseFloat(lfoDepth.value)));

// Volume & Duration
volSlider.addEventListener('input', () => synth.setParam('volume',   parseFloat(volSlider.value)));
durSlider.addEventListener('input', () => synth.setParam('duration', parseFloat(durSlider.value)));

// Preview
previewBtn.addEventListener('click', () => {
  synth.playSound();
});

/* ===================================================
   DISTORTION VISUALIZER
   =================================================== */
function updateDistVisualizer() {
  const canvas = distVis;
  const ctx    = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const amount = synth.params.distortion;

  ctx.fillStyle = '#060614';
  ctx.fillRect(0, 0, w, h);

  const k = amount * 10;
  const lerpColor = (a, b, t) => {
    const ca = parseInt(a.slice(1), 16);
    const cb = parseInt(b.slice(1), 16);
    const r = Math.round(((ca >> 16) & 0xff) * (1 - t) + ((cb >> 16) & 0xff) * t);
    const g = Math.round(((ca >>  8) & 0xff) * (1 - t) + ((cb >>  8) & 0xff) * t);
    const bl = Math.round(( ca       & 0xff) * (1 - t) + ( cb        & 0xff) * t);
    return `rgb(${r},${g},${bl})`;
  };

  const lineColor = amount > 0.5
    ? lerpColor('#ff6600', '#ff2244', (amount - 0.5) * 2)
    : lerpColor('#ffaa00', '#ff6600', amount * 2);

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.5;
  ctx.shadowBlur  = amount > 0 ? 4 : 0;
  ctx.shadowColor = lineColor;
  ctx.beginPath();

  const cycles = 2;
  for (let i = 0; i <= w; i++) {
    const t = i / w;
    const phase = t * cycles * Math.PI * 2;
    let v = Math.sin(phase);
    if (amount > 0) {
      v = ((Math.PI + k) * v) / (Math.PI + k * Math.abs(v));
    }
    const x = i;
    const y = h / 2 - v * (h / 2 - 3);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
}

/* ===================================================
   ATTACK
   =================================================== */
attackBtn.addEventListener('click', () => {
  const targetId = targetSelect.value;
  if (!targetId) {
    showNotification('CHOISISSEZ UNE CIBLE !', 'error');
    return;
  }
  if (!users[targetId]) {
    showNotification('CIBLE INTROUVABLE', 'error');
    return;
  }

  const params = synth.getParams();
  socket.emit('soundAttack', { targetId, synthParams: params });

  const targetName = users[targetId] ? users[targetId].username : targetId;
  showNotification(`TIR SUR ${targetName} !`, 'attack');

  attackBtn.classList.add('firing');
  setTimeout(() => attackBtn.classList.remove('firing'), 300);
});

/* ===================================================
   UPDATE USERS LIST
   =================================================== */
function updateUsersList() {
  // Rebuild users list
  usersList.innerHTML = '';
  const currentTarget = targetSelect.value;
  targetSelect.innerHTML = '<option value="">-- CHOISIR UNE CIBLE --</option>';

  const ids = Object.keys(users);
  for (const id of ids) {
    const user = users[id];
    const isMe = id === myId;

    // Entry in the panel list
    const entry = document.createElement('div');
    entry.className = 'user-entry' + (isMe ? ' is-me' : '');

    // Avatar thumb
    const thumb = document.createElement('div');
    thumb.className = 'user-avatar-thumb';
    if (user.avatar) {
      const img = document.createElement('img');
      img.src = user.avatar;
      img.width = 24;
      img.height = 24;
      img.style.imageRendering = 'pixelated';
      thumb.appendChild(img);
    } else {
      // Color dot
      const dot = document.createElement('div');
      dot.className = 'user-dot';
      dot.style.background = user.color || '#00ff88';
      dot.style.width  = '20px';
      dot.style.height = '20px';
      dot.style.margin = '2px';
      thumb.appendChild(dot);
    }
    entry.appendChild(thumb);

    // Name
    const nameEl = document.createElement('div');
    nameEl.className = 'user-name-entry';
    nameEl.textContent = user.username;
    if (isMe) {
      const youTag = document.createElement('span');
      youTag.className = 'user-you-tag';
      youTag.textContent = '[VOUS]';
      nameEl.appendChild(youTag);
    }
    entry.appendChild(nameEl);
    usersList.appendChild(entry);

    // Target select (exclude self)
    if (!isMe) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = user.username;
      if (id === currentTarget) opt.selected = true;
      targetSelect.appendChild(opt);
    }
  }

  // Update stat counter
  if (statOnline) statOnline.textContent = ids.length;
}

/* ===================================================
   NOTIFICATIONS
   =================================================== */
function showNotification(msg, type = 'info') {
  const notif = document.createElement('div');
  notif.className = `notification notification-${type}`;
  notif.textContent = msg;
  notifications.appendChild(notif);

  // Auto-remove after 3s
  setTimeout(() => {
    notif.classList.add('fade-out');
    setTimeout(() => {
      if (notif.parentNode) notif.parentNode.removeChild(notif);
    }, 400);
  }, 3000);
}

/* ===================================================
   INITIAL STATE
   =================================================== */
updateDistVisualizer();

// Draw wave icons immediately (before game init, since they need no AudioContext)
document.querySelectorAll('.wave-btn').forEach((btn) => {
  const wave   = btn.getAttribute('data-wave');
  const canvas = btn.querySelector('.wave-icon');
  if (canvas) Synthesizer.drawWaveIcon(canvas, wave, '#00ff88');
});
