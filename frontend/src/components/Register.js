import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../App';
import { Link } from 'react-router-dom';

const ROLES = [
  { id:'user',         icon:'🧑‍⚕️', label:'Patient',      desc:'Book ambulances'   },
  { id:'driver',       icon:'🚑',   label:'Driver',        desc:'Accept & drive'    },
  { id:'receptionist', icon:'💼',   label:'Receptionist',  desc:'Manage hospital'   },
];

const DEFAULT_ROOM_TYPES = [
  { type:'General Ward', pricePerDay:'800',  count:'10', description:'Standard ward with basic amenities' },
  { type:'Private Room',  pricePerDay:'2500', count:'5',  description:'Private room with attached bathroom' },
  { type:'ICU',           pricePerDay:'5000', count:'3',  description:'Intensive care with 24/7 monitoring' },
];

export default function Register() {
  const { login, hospLogin } = useAuth();
  const [role, setRole]       = useState('user');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [form, setForm] = useState({
    name:'', email:'', password:'', confirmPassword:'', phone:'',
    ambulanceNumber:'', hospitalName:'', hospitalAddress:'',
    recepHospitalName:'',
  });
  const [roomTypes, setRoomTypes] = useState(DEFAULT_ROOM_TYPES);

  const handle = e => setForm({ ...form, [e.target.name]: e.target.value });

  const addRoomType = () => setRoomTypes([...roomTypes, { type:'', pricePerDay:'', count:'1', description:'' }]);
  const removeRoomType = i => setRoomTypes(roomTypes.filter((_,idx) => idx !== i));
  const updateRoomType = (i, field, val) => {
    const updated = [...roomTypes];
    updated[i] = { ...updated[i], [field]: val };
    setRoomTypes(updated);
  };

  const totalRooms = roomTypes.reduce((s, r) => s + (parseInt(r.count) || 0), 0);

  const submit = async e => {
    e.preventDefault(); setError('');
    if (form.password !== form.confirmPassword) { setError('Passwords do not match'); return; }
    if (role === 'receptionist') {
      if (!form.recepHospitalName) { setError('Hospital name is required'); return; }
      const invalid = roomTypes.find(r => !r.type || !r.pricePerDay || parseInt(r.count) < 1);
      if (invalid) { setError('Fill in all room type fields with valid values'); return; }
    }
    setLoading(true);
    try {
      if (role === 'receptionist') {
        const res = await axios.post('/api/hospital/staff/register', {
          name: form.name, email: form.email, password: form.password,
          phone: form.phone, hospitalName: form.recepHospitalName,
          roomTypes: roomTypes.map(r => ({
            type: r.type.trim(),
            pricePerDay: parseFloat(r.pricePerDay),
            count: parseInt(r.count),
            description: r.description,
          })),
        });
        hospLogin(res.data.staff, res.data.token);
      } else {
        const res = await axios.post('/api/register', {
          name: form.name, email: form.email, password: form.password,
          phone: form.phone, role,
          ambulanceNumber: form.ambulanceNumber,
          hospitalName: form.hospitalName,
          hospitalAddress: form.hospitalAddress,
        });
        login(res.data.user, res.data.token);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally { setLoading(false); }
  };

  const btnColor = role === 'receptionist' ? '#0066FF' : 'var(--primary)';
  const btnShadow = role === 'receptionist' ? '0 4px 14px rgba(0,102,255,0.3)' : '0 4px 14px rgba(255,45,85,0.3)';

  return (
    <div className="auth-page">
      <div className="auth-split">
        {/* Hero */}
        <div className="auth-hero">
          <div className="hero-glow"></div>
          <div className="hero-icon">🚑</div>
          <div className="hero-brand">Medi<span>Cab</span></div>
          <div className="hero-tag">Emergency ambulance &amp; hospital management</div>
          <div className="hero-features">
            {ROLES.map(r => (
              <div key={r.id} className="hero-feat">
                <div className="feat-icon">{r.icon}</div>
                {r.label} — {r.desc}
              </div>
            ))}
          </div>
        </div>

        {/* Form */}
        <div className="auth-form" style={{ overflowY:'auto', maxHeight:'100vh' }}>
          <div className="auth-logo">
            <div className="logo-mark">+</div>
            <span>Medi<span style={{ color:'var(--primary)' }}>Cab</span></span>
          </div>
          <h2 className="auth-title">Create account</h2>
          <p className="auth-sub">Choose your role to get started</p>
          {error && <div className="auth-error">⚠️ {error}</div>}

          {/* Role selector */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, marginBottom:16 }}>
            {ROLES.map(r => (
              <div key={r.id}
                className={'role-option' + (role===r.id ? ' active' : '')}
                onClick={() => setRole(r.id)}
                style={{ padding:'10px 6px', textAlign:'center', cursor:'pointer' }}>
                <div style={{ fontSize:22, marginBottom:3 }}>{r.icon}</div>
                <div style={{ fontSize:11, fontWeight:700 }}>{r.label}</div>
                <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>{r.desc}</div>
              </div>
            ))}
          </div>

          <form onSubmit={submit}>
            {/* Common */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
              <div>
                <label className="form-label">Full Name</label>
                <input className="form-input" name="name" value={form.name} onChange={handle} placeholder="Your full name" required />
              </div>
              <div>
                <label className="form-label">Phone</label>
                <input className="form-input" name="phone" value={form.phone} onChange={handle} placeholder="+91 98765..." required />
              </div>
            </div>
            <label className="form-label">Email Address</label>
            <input className="form-input" name="email" type="email" value={form.email} onChange={handle} placeholder="you@email.com" required />
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
              <div>
                <label className="form-label">Password</label>
                <input className="form-input" name="password" type="password" value={form.password} onChange={handle} placeholder="••••••••" required />
              </div>
              <div>
                <label className="form-label">Confirm Password</label>
                <input className="form-input" name="confirmPassword" type="password" value={form.confirmPassword} onChange={handle} placeholder="••••••••" required />
              </div>
            </div>

            {/* Driver fields */}
            {role === 'driver' && (
              <div className="driver-fields">
                <div className="driver-fields-title">🚑 Ambulance Details</div>
                <label className="form-label">Ambulance Number</label>
                <input className="form-input" name="ambulanceNumber" value={form.ambulanceNumber} onChange={handle} placeholder="TN-01-AB-1234" required />
                <label className="form-label">Hospital Name</label>
                <input className="form-input" name="hospitalName" value={form.hospitalName} onChange={handle} placeholder="Apollo Hospital" required />
                <label className="form-label">Hospital Address</label>
                <input className="form-input" name="hospitalAddress" value={form.hospitalAddress} onChange={handle} placeholder="Greams Road, Chennai" />
              </div>
            )}

            {/* Receptionist fields */}
            {role === 'receptionist' && (
              <div className="driver-fields" style={{ borderColor:'rgba(0,102,255,0.25)', background:'rgba(0,102,255,0.04)' }}>
                <div className="driver-fields-title" style={{ color:'#0066FF' }}>🏥 Hospital Setup</div>

                <label className="form-label">Hospital Name</label>
                <input className="form-input" name="recepHospitalName" value={form.recepHospitalName}
                  onChange={handle} placeholder="e.g. Apollo Hospital, Chennai" required />

                {/* Room Types Configuration */}
                <div style={{ marginTop:12 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                    <label className="form-label" style={{ margin:0 }}>
                      Room Types &amp; Pricing &nbsp;
                      <span style={{ color:'#0066FF', fontWeight:700 }}>({totalRooms} rooms total)</span>
                    </label>
                    <button type="button" onClick={addRoomType}
                      style={{ padding:'4px 10px', background:'#0066FF', color:'white', border:'none', borderRadius:6, fontSize:11, fontWeight:700, cursor:'pointer' }}>
                      + Add Type
                    </button>
                  </div>

                  {roomTypes.map((rt, i) => (
                    <div key={i} style={{ background:'white', border:'1px solid rgba(0,102,255,0.15)', borderRadius:9, padding:11, marginBottom:8 }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                        <span style={{ fontSize:11, fontWeight:700, color:'#0066FF' }}>Room Type {i + 1}</span>
                        {roomTypes.length > 1 && (
                          <button type="button" onClick={() => removeRoomType(i)}
                            style={{ background:'none', border:'none', color:'#FF2D55', cursor:'pointer', fontSize:14, fontWeight:700 }}>✕</button>
                        )}
                      </div>
                      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr', gap:7, marginBottom:7 }}>
                        <div>
                          <label className="form-label">Type Name</label>
                          <input className="form-input" value={rt.type} onChange={e => updateRoomType(i,'type',e.target.value)}
                            placeholder="e.g. General Ward" required />
                        </div>
                        <div>
                          <label className="form-label">₹/Day</label>
                          <input className="form-input" type="number" min="0" value={rt.pricePerDay}
                            onChange={e => updateRoomType(i,'pricePerDay',e.target.value)} placeholder="800" required />
                        </div>
                        <div>
                          <label className="form-label">Count</label>
                          <input className="form-input" type="number" min="1" max="500" value={rt.count}
                            onChange={e => updateRoomType(i,'count',e.target.value)} placeholder="10" required />
                        </div>
                      </div>
                      <div>
                        <label className="form-label">Description (optional)</label>
                        <input className="form-input" value={rt.description}
                          onChange={e => updateRoomType(i,'description',e.target.value)}
                          placeholder="Brief description of this room type" />
                      </div>
                    </div>
                  ))}

                  <div style={{ background:'rgba(0,200,83,0.07)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:8, padding:'8px 11px', fontSize:11, color:'#00C853', fontWeight:600 }}>
                    ✅ {totalRooms} rooms will be automatically created when you register
                  </div>
                </div>
              </div>
            )}

            <button className="btn btn-primary" type="submit" disabled={loading}
              style={{ marginTop:12, background: btnColor, boxShadow: btnShadow }}>
              {loading ? 'Creating account...' : `→ Create ${ROLES.find(r=>r.id===role)?.label} Account`}
            </button>
          </form>

          <p className="auth-switch" style={{ marginTop:14 }}>
            Already have an account? <Link to="/login">Login here</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
