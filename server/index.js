const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// Allow any origin for PoC
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const activeHomeowners = new Map(); // homeownerId -> socket.id

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Homeowner joins with their unique ID
  socket.on('register-homeowner', (homeownerId) => {
    activeHomeowners.set(homeownerId, socket.id);
    console.log(`Homeowner registered: ${homeownerId} at ${socket.id}`);
    socket.emit('registered', { success: true });
  });

  // Visitor starts call
  socket.on('initiate-call', ({ homeownerId, visitorId }) => {
    const homeownerSocketId = activeHomeowners.get(homeownerId);
    if (homeownerSocketId) {
      console.log(`Visitor ${visitorId} (socket: ${socket.id}) ringing Homeowner ${homeownerId}`);
      // Notify the homeowner about the incoming call with the visitor's socket ID so they know who to answer/offer to
      io.to(homeownerSocketId).emit('incoming-call', { visitorId: socket.id });
    } else {
      socket.emit('call-failed', { message: 'Homeowner offline' });
    }
  });

  // Homeowner answers the call and wants to start the WebRTC connection
  socket.on('answer-call', ({ visitorSocketId }) => {
      // Typically, upon answering, the HOMEOWNER (who acts as the viewer) or VISITOR can start the offer.
      // We will let the homeowner signal ready, so the visitor can create the offer with their video feed.
      console.log(`Homeowner ${socket.id} accepted call from ${visitorSocketId}`);
      io.to(visitorSocketId).emit('call-accepted', { homeownerSocketId: socket.id });
  });
  
  // Homeowner declines
  socket.on('decline-call', ({ visitorSocketId }) => {
      console.log(`Homeowner ${socket.id} declined call from ${visitorSocketId}`);
      io.to(visitorSocketId).emit('call-declined');
  });

  // WebRTC Signaling: offer, answer, ice-candidate
  socket.on('webrtc-offer', ({ targetId, offer }) => {
    console.log(`Routing offer from ${socket.id} to ${targetId}`);
    io.to(targetId).emit('webrtc-offer', { senderId: socket.id, offer });
  });

  socket.on('webrtc-answer', ({ targetId, answer }) => {
    console.log(`Routing answer from ${socket.id} to ${targetId}`);
    io.to(targetId).emit('webrtc-answer', { senderId: socket.id, answer });
  });

  socket.on('ice-candidate', ({ targetId, candidate }) => {
    console.log(`Routing ice-candidate from ${socket.id} to ${targetId}`);
    io.to(targetId).emit('ice-candidate', { senderId: socket.id, candidate });
  });
  
  // End call
  socket.on('end-call', ({ targetId }) => {
      console.log(`Call ended by ${socket.id} for ${targetId}`);
      io.to(targetId).emit('call-ended');
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    // Cleanup if homeowner disconnects
    for (const [id, sid] of activeHomeowners.entries()) {
      if (sid === socket.id) {
        activeHomeowners.delete(id);
        console.log(`Removed homeowner mapping for ${id}`);
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Scan2Ring Signaling Server listening on port ${PORT}`);
});
