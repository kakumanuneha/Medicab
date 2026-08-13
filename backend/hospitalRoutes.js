const express = require('express');
const router  = express.Router();
const jwt     = require('jsonwebtoken');
const HospitalStaff = require('./models/HospitalStaff');
const Room          = require('./models/Room');
const Admission     = require('./models/Admission');
const Appointment   = require('./models/Appointment');

const JWT_SECRET = process.env.JWT_SECRET || 'medicab_secret';

// ── Helpers ───────────────────────────────────────────────────
const sanitize     = (s) => (typeof s === 'string' ? s.trim().slice(0, 500) : '');
const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: err.name === 'TokenExpiredError' ? 'Token expired. Please login again.' : 'Invalid token' });
  }
}

// ══════════════════════════════════════════════════════════════
//  STAFF AUTH
// ══════════════════════════════════════════════════════════════
router.post('/staff/register', async (req, res) => {
  try {
    const { name, email, password, phone, hospitalName, roomTypes } = req.body;
    if (!name || !email || !password || !phone || !hospitalName)
      return res.status(400).json({ error: 'All fields are required' });
    if (!isValidEmail(email))
      return res.status(400).json({ error: 'Invalid email format' });
    if (password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const exists = await HospitalStaff.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const staff = await HospitalStaff.create({
      name: sanitize(name),
      email: email.toLowerCase().trim(),
      password,
      phone: sanitize(phone),
      role: 'receptionist',
      hospitalName: sanitize(hospitalName),
      totalRooms: 0,
    });

    if (roomTypes && Array.isArray(roomTypes) && roomTypes.length > 0) {
      const rooms = [];
      let counter = 1;
      for (const rt of roomTypes.filter(rt => rt.type.trim().toLowerCase() !== 'icu')) {
        const count = Math.min(parseInt(rt.count) || 1, 500);
        for (let i = 0; i < count; i++) {
          rooms.push({
            hospitalName: sanitize(hospitalName),
            roomNumber:   `R-${String(counter).padStart(3,'0')}`,
            type:         sanitize(rt.type),
            pricePerDay:  Math.max(0, parseFloat(rt.pricePerDay) || 0),
            floor:        String(Math.ceil(counter / 20)),
            capacity:     1,
            status:       'available',
            description:  sanitize(rt.description || ''),
          });
          counter++;
        }
      }
      await Room.insertMany(rooms);
      await HospitalStaff.findByIdAndUpdate(staff._id, { totalRooms: rooms.length });
    }

    const token = jwt.sign(
      { id: staff._id, role: staff.role, name: staff.name, hospitalName: staff.hospitalName },
      JWT_SECRET, { expiresIn: '7d' }
    );
    res.status(201).json({ token, staff: staff.toSafeJSON() });
  } catch (err) {
    console.error('Register error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/staff/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: 'Email and password are required' });
    const staff = await HospitalStaff.findOne({ email: email.toLowerCase().trim() });
    if (!staff || !(await staff.comparePassword(password)))
      return res.status(401).json({ error: 'Invalid email or password' });
    const token = jwt.sign(
      { id: staff._id, role: staff.role, name: staff.name, hospitalName: staff.hospitalName },
      JWT_SECRET, { expiresIn: '7d' }
    );
    res.json({ token, staff: staff.toSafeJSON() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ══════════════════════════════════════════════════════════════
//  ROOMS
// ══════════════════════════════════════════════════════════════
router.get('/rooms', auth, async (req, res) => {
  try {
    const rooms = await Room.find({ hospitalName: req.user.hospitalName }).sort({ roomNumber: 1 });
    res.json(rooms);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.post('/rooms', auth, async (req, res) => {
  try {
    const { roomNumber, type, floor, capacity, pricePerDay, description } = req.body;
    if (type && type.trim().toLowerCase() === 'icu') {
      return res.status(403).json({ error: 'ICU rooms cannot be created through this portal.' });
    }
    if (!roomNumber || !type || !pricePerDay)
      return res.status(400).json({ error: 'Room number, type and price required' });
    const price = parseFloat(pricePerDay);
    if (isNaN(price) || price < 0)
      return res.status(400).json({ error: 'Invalid price' });
    const exists = await Room.findOne({ hospitalName: req.user.hospitalName, roomNumber: sanitize(roomNumber) });
    if (exists) return res.status(409).json({ error: 'Room number already exists' });
    const room = await Room.create({
      hospitalName: req.user.hospitalName,
      roomNumber:   sanitize(roomNumber),
      type:         sanitize(type),
      floor:        sanitize(floor || '1'),
      capacity:     Math.max(1, parseInt(capacity) || 1),
      pricePerDay:  price,
      description:  sanitize(description || ''),
    });
    res.status(201).json(room);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/rooms/:id', auth, async (req, res) => {
  try {
    const allowed = ['type','pricePerDay','floor','capacity','status','description','roomNumber'];
    const update  = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        update[k] = typeof req.body[k] === 'string' ? sanitize(req.body[k]) : req.body[k];
      }
    }
    if (update.status === 'occupied') delete update.status; // only admissions set occupied
    if (update.pricePerDay !== undefined) {
      update.pricePerDay = parseFloat(update.pricePerDay);
      if (isNaN(update.pricePerDay) || update.pricePerDay < 0) return res.status(400).json({ error: 'Invalid price' });
    }
    const room = await Room.findOneAndUpdate(
      { _id: req.params.id, hospitalName: req.user.hospitalName },
      update, { new: true }
    );
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json(room);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/rooms/:id', auth, async (req, res) => {
  try {
    const room = await Room.findOne({ _id: req.params.id, hospitalName: req.user.hospitalName });
    if (!room) return res.status(404).json({ error: 'Not found' });
    if (room.status === 'occupied') return res.status(400).json({ error: 'Cannot delete an occupied room' });
    await Room.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

// Room types summary
router.get('/room-types', auth, async (req, res) => {
  try {
    const rooms = await Room.find({ hospitalName: req.user.hospitalName });
    const typeMap = {};
    for (const r of rooms) {
      if (!typeMap[r.type]) typeMap[r.type] = { type: r.type, pricePerDay: r.pricePerDay, total: 0, available: 0, occupied: 0 };
      typeMap[r.type].total++;
      if (r.status === 'available') typeMap[r.type].available++;
      if (r.status === 'occupied')  typeMap[r.type].occupied++;
    }
    res.json(Object.values(typeMap));
  } catch { res.status(500).json({ error: 'Server error' }); }
});

// Bulk price update for a room type
router.put('/room-types/bulk-price', auth, async (req, res) => {
  try {
    const { type, pricePerDay, description } = req.body;
    if (!type || !pricePerDay) return res.status(400).json({ error: 'type and pricePerDay required' });
    const price = parseFloat(pricePerDay);
    if (isNaN(price) || price < 0) return res.status(400).json({ error: 'Invalid price' });
    const result = await Room.updateMany(
      { hospitalName: req.user.hospitalName, type },
      { $set: { pricePerDay: price, ...(description !== undefined ? { description: sanitize(description) } : {}) } }
    );
    res.json({ updated: result.modifiedCount });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ══════════════════════════════════════════════════════════════
//  ADMISSIONS
// ══════════════════════════════════════════════════════════════
router.get('/admissions', auth, async (req, res) => {
  try {
    const admissions = await Admission.find({ hospitalName: req.user.hospitalName })
      .populate('roomId', 'pricePerDay roomNumber type')
      .sort({ admittedAt: -1 }).limit(100);
    res.json(admissions);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.post('/admissions', auth, async (req, res) => {
  try {
    const { roomId, patientName, patientPhone, patientAge, bloodGroup, diagnosis, emergency } = req.body;
    if (!roomId || !patientName || !patientPhone)
      return res.status(400).json({ error: 'Room, patient name and phone required' });
    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.status !== 'available') return res.status(400).json({ error: 'Room is not available' });
    const admission = await Admission.create({
      patientName:  sanitize(patientName),
      patientPhone: sanitize(patientPhone),
      patientAge:   patientAge ? parseInt(patientAge) : null,
      bloodGroup:   sanitize(bloodGroup || ''),
      emergency:    emergency || 'general',
      roomId:       room._id,
      roomNumber:   room.roomNumber,
      roomType:     room.type,
      hospitalName: req.user.hospitalName,
      admittedBy:   req.user.id,
      diagnosis:    sanitize(diagnosis || ''),
    });
    await Room.findByIdAndUpdate(roomId, { status: 'occupied', occupied: room.occupied + 1 });
    res.status(201).json(admission);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Discharge with payment
router.post('/admissions/:id/discharge-pay', auth, async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    const VALID_METHODS = ['cash','upi','card','netbanking'];
    if (!VALID_METHODS.includes(paymentMethod))
      return res.status(400).json({ error: 'Invalid payment method' });

    const admission = await Admission.findById(req.params.id).populate('roomId', 'pricePerDay');
    if (!admission) return res.status(404).json({ error: 'Admission not found' });
    if (admission.hospitalName !== req.user.hospitalName)
      return res.status(403).json({ error: 'Not your hospital' });
    if (admission.status === 'discharged') return res.status(400).json({ error: 'Already discharged' });

    const room       = await Room.findById(admission.roomId);
    const daysStayed = Math.max(1, Math.ceil((Date.now() - new Date(admission.admittedAt)) / 86400000));
    const totalBill  = room ? daysStayed * room.pricePerDay : 0;
    const txnId      = 'TXN' + Date.now() + Math.floor(Math.random() * 9000 + 1000);

    admission.status       = 'discharged';
    admission.dischargedAt = new Date();
    admission.totalBill    = totalBill;
    admission.notes        = (admission.notes || '') + ` [Paid:${paymentMethod} Rs.${totalBill} Txn:${txnId}]`;
    await admission.save();

    if (room) {
      const newOcc = Math.max(0, room.occupied - 1);
      await Room.findByIdAndUpdate(room._id, { status: 'available', occupied: newOcc });
    }
    res.json({
      success: true, admission, totalBill, daysStayed,
      paymentMethod, transactionId: txnId,
      roomNumber: admission.roomNumber, roomType: admission.roomType,
      patientName: admission.patientName, paidAt: new Date(),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Simple discharge (no payment — receptionist notes)
router.post('/admissions/:id/discharge', auth, async (req, res) => {
  try {
    const admission = await Admission.findById(req.params.id);
    if (!admission) return res.status(404).json({ error: 'Admission not found' });
    if (admission.hospitalName !== req.user.hospitalName)
      return res.status(403).json({ error: 'Not your hospital' });
    if (admission.status === 'discharged') return res.status(400).json({ error: 'Already discharged' });
    const room       = await Room.findById(admission.roomId);
    const daysStayed = Math.max(1, Math.ceil((Date.now() - new Date(admission.admittedAt)) / 86400000));
    const totalBill  = room ? daysStayed * room.pricePerDay : 0;
    admission.status       = 'discharged';
    admission.dischargedAt = new Date();
    admission.totalBill    = totalBill;
    if (req.body.notes) admission.notes = sanitize(req.body.notes);
    await admission.save();
    if (room) {
      const newOcc = Math.max(0, room.occupied - 1);
      await Room.findByIdAndUpdate(room._id, { status: newOcc === 0 ? 'available' : 'occupied', occupied: newOcc });
    }
    res.json({ admission, totalBill, daysStayed });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ══════════════════════════════════════════════════════════════
//  APPOINTMENTS
// ══════════════════════════════════════════════════════════════
router.get('/appointments', auth, async (req, res) => {
  try {
    const appts = await Appointment.find({ hospitalName: req.user.hospitalName })
      .sort({ date: -1, time: 1 }).limit(200);
    res.json(appts);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.post('/appointments', auth, async (req, res) => {
  try {
    const { patientName, patientPhone, date, time, type, notes, fee } = req.body;
    if (!patientName || !date || !time)
      return res.status(400).json({ error: 'Name, date and time required' });
    // Clash detection — same slot, same hospital
    const clash = await Appointment.findOne({
      hospitalName: req.user.hospitalName, date, time, status: { $ne: 'cancelled' }
    });
    if (clash) return res.status(409).json({ error: `That time slot (${time} on ${date}) is already booked` });
    const appt = await Appointment.create({
      patientName:  sanitize(patientName),
      patientPhone: sanitize(patientPhone || ''),
      hospitalName: req.user.hospitalName,
      date, time,
      type:  type || 'consultation',
      notes: sanitize(notes || ''),
      fee:   Math.max(0, parseFloat(fee) || 0),
    });
    res.status(201).json(appt);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/appointments/:id', auth, async (req, res) => {
  try {
    const allowed = ['status','notes','fee','time','date','type','patientName','patientPhone'];
    const update  = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) update[k] = typeof req.body[k] === 'string' ? sanitize(req.body[k]) : req.body[k];
    }
    const appt = await Appointment.findOneAndUpdate(
      { _id: req.params.id, hospitalName: req.user.hospitalName },
      update, { new: true }
    );
    if (!appt) return res.status(404).json({ error: 'Not found' });
    res.json(appt);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/appointments/:id', auth, async (req, res) => {
  try {
    await Appointment.findOneAndUpdate(
      { _id: req.params.id, hospitalName: req.user.hospitalName },
      { status: 'cancelled' }
    );
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

// ══════════════════════════════════════════════════════════════
//  DASHBOARD STATS — with revenue
// ══════════════════════════════════════════════════════════════
router.get('/stats', auth, async (req, res) => {
  try {
    const hn    = req.user.hospitalName;
    const today = new Date().toISOString().split('T')[0];
    const [rooms, admissions, appts, allAdmissions] = await Promise.all([
      Room.find({ hospitalName: hn }),
      Admission.find({ hospitalName: hn, status: 'admitted' }),
      Appointment.find({ hospitalName: hn, date: today, status: { $ne: 'cancelled' } }),
      Admission.find({ hospitalName: hn, status: 'discharged', totalBill: { $gt: 0 } }),
    ]);

    // Revenue calculation
    const totalRevenue    = allAdmissions.reduce((sum, a) => sum + (a.totalBill || 0), 0);
    const apptRevenue     = await Appointment.aggregate([
      { $match: { hospitalName: hn, status: 'completed', fee: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$fee' } } },
    ]);
    const appointmentRev  = apptRevenue[0]?.total || 0;

    res.json({
      totalRooms:         rooms.length,
      availableRooms:     rooms.filter(r => r.status === 'available').length,
      occupiedRooms:      rooms.filter(r => r.status === 'occupied').length,
      maintenanceRooms:   rooms.filter(r => r.status === 'maintenance').length,
      currentPatients:    admissions.length,
      todayAppointments:  appts.length,
      totalRevenue,
      appointmentRevenue: appointmentRev,
      grandRevenue:       totalRevenue + appointmentRev,
    });
  } catch { res.status(500).json({ error: 'Server error' }); }
});

// ══════════════════════════════════════════════════════════════
//  PUBLIC ENDPOINTS (no hospital auth — for patients)
// ══════════════════════════════════════════════════════════════
router.get('/public/hospitals', async (req, res) => {
  try {
    const hospitals = await HospitalStaff.find({}).select('hospitalName').distinct('hospitalName');
    res.json(hospitals);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.get('/public/room-types/:hospitalName', async (req, res) => {
  // ICU rooms are excluded from patient-facing room type list
  try {
    const hn    = decodeURIComponent(req.params.hospitalName);
    const rooms = await Room.find({ hospitalName: hn, status: 'available' });
    const typeMap = {};
    for (const r of rooms) {
      if (!typeMap[r.type]) {
        typeMap[r.type] = { type: r.type, pricePerDay: r.pricePerDay, description: r.description || '', availableCount: 0, rooms: [] };
      }
      typeMap[r.type].availableCount++;
      typeMap[r.type].rooms.push({ _id: r._id, roomNumber: r.roomNumber, floor: r.floor });
    }
    res.json(Object.values(typeMap));
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.post('/public/rooms/book', async (req, res) => {
  try {
    const { hospitalName, roomType, patientName, patientPhone, emergency } = req.body;
    if (!hospitalName || !roomType || !patientName || !patientPhone)
      return res.status(400).json({ error: 'Hospital, room type, name and phone required' });
    // ICU rooms cannot be booked by patients
    if (roomType.trim().toLowerCase() === 'icu') {
      return res.status(403).json({ error: 'ICU rooms cannot be booked directly. Please contact the hospital reception.' });
    }
    const room = await Room.findOne({ hospitalName, type: roomType, status: 'available' });
    if (!room) return res.status(400).json({ error: `No ${roomType} rooms available right now` });
    const admission = await Admission.create({
      patientName:  sanitize(patientName),
      patientPhone: sanitize(patientPhone),
      emergency:    emergency || 'general',
      roomId:       room._id,
      roomNumber:   room.roomNumber,
      roomType:     room.type,
      hospitalName,
    });
    await Room.findByIdAndUpdate(room._id, { status: 'occupied', occupied: room.occupied + 1 });
    res.status(201).json({
      success: true, admission,
      room: { roomNumber: room.roomNumber, type: room.type, pricePerDay: room.pricePerDay, floor: room.floor },
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/public/my-room', async (req, res) => {
  try {
    const { phone } = req.query;
    if (!phone) return res.status(400).json({ error: 'Phone required' });
    const admissions = await Admission.find({ patientPhone: phone, status: 'admitted' })
      .populate('roomId').sort({ admittedAt: -1 });
    res.json(admissions);
  } catch { res.status(500).json({ error: 'Server error' }); }
});

router.post('/public/rooms/pay-and-vacate', async (req, res) => {
  try {
    const { admissionId, patientPhone, paymentMethod } = req.body;
    if (!admissionId || !patientPhone || !paymentMethod)
      return res.status(400).json({ error: 'admissionId, phone and paymentMethod required' });
    const VALID_METHODS = ['cash','upi','card','netbanking'];
    if (!VALID_METHODS.includes(paymentMethod))
      return res.status(400).json({ error: 'Invalid payment method' });
    const admission = await Admission.findById(admissionId);
    if (!admission) return res.status(404).json({ error: 'Admission not found' });
    if (admission.patientPhone !== patientPhone) return res.status(403).json({ error: 'Phone does not match' });
    if (admission.status === 'discharged') return res.status(400).json({ error: 'Already vacated' });
    const room       = await Room.findById(admission.roomId);
    const daysStayed = Math.max(1, Math.ceil((Date.now() - new Date(admission.admittedAt)) / 86400000));
    const totalBill  = room ? daysStayed * room.pricePerDay : 0;
    const txnId      = 'TXN' + Date.now() + Math.floor(Math.random() * 9000 + 1000);
    admission.status       = 'discharged';
    admission.dischargedAt = new Date();
    admission.totalBill    = totalBill;
    admission.notes        = (admission.notes || '') + ` [Paid:${paymentMethod} Rs.${totalBill} Txn:${txnId}]`;
    await admission.save();
    if (room) {
      const newOcc = Math.max(0, room.occupied - 1);
      await Room.findByIdAndUpdate(room._id, { status: 'available', occupied: newOcc });
    }
    res.json({
      success: true, admissionId,
      roomNumber: admission.roomNumber, roomType: admission.roomType,
      hospitalName: admission.hospitalName, patientName: admission.patientName,
      daysStayed, totalBill, paymentMethod, transactionId: txnId, paidAt: new Date(),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
