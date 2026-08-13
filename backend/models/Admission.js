const mongoose = require('mongoose');

const admissionSchema = new mongoose.Schema({
  patientName:   { type: String, required: true },
  patientAge:    { type: Number },
  patientPhone:  { type: String },
  patientEmail:  { type: String },
  bloodGroup:    { type: String },
  emergency:     { type: String, default: 'general' },
  roomId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
  roomNumber:    { type: String },
  roomType:      { type: String },
  hospitalName:  { type: String },
  doctorId:      { type: mongoose.Schema.Types.ObjectId, ref: 'HospitalStaff' },
  doctorName:    { type: String },
  admittedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'HospitalStaff' },
  admittedAt:    { type: Date, default: Date.now },
  dischargedAt:  { type: Date, default: null },
  status:        { type: String, enum: ['admitted','discharged','transferred'], default: 'admitted' },
  diagnosis:     { type: String, default: '' },
  notes:         { type: String, default: '' },
  rideId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Ride', default: null },
  totalBill:     { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('Admission', admissionSchema);
