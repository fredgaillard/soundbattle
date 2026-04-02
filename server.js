const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const users = {};

const SPAWN_POSITIONS = [
  { x: 64,  y: 64  },
  { x: 736, y: 64  },
  { x: 64,  y: 416 },
  { x: 736, y: 416 },
  { x: 400, y: 64  },
  { x: 400, y: 416 },
  { x: 64,  y: 240 },
  { x: 736, y: 240 },
];

function randomColor() {
  const hue = Math.floor(Math.random() * 360);
  return `hsl(${hue}, 90%, 60%)`;
}

function randomSpawn() {
  return SPAWN_POSITIONS[Math.floor(Math.random() * SPAWN_POSITIONS.length)];
}

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('join', (data) => {
    const pos = randomSpawn();
    const user = {
      id: socket.id,
      username: (data.username || 'Joueur').slice(0, 16),
      avatar: data.avatar || null,
      x: pos.x,
      y: pos.y,
      color: randomColor(),
    };
    users[socket.id] = user;

    // Send current state to this user
    socket.emit('init', { myId: socket.id, users });

    // Broadcast new user to others
    socket.broadcast.emit('userJoined', user);

    console.log(`${user.username} joined (${socket.id})`);
  });

  socket.on('move', (data) => {
    if (!users[socket.id]) return;
    users[socket.id].x = data.x;
    users[socket.id].y = data.y;
    socket.broadcast.emit('userMoved', { id: socket.id, x: data.x, y: data.y });
  });

  socket.on('updateAvatar', (data) => {
    if (!users[socket.id]) return;
    users[socket.id].avatar = data.avatar;
    io.emit('avatarUpdated', { id: socket.id, avatar: data.avatar });
  });

  socket.on('soundAttack', (data) => {
    if (!users[socket.id]) return;
    const attacker = users[socket.id];
    const targetId = data.targetId;
    const target = users[targetId];

    if (!target) {
      socket.emit('error', { message: 'Target not found' });
      return;
    }

    // Send sound to target
    io.to(targetId).emit('receivedAttack', {
      attackerId: socket.id,
      attackerName: attacker.username,
      synthParams: data.synthParams,
    });

    // Broadcast visualization to all
    io.emit('attackVisualization', {
      attackerId: socket.id,
      targetId: targetId,
      attackerPos: { x: attacker.x, y: attacker.y },
      targetPos: { x: target.x, y: target.y },
      synthParams: data.synthParams,
    });

    console.log(`${attacker.username} attacked ${target.username}`);
  });

  socket.on('disconnect', () => {
    const user = users[socket.id];
    if (user) {
      console.log(`${user.username} left (${socket.id})`);
      delete users[socket.id];
      io.emit('userLeft', { id: socket.id, username: user.username });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`SoundBattle server running on http://localhost:${PORT}`);
});
