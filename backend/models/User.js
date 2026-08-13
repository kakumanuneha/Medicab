const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name:            { type: String, required: true, trim: true },
  email:           { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:        { type: String, required: true },
  phone:           { type: String, required: true },
  role:            { type: String, enum: ['user', 'driver'], default: 'user' },

  // Driver-only fields
  ambulanceNumber: { type: String, default: null },
  hospitalName:    { type: String, default: null },
  hospitalAddress: { type: String, default: null },

  // Driver online status & location
  isOnline:        { type: Boolean, default: false },
  lastLocation: {
    lat:       { type: Number, default: null },
    lng:       { type: Number, default: null },
    updatedAt: { type: Date,   default: null },
  },
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Return user object without password
userSchema.methods.toSafeJSON = function () {
  return {
    id:              this._id,
    name:            this.name,
    email:           this.email,
    phone:           this.phone,
    role:            this.role,
    ambulanceNumber: this.ambulanceNumber,
    hospitalName:    this.hospitalName,
    hospitalAddress: this.hospitalAddress,
    isOnline:        this.isOnline,
  };
};

module.exports = mongoose.model('User', userSchema);
