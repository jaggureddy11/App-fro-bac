// goTABb — WebSocket Service
// Handles real-time chat, live location, and bounty pings

const SOCKET_URL = 'http://localhost:3001';

let socket = null;
const listeners = {};

const SocketService = {
  // ── Connect ─────────────────────────────────────────────────────────────────
  connect(token) {
    if (socket?.connected) return;

    // Load Socket.io client from CDN (added to index.html)
    socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => {
      console.log('WS connected:', socket.id);
      SocketService.emit('connected', { socketId: socket.id });
    });

    socket.on('disconnect', () => {
      console.log('WS disconnected');
      SocketService.emit('disconnected', {});
    });

    socket.on('connect_error', (err) => {
      console.warn('WS error:', err.message);
    });

    // ── Bounty events ─────────────────────────────────────────────────────────
    socket.on('dude:registered', (data) => SocketService.emit('dude:registered', data));
    socket.on('dude:bounty_ping', (data) => SocketService.emit('dude:bounty_ping', data));
    socket.on('dude:bounty_accepted', (data) => SocketService.emit('dude:bounty_accepted', data));
    socket.on('dude:bounty_taken', (data) => SocketService.emit('dude:bounty_taken', data));

    // ── Seeker events ─────────────────────────────────────────────────────────
    socket.on('seeker:dude_assigned', (data) => SocketService.emit('seeker:dude_assigned', data));
    socket.on('seeker:dude_location', (data) => SocketService.emit('seeker:dude_location', data));
    socket.on('seeker:bounty_posted', (data) => SocketService.emit('seeker:bounty_posted', data));
    socket.on('seeker:no_dudes_available', (data) => SocketService.emit('seeker:no_dudes_available', data));

    // ── Chat events ───────────────────────────────────────────────────────────
    socket.on('chat:message', (data) => SocketService.emit('chat:message', data));
    socket.on('chat:typing', (data) => SocketService.emit('chat:typing', data));

    // ── Bounty status ─────────────────────────────────────────────────────────
    socket.on('bounty:status_change', (data) => SocketService.emit('bounty:status_change', data));
    socket.on('bounty:payment_released', (data) => SocketService.emit('bounty:payment_released', data));
  },

  disconnect() {
    socket?.disconnect();
    socket = null;
  },

  // ── Dude: go online with location ───────────────────────────────────────────
  dudeGoOnline(name, lat, lng) {
    socket?.emit('dude:online', { name, lat, lng });
  },

  // ── Dude: send GPS update every 10s ─────────────────────────────────────────
  startLocationUpdates() {
    if (!navigator.geolocation) return;
    this._locationInterval = setInterval(() => {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        socket?.emit('dude:location_update', {
          lat: coords.latitude,
          lng: coords.longitude,
        });
      }, null, { enableHighAccuracy: true });
    }, 10000);
  },

  stopLocationUpdates() {
    clearInterval(this._locationInterval);
  },

  // ── Dude: accept bounty ──────────────────────────────────────────────────────
  acceptBounty(bountyId) {
    socket?.emit('dude:accept_bounty', { bountyId });
  },

  // ── Seeker: watch a bounty for live updates ──────────────────────────────────
  watchBounty(bountyId) {
    socket?.emit('seeker:watch_bounty', { bountyId });
  },

  // ── Chat: send a message ─────────────────────────────────────────────────────
  sendMessage(bountyId, content, mediaUrl = null, mediaType = 'TEXT') {
    socket?.emit('chat:send', { bountyId, content, mediaUrl, mediaType });
  },

  sendLocationPin(bountyId, lat, lng) {
    socket?.emit('chat:send', { bountyId, mediaType: 'LOCATION', lat, lng });
  },

  sendTyping(bountyId) {
    socket?.emit('chat:typing', { bountyId });
  },

  // ── Event bus (internal) ─────────────────────────────────────────────────────
  on(event, cb) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(cb);
    return () => this.off(event, cb);
  },

  off(event, cb) {
    listeners[event] = (listeners[event] || []).filter(fn => fn !== cb);
  },

  emit(event, data) {
    (listeners[event] || []).forEach(fn => fn(data));
  },

  isConnected: () => socket?.connected || false,
};

window.SocketService = SocketService;
