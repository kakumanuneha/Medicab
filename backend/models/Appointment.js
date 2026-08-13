const mongoose = require('mongoose');
const apptSchema = new mongoose.Schema({
  patientName:  { type: String, required: true },
  patientPhone: { type: String, default: '' },
  hospitalName: { type: String, required: true },
  date:         { type: String, required: true },
  time:         { type: String, required: true },
  type:         { type: String, enum:['consultation','follow-up','emergency','procedure','checkup'], default:'consultation' },
  status:       { type: String, enum:['scheduled','completed','cancelled'], default:'scheduled' },
  fee:          { type: Number, default: 0 },
  notes:        { type: String, default: '' },
}, { timestamps: true });
module.exports = mongoose.model('Appointment', apptSchema);
