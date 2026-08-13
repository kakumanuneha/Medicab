const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema({
  userId:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userName:        { type: String, required: true },
  driverId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  driverName:      { type: String, default: null },
  driverPhone:     { type: String, default: null },
  ambulanceNumber: { type: String, default: null },
  hospitalName:    { type: String, default: null },

  status: {
    type: String,
    enum: ['pending','accepted','on_the_way','arrived','in_progress','completed','cancelled'],
    default: 'pending',
  },

  pickup:       { type: String, required: true },
  destination:  { type: String, required: true },
  pickupLat:    { type: Number, default: null },
  pickupLng:    { type: Number, default: null },
  destLat:      { type: Number, default: null },
  destLng:      { type: Number, default: null },
  patientName:  { type: String, default: '' },
  patientPhone: { type: String, default: null },
  emergency:    { type: String, default: 'general', enum: ['general','cardiac','accident','stroke','maternity','respiratory'] },
  acceptedAt:   { type: Date, default: null },
  completedAt:  { type: Date, default: null },
  cancelledAt:  { type: Date, default: null },
  cancelReason: { type: String, default: null },

  payment: {
    status:          { type: String, enum: ['pending','paid','failed','refunded'], default: 'pending' },
    method:          { type: String, default: null },
    amount:          { type: Number, default: 0 },
    baseFare:        { type: Number, default: 0 },
    distanceCharge:  { type: Number, default: 0 },
    emergencyCharge: { type: Number, default: 0 },
    distanceKm:      { type: Number, default: 0 },
    paidAt:          { type: Date, default: null },
    transactionId:   { type: String, default: null },
  },

  nearestDrivers: [{ driverId: String, name: String, distance: Number, hospitalName: String, ambulanceNumber: String }],

  trackingLog: [{
    lat: Number, lng: Number,
    who: String,
    time: { type: Date, default: Date.now },
  }],

}, { timestamps: true });

rideSchema.index({ userId: 1, status: 1 });
rideSchema.index({ driverId: 1, status: 1 });
rideSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Ride', rideSchema);
