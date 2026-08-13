require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const jwt        = require('jsonwebtoken');
const mongoose   = require('mongoose');
const User       = require('./models/User');
const Ride           = require('./models/Ride');
const hospitalRoutes = require('./hospitalRoutes');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*', methods: ['GET','POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ─── Simple rate limiting ─────────────────────────────────────
const rateLimitMap = new Map();
function rateLimit(maxReq, windowMs) {
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = rateLimitMap.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + windowMs; }
    entry.count++;
    rateLimitMap.set(key, entry);
    if (entry.count > maxReq) return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k,v] of rateLimitMap) if (now > v.resetAt) rateLimitMap.delete(k); }, 300000);

app.use('/api/hospital', hospitalRoutes);
const JWT_SECRET = process.env.JWT_SECRET || 'medicab_secret';

// ─── Validation helpers ───────────────────────────────────────
const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isValidPhone = (p) => /^[+\d\s\-()]{7,20}$/.test(p);
const sanitize     = (s) => (typeof s === 'string' ? s.trim().slice(0, 500) : '');
const VALID_EMERGENCIES = ['general','cardiac','accident','stroke','maternity','respiratory'];

// ─── Connect MongoDB ──────────────────────────────────────────
mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => console.log('✅ MongoDB connected'))
  .catch((err) => { console.error('❌ MongoDB:', err.message); process.exit(1); });
mongoose.connection.on('disconnected', () => console.warn('⚠️  MongoDB disconnected'));
mongoose.connection.on('reconnected',  () => console.log('✅ MongoDB reconnected'));

// ─── Live Location Cache ──────────────────────────────────────
const driverSockets   = {};
const userSockets     = {};
const driverLocations = {};

// ─── Haversine ────────────────────────────────────────────────
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371, toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// ─── Auth Middleware ──────────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: err.name === 'TokenExpiredError' ? 'Token expired. Please login again.' : 'Invalid token' });
  }
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Access denied' });
    next();
  };
}

