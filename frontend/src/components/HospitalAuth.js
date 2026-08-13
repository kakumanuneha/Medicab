import React, { useState } from 'react';
import axios from 'axios';

const DEPARTMENTS = ['Cardiology','Neurology','Orthopedics','Pediatrics','Gynecology','Emergency','General Medicine','Surgery','Radiology','Pathology','ICU','Oncology','Dermatology','Psychiatry','ENT','Ophthalmology'];
const HOSPITALS   = ['Apollo Hospital','Fortis Malar Hospital','MIOT International','Vijaya Hospital','Kauvery Hospital','Gleneagles Global','MGM Healthcare','Billroth Hospital','Dr. Rela Institute','Govt General Hospital','Stanley Medical College'];

export default function HospitalAuth({ onLogin }) {
  const [mode, setMode]       = useState('login');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [form, setForm]       = useState({
    name: '', email: '', password: '', phone: '',
    role: 'receptionist', hospitalName: '',
    department: '', specialization: '', qualification: '', experience: '', consultFee: '',
  });

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const url = mode === 'login' ? '/api/hospital/staff/login' : '/api/hospital/staff/register';
      const res = await axios.post(url, form);
      localStorage.setItem('hospital_token', res.data.token);
      localStorage.setItem('hospital_staff', JSON.stringify(res.data.staff));
      onLogin(res.data.staff, res.data.token);
    } catch (err) {
      setError((err.response && err.response.data && err.response.data.error) || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const ROLES = [
    { id:'admin',         icon:'👑', label:'Admin',        desc:'Full access'       },
    { id:'doctor',        icon:'👨‍⚕️', label:'Doctor',       desc:'Appointments & patients' },
    { id:'nurse',         icon:'👩‍⚕️', label:'Nurse',        desc:'Patient care'     },
    { id:'receptionist',  icon:'💼', label:'Receptionist', desc:'Bookings & rooms'  },
  ];

  return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(135deg,#0a1628 0%,#0d2137 50%,#0a1628 100%)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, fontFamily:'Outfit,sans-serif' }}>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', maxWidth:860, width:'100%', borderRadius:20, overflow:'hidden', boxShadow:'0 30px 80px rgba(0,0,0,0.5)' }}>

        {/* Hero Panel */}
        <div style={{ background:'linear-gradient(145deg,#0a1628,#0d3b5e)', padding:40, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', position:'relative', overflow:'hidden' }}>
          <div style={{ position:'absolute', width:300, height:300, background:'radial-gradient(circle,rgba(0,150,255,0.15) 0%,transparent 60%)', top:'50%', left:'50%', transform:'translate(-50%,-50%)', borderRadius:'50%' }}></div>
          <div style={{ fontSize:60, marginBottom:16, position:'relative', zIndex:1 }}>🏥</div>
          <div style={{ fontSize:28, fontWeight:900, color:'white', position:'relative', zIndex:1 }}>Hospital<span style={{ color:'#0099FF' }}>MS</span></div>
          <div style={{ color:'rgba(255,255,255,0.5)', fontSize:12, textAlign:'center', marginTop:8, position:'relative', zIndex:1, maxWidth:180, lineHeight:1.6 }}>Complete Hospital Management System</div>
          <div style={{ marginTop:28, display:'flex', flexDirection:'column', gap:10, position:'relative', zIndex:1, width:'100%' }}>
            {[['🛏️','Room & Bed Management'],['👨‍⚕️','Doctor Appointments'],['📋','Patient Admissions'],['👥','Staff Management']].map(([icon, label]) => (
              <div key={label} style={{ display:'flex', alignItems:'center', gap:10, fontSize:13, color:'rgba(255,255,255,0.65)' }}>
                <div style={{ width:28, height:28, background:'rgba(0,153,255,0.2)', borderRadius:7, display:'flex', alignItems:'center', justifyContent:'center', fontSize:14 }}>{icon}</div>
                {label}
              </div>
            ))}
          </div>
        </div>

        {/* Form Panel */}
        <div style={{ background:'white', padding:36, overflowY:'auto', maxHeight:'90vh' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:24 }}>
            <div style={{ width:36, height:36, background:'#0099FF', borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18 }}>🏥</div>
            <div style={{ fontSize:20, fontWeight:800, color:'#0a1628' }}>Hospital<span style={{ color:'#0099FF' }}>MS</span></div>
          </div>

          <div style={{ fontSize:22, fontWeight:800, color:'#0a1628', marginBottom:4 }}>
            {mode === 'login' ? 'Welcome back' : 'Create account'}
          </div>
          <div style={{ fontSize:13, color:'#8896B0', marginBottom:20 }}>
            {mode === 'login' ? 'Login to your hospital dashboard' : 'Register as hospital staff'}
          </div>

          {error && (
            <div style={{ background:'rgba(255,45,85,0.08)', border:'1px solid rgba(255,45,85,0.3)', borderRadius:9, padding:'10px 14px', color:'#FF2D55', fontSize:13, marginBottom:16 }}>
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={submit}>
            {mode === 'register' && (
              <>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
                  <div>
                    <label style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 }}>Full Name</label>
                    <input name="name" value={form.name} onChange={handle} placeholder="Dr. Ravi Kumar" required style={inp} />
                  </div>
                  <div>
                    <label style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 }}>Phone</label>
                    <input name="phone" value={form.phone} onChange={handle} placeholder="+91 98765..." required style={inp} />
                  </div>
                </div>

                {/* Role selector */}
                <label style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:8 }}>Your Role</label>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 }}>
                  {ROLES.map((r) => (
                    <div key={r.id} onClick={() => setForm({ ...form, role: r.id })}
                      style={{ border: form.role === r.id ? '2px solid #0099FF' : '2px solid #E4E8F0', background: form.role === r.id ? 'rgba(0,153,255,0.05)' : '#F8F9FC', borderRadius:9, padding:'9px 10px', cursor:'pointer' }}>
                      <div style={{ fontSize:20, marginBottom:3 }}>{r.icon}</div>
                      <div style={{ fontSize:12, fontWeight:700, color:'#0a1628' }}>{r.label}</div>
                      <div style={{ fontSize:10, color:'#8896B0' }}>{r.desc}</div>
                    </div>
                  ))}
                </div>

                {/* Hospital selector */}
                <label style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 }}>Hospital</label>
                <select name="hospitalName" value={form.hospitalName} onChange={handle} required style={{ ...inp, cursor:'pointer' }}>
                  <option value="">— Select your hospital —</option>
                  {HOSPITALS.map(h => <option key={h}>{h}</option>)}
                </select>

                {/* Doctor-specific fields */}
                {form.role === 'doctor' && (
                  <div style={{ background:'rgba(0,153,255,0.05)', border:'1px solid rgba(0,153,255,0.2)', borderRadius:9, padding:14, marginBottom:12 }}>
                    <div style={{ fontSize:10, fontWeight:700, color:'#0099FF', textTransform:'uppercase', letterSpacing:'.5px', marginBottom:10 }}>👨‍⚕️ Doctor Details</div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                      <div>
                        <label style={lbl}>Department</label>
                        <select name="department" value={form.department} onChange={handle} style={{ ...inp, cursor:'pointer' }}>
                          <option value="">Select</option>
                          {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={lbl}>Specialization</label>
                        <input name="specialization" value={form.specialization} onChange={handle} placeholder="e.g. Cardiologist" style={inp} />
                      </div>
                      <div>
                        <label style={lbl}>Qualification</label>
                        <input name="qualification" value={form.qualification} onChange={handle} placeholder="e.g. MBBS, MD" style={inp} />
                      </div>
                      <div>
                        <label style={lbl}>Experience (yrs)</label>
                        <input name="experience" type="number" value={form.experience} onChange={handle} placeholder="5" style={inp} />
                      </div>
                    </div>
                    <label style={lbl}>Consultation Fee (₹)</label>
                    <input name="consultFee" type="number" value={form.consultFee} onChange={handle} placeholder="500" style={inp} />
                  </div>
                )}

                {/* Nurse dept */}
                {form.role === 'nurse' && (
                  <div>
                    <label style={lbl}>Department</label>
                    <select name="department" value={form.department} onChange={handle} style={{ ...inp, cursor:'pointer' }}>
                      <option value="">Select Department</option>
                      {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                    </select>
                  </div>
                )}
              </>
            )}

            <label style={lbl}>Email Address</label>
            <input name="email" type="email" value={form.email} onChange={handle} placeholder="staff@hospital.com" required style={inp} />
            <label style={lbl}>Password</label>
            <input name="password" type="password" value={form.password} onChange={handle} placeholder="••••••••" required style={inp} />

            <button type="submit" disabled={loading}
              style={{ width:'100%', padding:'13px', background:'#0099FF', color:'white', border:'none', borderRadius:10, fontSize:15, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', marginTop:6, opacity: loading ? .7 : 1 }}>
              {loading ? '⏳ Please wait...' : (mode === 'login' ? '→ Login to Dashboard' : '→ Create Account')}
            </button>
          </form>

          <div style={{ textAlign:'center', marginTop:16, fontSize:13, color:'#8896B0' }}>
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <span onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
              style={{ color:'#0099FF', fontWeight:700, cursor:'pointer' }}>
              {mode === 'login' ? 'Register here' : 'Login'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const inp = { width:'100%', padding:'10px 12px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:8, fontSize:13, fontFamily:'Outfit,sans-serif', color:'#0a1628', marginBottom:12, outline:'none', boxSizing:'border-box' };
const lbl = { fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 };
