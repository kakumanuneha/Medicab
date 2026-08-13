const mongoose = require('mongoose');
const roomSchema = new mongoose.Schema({
  hospitalName: { type: String, required: true },
  roomNumber:   { type: String, required: true },
  type:         { type: String, required: true },   // free text — receptionist defines
  floor:        { type: String, default: '1' },
  capacity:     { type: Number, default: 1 },
  occupied:     { type: Number, default: 0 },
  status:       { type: String, enum: ['available','occupied','maintenance','reserved'], default: 'available' },
  pricePerDay:  { type: Number, required: true },
  description:  { type: String, default: '' },
}, { timestamps: true });
module.exports = mongoose.model('Room', roomSchema);
