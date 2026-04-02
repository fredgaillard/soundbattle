/**
 * GameMap — pixel-art RPG map renderer with attack animations
 */
class GameMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tileSize = 32;
    this.cols = 25;
    this.rows = 15;
    canvas.width  = 800; // 25 * 32
    canvas.height = 480; // 15 * 32

    this.tiles = this._generateMap();
    this.waterAnim = 0;
    this.attacks = [];
    this.avatarImages = {};
  }

  /* ---- Map Layout ---- */
  _generateMap() {
    return [
      [0,0,0,6,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,6,0,0,0,0],
      [0,1,0,0,0,0,1,1,0,0,3,3,3,3,3,3,0,0,1,0,0,0,0,6,0],
      [6,1,1,0,0,1,1,0,0,3,3,3,3,3,3,3,3,0,1,1,0,0,0,0,0],
      [0,0,1,0,2,2,2,2,0,0,3,3,3,3,3,0,0,0,0,1,0,6,0,0,0],
      [0,0,0,0,2,4,4,2,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,0,0],
      [6,0,0,0,2,4,4,2,0,0,0,0,5,5,5,0,0,0,0,0,6,0,0,0,0],
      [0,0,0,0,2,2,2,2,0,0,5,5,5,5,5,5,0,0,0,0,0,0,0,0,0],
      [0,1,0,0,0,2,0,0,0,5,5,5,5,0,0,0,0,0,0,0,0,0,6,0,0],
      [0,0,0,0,0,2,0,0,0,0,5,5,0,0,0,0,0,0,1,0,0,0,0,0,0],
      [1,1,0,0,0,2,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0],
      [0,1,0,0,0,2,2,2,2,2,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0],
      [0,0,6,0,0,0,0,0,0,2,0,0,0,0,0,0,0,0,0,0,0,0,6,0,0],
      [0,0,0,0,0,0,0,0,0,2,4,4,4,0,0,0,0,0,0,0,0,0,0,0,0],
      [6,0,0,0,1,1,0,0,0,2,4,4,4,0,0,0,0,0,0,0,6,0,0,0,0],
      [0,0,0,0,1,0,0,0,0,2,2,2,2,2,2,2,2,2,0,0,0,0,0,0,0],
    ];
  }

  /* ---- Render ---- */
  render(users, myId) {
    this.waterAnim += 0.04;

    const ctx = this.ctx;
    const ts = this.tileSize;

    // Draw tiles
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        this._drawTile(col, row);
      }
    }

    // Filter and draw active attacks
    const now = Date.now();
    this.attacks = this.attacks.filter(a => now - a.startTime < a.duration);
    for (const attack of this.attacks) {
      const progress = (now - attack.startTime) / attack.duration;
      this._drawAttack(attack, progress);
    }

    // Sort users by y for depth
    const userArr = Object.values(users).sort((a, b) => a.y - b.y);
    for (const user of userArr) {
      this._drawUser(ctx, user, user.id === myId);
    }
  }

  /* ---- Tile Drawing ---- */
  _drawTile(col, row) {
    const ctx = this.ctx;
    const ts  = this.tileSize;
    const x   = col * ts;
    const y   = row * ts;
    const type = this.tiles[row][col];

    switch (type) {
      case 0: // grass
        ctx.fillStyle = '#4a7a3d';
        ctx.fillRect(x, y, ts, ts);
        // texture dots
        ctx.fillStyle = '#3d6832';
        for (let dx = 4; dx < ts; dx += 8) {
          for (let dy = 4; dy < ts; dy += 8) {
            if ((col * 7 + row * 13 + dx + dy) % 5 === 0) {
              ctx.fillRect(x + dx, y + dy, 2, 2);
            }
          }
        }
        break;

      case 1: // dark grass
        ctx.fillStyle = '#3a6030';
        ctx.fillRect(x, y, ts, ts);
        ctx.fillStyle = '#2e4d25';
        for (let dx = 3; dx < ts; dx += 7) {
          for (let dy = 3; dy < ts; dy += 7) {
            if ((col * 11 + row * 5 + dx + dy) % 4 === 0) {
              ctx.fillRect(x + dx, y + dy, 2, 2);
            }
          }
        }
        break;

      case 2: // path
        ctx.fillStyle = '#a07840';
        ctx.fillRect(x, y, ts, ts);
        ctx.fillStyle = '#c09858';
        ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
        ctx.fillStyle = '#8a6432';
        ctx.strokeStyle = '#8a6432';
        ctx.lineWidth = 1;
        for (let dx = 6; dx < ts; dx += 10) {
          for (let dy = 6; dy < ts; dy += 10) {
            if ((col * 3 + row * 9 + dx + dy) % 6 === 0) {
              ctx.fillRect(x + dx, y + dy, 2, 2);
            }
          }
        }
        break;

      case 3: { // water (animated)
        const wave = Math.sin(col * 0.8 + this.waterAnim) * 0.15 + 0.85;
        const r = Math.floor(26 * wave);
        const g = Math.floor(95 * wave);
        const b = Math.floor(165 * wave);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, ts, ts);
        // wave highlight
        const waveY = Math.sin(col * 1.2 + this.waterAnim * 1.5) * 4 + ts / 2;
        ctx.fillStyle = `rgba(100,180,255,${0.25 + 0.15 * Math.sin(col + this.waterAnim)})`;
        ctx.fillRect(x, y + waveY - 1, ts, 2);
        break;
      }

      case 4: // stone
        ctx.fillStyle = '#686868';
        ctx.fillRect(x, y, ts, ts);
        ctx.strokeStyle = '#484848';
        ctx.lineWidth = 1;
        // Stone block grid lines
        ctx.strokeRect(x + 1, y + 1, ts - 2, ts / 2 - 1);
        ctx.strokeRect(x + ts / 2, y + ts / 2, ts / 2 - 1, ts / 2 - 1);
        ctx.strokeRect(x + 1, y + ts / 2, ts / 2 - 1, ts / 2 - 1);
        ctx.fillStyle = '#585858';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts / 2 - 3);
        break;

      case 5: // sand
        ctx.fillStyle = '#c4a038';
        ctx.fillRect(x, y, ts, ts);
        ctx.fillStyle = '#d4b048';
        for (let i = 0; i < 6; i++) {
          const sx = x + ((col * 17 + i * 11 + row * 7) % (ts - 4));
          const sy = y + ((row * 13 + i * 7 + col * 3) % (ts - 4));
          ctx.fillRect(sx, sy, 2, 1);
        }
        break;

      case 6: { // tree (on grass)
        ctx.fillStyle = '#4a7a3d';
        ctx.fillRect(x, y, ts, ts);
        // Trunk
        ctx.fillStyle = '#5a3a1a';
        ctx.fillRect(x + 12, y + 20, 8, 12);
        // Canopy outer
        ctx.fillStyle = '#2d5a1e';
        ctx.fillRect(x + 4, y + 4, 24, 20);
        // Canopy inner highlight
        ctx.fillStyle = '#3a7a2a';
        ctx.fillRect(x + 8, y + 6, 16, 12);
        // Pixel shadow
        ctx.fillStyle = '#1a3a10';
        ctx.fillRect(x + 4, y + 20, 24, 4);
        break;
      }

      default:
        ctx.fillStyle = '#4a7a3d';
        ctx.fillRect(x, y, ts, ts);
    }
  }

  /* ---- User Drawing ---- */
  _drawUser(ctx, user, isMe) {
    const x = user.x;
    const y = user.y;
    const size = 28;
    const half = size / 2;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (isMe) {
      // Yellow selection border
      ctx.strokeStyle = '#ffff00';
      ctx.lineWidth = 2;
      ctx.shadowBlur = 6;
      ctx.shadowColor = '#ffff00';
      ctx.strokeRect(x - half - 2, y - half - 2, size + 4, size + 4);
      ctx.shadowBlur = 0;
    }

    if (this.avatarImages[user.id]) {
      // Draw pixelated avatar image
      ctx.drawImage(this.avatarImages[user.id], x - half, y - half, size, size);
    } else {
      // Pixel art character
      const c = user.color || '#00ff88';
      // Body
      ctx.fillStyle = c;
      ctx.fillRect(x - 8, y - 4, 16, 14);
      // Head
      ctx.fillStyle = c;
      ctx.fillRect(x - 7, y - 16, 14, 12);
      // Eyes
      ctx.fillStyle = '#0a0a1a';
      ctx.fillRect(x - 5, y - 12, 3, 3);
      ctx.fillRect(x + 2, y - 12, 3, 3);
      // Shoes
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x - 9, y + 8, 8, 4);
      ctx.fillRect(x + 1, y + 8, 8, 4);
    }

    // Username
    const label = isMe ? user.username + ' [VOUS]' : user.username;
    const fontColor = isMe ? '#ffff00' : '#ffffff';
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textAlign = 'center';

    // Text shadow
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(label, x + 1, y + half + 10 + 1);
    ctx.fillStyle = fontColor;
    ctx.fillText(label, x, y + half + 10);

    ctx.restore();
  }

  /* ---- Attack Drawing ---- */
  _drawAttack(attack, progress) {
    const ctx = this.ctx;
    const { attackerPos, targetPos, synthParams } = attack;

    const dx = targetPos.x - attackerPos.x;
    const dy = targetPos.y - attackerPos.y;
    const lineLength = Math.sqrt(dx * dx + dy * dy);
    if (lineLength < 1) return;

    const ux = dx / lineLength;
    const uy = dy / lineLength;
    // Perpendicular
    const px = -uy;
    const py =  ux;

    const waveType   = (synthParams && synthParams.waveType)   || 'sine';
    const distortion = (synthParams && synthParams.distortion) || 0;
    const frequency  = (synthParams && synthParams.frequency)  || 440;

    const wavelength = Math.max(20, 80 - frequency / 40);
    const amplitude  = 12 + distortion * 25;

    // Wave travels along the line
    const waveEnd   = progress * lineLength;
    const waveStart = Math.max(0, (progress - 0.3) * lineLength);

    // Color per wave type
    const colors = {
      sine:     '#00ffff',
      square:   '#ff6600',
      sawtooth: '#ff00ff',
      triangle: '#ffff00',
    };
    const color = colors[waveType] || '#00ffff';

    ctx.save();
    ctx.shadowBlur  = 8;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth   = 2;
    ctx.beginPath();

    const step = 2;
    let first = true;
    for (let t = waveStart; t <= waveEnd; t += step) {
      const phase = (t / wavelength) * Math.PI * 2 - progress * Math.PI * 6;
      let v = this._waveValue(waveType, phase);

      // Distortion soft clip
      if (distortion > 0) {
        const k = distortion * 10;
        v = ((Math.PI + k) * v) / (Math.PI + k * Math.abs(v));
      }

      // Fade at edges of the wave trail
      const fadeEdge = Math.min(
        (t - waveStart) / Math.max(1, (waveEnd - waveStart) * 0.15),
        1.0
      );

      const offset = v * amplitude * fadeEdge;
      const wx = attackerPos.x + ux * t + px * offset;
      const wy = attackerPos.y + uy * t + py * offset;

      if (first) {
        ctx.moveTo(wx, wy);
        first = false;
      } else {
        ctx.lineTo(wx, wy);
      }
    }
    ctx.stroke();

    // Leading particle at wave front
    if (waveEnd > 0 && waveEnd <= lineLength) {
      const frontPhase = (waveEnd / wavelength) * Math.PI * 2 - progress * Math.PI * 6;
      let fv = this._waveValue(waveType, frontPhase);
      if (distortion > 0) {
        const k = distortion * 10;
        fv = ((Math.PI + k) * fv) / (Math.PI + k * Math.abs(fv));
      }
      const fOffset = fv * amplitude;
      const fx = attackerPos.x + ux * waveEnd + px * fOffset;
      const fy = attackerPos.y + uy * waveEnd + py * fOffset;

      ctx.fillStyle = color;
      ctx.shadowBlur  = 12;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _waveValue(type, phase) {
    switch (type) {
      case 'sine':
        return Math.sin(phase);
      case 'square':
        return Math.sign(Math.sin(phase));
      case 'sawtooth': {
        const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return (norm / Math.PI) - 1;
      }
      case 'triangle': {
        const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const t = norm / (Math.PI * 2);
        return t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
      }
      default:
        return Math.sin(phase);
    }
  }

  /* ---- Attack Management ---- */
  addAttack(data) {
    this.attacks.push({ ...data, startTime: Date.now(), duration: 2200 });
  }

  /* ---- Avatar Cache ---- */
  loadAvatar(userId, avatarData) {
    if (!avatarData) return;
    const img = new Image();
    img.onload = () => { this.avatarImages[userId] = img; };
    img.src = avatarData;
  }

  removeUser(userId) {
    delete this.avatarImages[userId];
  }

  /* ---- Coordinate Helpers ---- */
  getCanvasCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (this.canvas.width  / rect.width),
      y: (event.clientY - rect.top)  * (this.canvas.height / rect.height),
    };
  }
}
