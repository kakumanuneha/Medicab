const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const staffSchema = new mongoose.Schema({
  name:         { type: String, required: true, trim: true },
  email:        { type: String, required: true, unique: true, lowercase: true },
  password:     { type: String, required: true, minlength: 6 },
  phone:        { type: String, required: true },
  role:         { type: String, enum: ['receptionist'], default: 'receptionist' },
  hospitalName: { type: String, required: true },
  totalRooms:   { type: Number, default: 0 },
  isActive:     { type: Boolean, default: true },
}, { timestamps: true });

staffSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
staffSchema.methods.comparePassword = function(p) { return bcrypt.compare(p, this.password); };
staffSchema.methods.toSafeJSON = function() { const o = this.toObject(); delete o.password; return o; };

module.exports = mongoose.model('HospitalStaff', staffSchema);