// ══════════════════════════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════════════════════════
app.post('/api/register', rateLimit(10, 60000), async (req, res) => {
  try {
    const { name, email, password, phone, role, ambulanceNumber, hospitalName, hospitalAddress } = req.body;
    if (!name || !email || !password || !phone || !role)
      return res.status(400).json({ error: 'All fields are required' });
    if (!['user','driver'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Invalid email format' });
    if (!isValidPhone(phone)) return res.status(400).json({ error: 'Invalid phone number' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (sanitize(name).length < 2) return res.status(400).json({ error: 'Name too short' });
    if (role === 'driver' && (!ambulanceNumber || !hospitalName))
      return res.status(400).json({ error: 'Drivers must provide ambulance number and hospital name' });

    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const user = await User.create({
      name: sanitize(name), email: email.toLowerCase().trim(), password, phone: sanitize(phone), role,
      ambulanceNumber: ambulanceNumber ? sanitize(ambulanceNumber) : null,
      hospitalName: hospitalName ? sanitize(hospitalName) : null,
      hospitalAddress: hospitalAddress ? sanitize(hospitalAddress) : null,
    });
    const token = jwt.sign({ id: user._id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/login', rateLimit(20, 60000), async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ error: 'Invalid email or password' });
    const token = jwt.sign({ id: user._id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

// ══════════════════════════════════════════════════════════════
//  RIDE ROUTES
// ══════════════════════════════════════════════════════════════
app.post('/api/rides/book', auth, requireRole('user'), rateLimit(5, 30000), async (req, res) => {
  try {
    const { pickup, destination, patientName, patientPhone, emergency, pickupLat, pickupLng, destLat, destLng } = req.body;
    if (!pickup || !destination) return res.status(400).json({ error: 'Pickup and destination are required' });

    // Prevent double-booking
    const activeRide = await Ride.findOne({ userId: req.user.id, status: { $in: ['pending','accepted','on_the_way','arrived','in_progress'] } });
    if (activeRide) return res.status(400).json({ error: 'You already have an active ride.' });

    const cleanEmergency = VALID_EMERGENCIES.includes(emergency) ? emergency : 'general';
    const pLat = pickupLat ? parseFloat(pickupLat) : null;
    const pLng = pickupLng ? parseFloat(pickupLng) : null;
    const dLat = destLat  ? parseFloat(destLat)   : null;
    const dLng = destLng  ? parseFloat(destLng)   : null;

    let nearestDrivers = [];
    if (pLat && pLng) {
      const onlineDrivers = await User.find({ role: 'driver', isOnline: true });
      nearestDrivers = onlineDrivers
        .filter((d) => driverLocations[d._id.toString()])
        .map((d) => {
          const loc = driverLocations[d._id.toString()];
          return { driverId: d._id.toString(), name: d.name, distance: haversine(pLat, pLng, loc.lat, loc.lng), hospitalName: d.hospitalName, ambulanceNumber: d.ambulanceNumber };
        })
        .filter((d) => d.distance < 50)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 5);
    }

    const ride = await Ride.create({
      userId: req.user.id, userName: req.user.name,
      pickup: sanitize(pickup), destination: sanitize(destination),
      pickupLat: pLat, pickupLng: pLng, destLat: dLat, destLng: dLng,
      patientName: sanitize(patientName) || req.user.name,
      patientPhone: sanitize(patientPhone) || null,
      emergency: cleanEmergency, nearestDrivers,
      payment: { status: 'pending', method: null, amount: 0, baseFare: 0, distanceCharge: 0, emergencyCharge: 0, distanceKm: 0 },
    });

    if (nearestDrivers.length > 0) {
      nearestDrivers.forEach((d) => { const sid = driverSockets[d.driverId]; if (sid) io.to(sid).emit('new_ride_request', { ...ride.toObject(), distanceFromDriver: d.distance.toFixed(2) }); });
      setTimeout(async () => { const current = await Ride.findById(ride._id); if (current?.status === 'pending') io.to('drivers').emit('new_ride_request', { ...ride.toObject(), broadcast: true }); }, 30000);
    } else {
      io.to('drivers').emit('new_ride_request', ride.toObject());
    }

    res.status(201).json({ message: 'Ride booked successfully', ride });
  } catch (err) { console.error('BOOKING ERROR:', err); res.status(500).json({ error: 'Failed to book ride: ' + err.message }); }
});

app.get('/api/rides/my', auth, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const query = req.user.role === 'user' ? { userId: req.user.id } : { driverId: req.user.id };
    const [rides, total] = await Promise.all([
      Ride.find(query).sort({ createdAt: -1 }).skip((page-1)*limit).limit(limit),
      Ride.countDocuments(query),
    ]);
    res.json({ rides, total, page, pages: Math.ceil(total / limit) });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/rides/pending', auth, requireRole('driver'), async (req, res) => {
  try {
    const rides = await Ride.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(20);
    res.json(rides);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/rides/:id/cancel', auth, requireRole('user'), async (req, res) => {
  try {
    const ride = await Ride.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id, status: { $in: ['pending','accepted','on_the_way','arrived'] } },
      { status: 'cancelled', cancelledAt: new Date(), cancelReason: sanitize(req.body.reason) || 'Cancelled by patient' },
      { new: true }
    );
    if (!ride) return res.status(400).json({ error: 'Ride not found, already in progress, or already cancelled' });
    if (ride.driverId) {
      const dSock = driverSockets[ride.driverId.toString()];
      if (dSock) io.to(dSock).emit('ride_cancelled', { rideId: ride._id });
      if (driverLocations[ride.driverId.toString()]) driverLocations[ride.driverId.toString()].available = true;
    }
    io.to('drivers').emit('ride_taken', ride._id.toString());
    res.json({ message: 'Ride cancelled', ride });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/rides/:id/accept', auth, requireRole('driver'), async (req, res) => {
  try {
    const ride = await Ride.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      { driverId: req.user.id, driverName: req.user.name, status: 'accepted', acceptedAt: new Date() },
      { new: true }
    );
    if (!ride) return res.status(400).json({ error: 'Ride not found or already taken' });
    const driver = await User.findById(req.user.id).select('-password');
    ride.driverPhone = driver?.phone;
    ride.ambulanceNumber = driver?.ambulanceNumber;
    ride.hospitalName = driver?.hospitalName;
    await ride.save();
    if (driverLocations[req.user.id]) driverLocations[req.user.id].available = false;
    const userSocketId = userSockets[ride.userId.toString()];
    if (userSocketId) io.to(userSocketId).emit('ride_accepted', ride.toObject());
    io.to('drivers').emit('ride_taken', ride._id.toString());
    res.json({ message: 'Ride accepted', ride });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/rides/:id/status', auth, requireRole('driver'), async (req, res) => {
  try {
    const { status } = req.body;
    const valid = ['on_the_way','arrived','in_progress','completed','cancelled'];
    if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const update = { status };
    if (status === 'completed') update.completedAt = new Date();
    const ride = await Ride.findOneAndUpdate({ _id: req.params.id, driverId: req.user.id }, update, { new: true });
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (['completed','cancelled'].includes(status) && driverLocations[req.user.id]) driverLocations[req.user.id].available = true;
    const userSocketId = userSockets[ride.userId.toString()];
    if (userSocketId) io.to(userSocketId).emit('ride_status_update', { rideId: ride._id, status, ride: ride.toObject() });
    res.json({ message: 'Status updated', ride });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/drivers/nearby', auth, async (req, res) => {
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng) return res.json([]);
    const pLat = parseFloat(lat), pLng = parseFloat(lng);
    if (isNaN(pLat) || isNaN(pLng)) return res.status(400).json({ error: 'Invalid coordinates' });
    const onlineDrivers = await User.find({ role: 'driver', isOnline: true }).select('-password');
    const nearby = onlineDrivers
      .filter((d) => driverLocations[d._id.toString()])
      .map((d) => { const loc = driverLocations[d._id.toString()]; return { id: d._id, name: d.name, ambulanceNumber: d.ambulanceNumber, hospitalName: d.hospitalName, phone: d.phone, distance: haversine(pLat, pLng, loc.lat, loc.lng).toFixed(2), location: loc }; })
      .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance))
      .slice(0, 10);
    res.json(nearby);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/stats', auth, async (req, res) => {
  try {
    const q = req.user.role === 'user' ? { userId: req.user.id } : { driverId: req.user.id };
    const [total, pending, active, completed, earnings] = await Promise.all([
      Ride.countDocuments(q),
      Ride.countDocuments({ ...q, status: 'pending' }),
      Ride.countDocuments({ ...q, status: { $in: ['accepted','on_the_way','arrived','in_progress'] } }),
      Ride.countDocuments({ ...q, status: 'completed' }),
      req.user.role === 'driver'
        ? Ride.aggregate([{ $match: { ...q, status: 'completed', 'payment.status': 'paid' } }, { $group: { _id: null, total: { $sum: '$payment.amount' } } }])
        : Promise.resolve([]),
    ]);
    res.json({ total, pending, active, completed, totalEarnings: earnings[0]?.total || 0 });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

app.get('/api/health', async (_req, res) => {
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', onlineDrivers: Object.keys(driverSockets).length, onlineUsers: Object.keys(userSockets).length, uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
});

// ══════════════════════════════════════════════════════════════
//  SOCKET.IO
// ══════════════════════════════════════════════════════════════
io.on('connection', (socket) => {
  socket.on('register_driver', async ({ driverId, lat, lng }) => {
    if (!driverId) return;
    driverSockets[driverId] = socket.id;
    socket.join('drivers');
    driverLocations[driverId] = { lat, lng, available: true, updatedAt: Date.now() };
    await User.findByIdAndUpdate(driverId, { isOnline: true, lastLocation: { lat, lng, updatedAt: new Date() } }).catch(() => {});
  });

  socket.on('register_user', (userId) => { if (userId) userSockets[userId] = socket.id; });

  socket.on('driver_location_update', async ({ driverId, rideId, lat, lng }) => {
    if (!driverId || isNaN(lat) || isNaN(lng)) return;
    driverLocations[driverId] = { ...driverLocations[driverId], lat, lng, updatedAt: Date.now() };
    if (Math.random() < 0.2) await User.findByIdAndUpdate(driverId, { lastLocation: { lat, lng, updatedAt: new Date() } }).catch(() => {});
    if (rideId) {
      const ride = await Ride.findById(rideId).catch(() => null);
      if (ride && userSockets[ride.userId.toString()]) io.to(userSockets[ride.userId.toString()]).emit('driver_location', { lat, lng });
      await Ride.findByIdAndUpdate(rideId, { $push: { trackingLog: { lat, lng, who: 'driver' } } }).catch(() => {});
    }
  });

  socket.on('user_location_update', async ({ rideId, lat, lng }) => {
    if (rideId) {
      const ride = await Ride.findById(rideId).catch(() => null);
      if (ride && driverSockets[ride.driverId?.toString()]) io.to(driverSockets[ride.driverId.toString()]).emit('patient_location', { lat, lng });
    }
  });

  socket.on('chat_message', async ({ rideId, senderId, senderName, senderRole, message }) => {
    try {
      if (!rideId || !senderId || !message?.trim()) return;
      const cleanMessage = message.trim().slice(0, 500);
      const ride = await Ride.findById(rideId);
      if (!ride) return;
      const msg = { rideId: rideId.toString(), senderId, senderName, senderRole, message: cleanMessage, time: new Date() };
      socket.emit('chat_message', msg);
      if (senderRole === 'user') { const dSock = driverSockets[ride.driverId?.toString()]; if (dSock && dSock !== socket.id) io.to(dSock).emit('chat_message', msg); }
      else { const uSock = userSockets[ride.userId?.toString()]; if (uSock && uSock !== socket.id) io.to(uSock).emit('chat_message', msg); }
    } catch(e) { console.error('chat error:', e.message); }
  });

  socket.on('disconnect', async () => {
    const driverId = Object.keys(driverSockets).find((id) => driverSockets[id] === socket.id);
    if (driverId) {
      delete driverSockets[driverId];
      if (driverLocations[driverId]) driverLocations[driverId].available = false;
      await User.findByIdAndUpdate(driverId, { isOnline: false }).catch(() => {});
    }
    Object.keys(userSockets).forEach((id) => { if (userSockets[id] === socket.id) delete userSockets[id]; });
  });
});

// ── Hospitals list ────────────────────────────────────────────
app.get('/api/hospitals', auth, async (req, res) => {
  try {
    const { lat, lng } = req.query;
    const drivers = await User.find({ role: 'driver', hospitalName: { $exists: true, $ne: '' } }).select('hospitalName hospitalAddress lastLocation');
    const seen = new Set();
    let hospitals = drivers.filter(d => { if (seen.has(d.hospitalName)) return false; seen.add(d.hospitalName); return true; })
      .map(d => ({ name: d.hospitalName, address: d.hospitalAddress || '', lat: d.lastLocation?.lat || null, lng: d.lastLocation?.lng || null }));
    if (lat && lng) {
      const uLat = parseFloat(lat), uLng = parseFloat(lng);
      hospitals = hospitals.map(h => ({ ...h, distance: h.lat && h.lng ? haversine(uLat, uLng, h.lat, h.lng).toFixed(2) : null }))
        .sort((a, b) => { if (!a.distance) return 1; if (!b.distance) return -1; return parseFloat(a.distance) - parseFloat(b.distance); });
    }
    hospitals.push({ name: 'Other (Type manually)', address: '', distance: null });
    res.json(hospitals);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

// ── Payment ───────────────────────────────────────────────────
function calculateFare(distanceKm, emergency) {
  const BASE_FARE = 100, PER_KM = 25;
  const EMERGENCY_CHARGES = { general:0, cardiac:300, accident:250, stroke:300, maternity:200, respiratory:200 };
  const baseFare = BASE_FARE;
  const distanceCharge = Math.ceil(Math.max(distanceKm || 1, 1)) * PER_KM;
  const emergencyCharge = EMERGENCY_CHARGES[emergency] || 0;
  return { baseFare, distanceCharge, emergencyCharge, total: baseFare + distanceCharge + emergencyCharge, distanceKm: distanceKm || 0 };
}

app.post('/api/rides/:id/end', auth, requireRole('driver'), async (req, res) => {
  try {
    const dist = parseFloat(req.body.distanceKm);
    if (isNaN(dist) || dist <= 0) return res.status(400).json({ error: 'Valid distance required' });
    const ride = await Ride.findById(req.params.id);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.driverId?.toString() !== req.user.id) return res.status(403).json({ error: 'Not your ride' });
    if (ride.status === 'completed') return res.status(400).json({ error: 'Already completed' });
    const fare = calculateFare(dist, ride.emergency);
    ride.status = 'completed'; ride.completedAt = new Date();
    ride.payment = { status: 'pending', amount: fare.total, baseFare: fare.baseFare, distanceCharge: fare.distanceCharge, emergencyCharge: fare.emergencyCharge, distanceKm: fare.distanceKm, method: null };
    await ride.save();
    if (driverLocations[req.user.id]) driverLocations[req.user.id].available = true;
    const userSocketId = userSockets[ride.userId.toString()];
    if (userSocketId) io.to(userSocketId).emit('ride_ended', { ride: ride.toObject(), fare });
    res.json({ message: 'Ride ended', ride, fare });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/rides/:id/pay', auth, requireRole('user'), async (req, res) => {
  try {
    const { method } = req.body;
    if (!['cash','upi','card','netbanking'].includes(method)) return res.status(400).json({ error: 'Invalid payment method' });
    const ride = await Ride.findById(req.params.id);
    if (!ride) return res.status(404).json({ error: 'Ride not found' });
    if (ride.userId.toString() !== req.user.id) return res.status(403).json({ error: 'Not your ride' });
    if (ride.payment.status === 'paid') return res.status(400).json({ error: 'Already paid' });
    const transactionId = `TXN${Date.now()}${Math.floor(Math.random()*10000)}`;
    ride.payment.status = 'paid'; ride.payment.method = method; ride.payment.paidAt = new Date(); ride.payment.transactionId = transactionId;
    await ride.save();
    const dSock = driverSockets[ride.driverId?.toString()];
    if (dSock) io.to(dSock).emit('payment_received', { rideId: ride._id, amount: ride.payment.amount, method, transactionId });
    res.json({ message: 'Payment successful', transactionId, amount: ride.payment.amount, method });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Payment failed' }); }
});

app.get('/api/fare/estimate', auth, (req, res) => {
  const { distanceKm, emergency } = req.query;
  const dist = parseFloat(distanceKm);
  if (isNaN(dist) || dist <= 0) return res.status(400).json({ error: 'Valid distanceKm required' });
  res.json(calculateFare(dist, VALID_EMERGENCIES.includes(emergency) ? emergency : 'general'));
});

// ── Error handling ────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, req, res, _next) => { console.error('Unhandled:', err); res.status(500).json({ error: 'Internal server error' }); });

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚑 MediCab v3 running on http://localhost:${PORT}`);
  console.log(`🗄️  MongoDB: ${process.env.MONGO_URI}`);
});

// ══════════════════════════════════════════════════════════════
//  WEBRTC SIGNALING + ENHANCED CHAT EVENTS
//  All added directly in io.on('connection') via a second handler
// ══════════════════════════════════════════════════════════════
io.on('connection', (socket) => {

  // ── Helper: lookup ride and forward to target ─────────────
  const forward = async (rideId, targetRole, event, data) => {
    if (!rideId) return;
    const ride = await Ride.findById(rideId).catch(() => null);
    if (!ride) return;
    const sockId = targetRole === 'user'
      ? userSockets[ride.userId?.toString()]
      : driverSockets[ride.driverId?.toString()];
    if (sockId) io.to(sockId).emit(event, data);
  };

  const forwardBoth = async (rideId, event, data) => {
    if (!rideId) return;
    const ride = await Ride.findById(rideId).catch(() => null);
    if (!ride) return;
    const uSock = userSockets[ride.userId?.toString()];
    const dSock = driverSockets[ride.driverId?.toString()];
    if (uSock) io.to(uSock).emit(event, data);
    if (dSock) io.to(dSock).emit(event, data);
  };

  // ── WebRTC: caller announces to other party ───────────────
  socket.on('call:start', ({ rideId, callerId, callerRole, callerName }) => {
    const targetRole = callerRole === 'user' ? 'driver' : 'user';
    forward(rideId, targetRole, 'call:incoming', { rideId, callerId, callerRole, callerName });
  });

  // ── WebRTC: callee ready — caller now sends offer ────────
  socket.on('call:ready', ({ rideId, targetRole }) => {
    forward(rideId, targetRole, 'call:ready', { rideId });
  });

  // ── WebRTC: SDP offer ─────────────────────────────────────
  socket.on('call:offer', ({ rideId, offer, targetRole }) => {
    forward(rideId, targetRole, 'call:offer', { rideId, offer });
  });

  // ── WebRTC: SDP answer ────────────────────────────────────
  socket.on('call:answer', ({ rideId, answer, targetRole }) => {
    forward(rideId, targetRole, 'call:answer', { rideId, answer });
  });

  // ── WebRTC: ICE candidate ─────────────────────────────────
  socket.on('call:ice', ({ rideId, candidate, targetRole }) => {
    forward(rideId, targetRole, 'call:ice', { rideId, candidate });
  });

  // ── WebRTC: hang up — notify both sides ───────────────────
  socket.on('call:end', ({ rideId }) => {
    forwardBoth(rideId, 'call:ended', { rideId });
  });

  // ── WebRTC: rejected ─────────────────────────────────────
  socket.on('call:reject', ({ rideId }) => {
    forwardBoth(rideId, 'call:rejected', { rideId });
  });

  // ── Chat: typing indicator ────────────────────────────────
  socket.on('chat:typing', ({ rideId, senderId, senderRole }) => {
    if (!rideId) return;
    const targetRole = senderRole === 'user' ? 'driver' : 'user';
    forward(rideId, targetRole, 'chat:typing', { rideId, senderId });
  });

  socket.on('chat:stop_typing', ({ rideId, senderId, senderRole }) => {
    if (!rideId) return;
    const targetRole = senderRole === 'user' ? 'driver' : 'user';
    forward(rideId, targetRole, 'chat:stop_typing', { rideId, senderId });
  });

  // ── Chat: read receipt ────────────────────────────────────
  socket.on('chat:read', ({ rideId, senderId }) => {
    forwardBoth(rideId, 'chat:read', { rideId, senderId });
  });

  // ── Chat: emoji reaction ──────────────────────────────────
  socket.on('chat:reaction', ({ rideId, msgId, emoji, senderId }) => {
    forwardBoth(rideId, 'chat:reaction', { rideId, msgId, emoji, senderId });
  });
});
