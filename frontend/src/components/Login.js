import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../App';
import { Link } from 'react-router-dom';

export default function Login() {
  const { login, hospLogin } = useAuth();
  const [tab, setTab]         = useState('medicab');
  const [form, setForm]       = useState({ email:'', password:'' });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const handle = e => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async e => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      if (tab === 'hospital') {
        const res = await axios.post('/api/hospital/staff/login', form);
        hospLogin(res.data.staff, res.data.token);
      } else {
        const res = await axios.post('/api/login', form);
        login(res.data.user, res.data.token);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Check your credentials.');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="auth-split">
        <div className="auth-hero">
          <div className="hero-glow"></div>
          <div className="hero-icon">🚑</div>
          <div className="hero-brand">Medi<span>Cab</span></div>
          <div className="hero-tag">Fast, reliable emergency ambulance booking</div>
          <div className="hero-features">
            {[['📍','Live GPS Tracking'],['⚡','Instant Driver Dispatch'],
              ['🏥','Hospital Room Booking'],['💳','Integrated Payments'],
              ['💬','Driver Chat & Call']].map(([i,l]) => (
              <div key={l} className="hero-feat"><div className="feat-icon">{i}</div>{l}</div>
            ))}
          </div>
        </div>

        <div className="auth-form">
          <div className="auth-logo"><div className="logo-mark">+</div><span>Medi<span style={{ color:'var(--primary)' }}>Cab</span></span></div>
          <h2 className="auth-title">Welcome back</h2>
          <p className="auth-sub">Login to your account</p>

          {/* Tab toggle */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:20 }}>
            {[
              { id:'medicab', icon:'🚑', label:'Patient / Driver', sub:'MediCab account' },
              { id:'hospital', icon:'💼', label:'Receptionist',    sub:'Hospital account' },
            ].map(t => (
              <div key={t.id} onClick={() => { setTab(t.id); setError(''); }}
                style={{ border:'2px solid ' + (tab===t.id ? (t.id==='hospital' ? '#0066FF' : 'var(--primary)') : 'var(--border)'),
                  background: tab===t.id ? (t.id==='hospital' ? 'rgba(0,102,255,0.05)' : 'rgba(255,45,85,0.05)') : 'var(--bg)',
                  borderRadius:10, padding:'12px 8px', textAlign:'center', cursor:'pointer' }}>
                <div style={{ fontSize:24, marginBottom:4 }}>{t.icon}</div>
                <div style={{ fontSize:13, fontWeight:700,
                  color: tab===t.id ? (t.id==='hospital' ? '#0066FF' : 'var(--primary)') : 'var(--text)' }}>
                  {t.label}
                </div>
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{t.sub}</div>
              </div>
            ))}
          </div>

          {error && <div className="auth-error">⚠️ {error}</div>}

          <form onSubmit={submit}>
            <label className="form-label">Email Address</label>
            <input className="form-input" name="email" type="email" value={form.email} onChange={handle} placeholder="you@email.com" required />
            <label className="form-label" style={{ marginTop:10 }}>Password</label>
            <input className="form-input" name="password" type="password" value={form.password} onChange={handle} placeholder="••••••••" required />
            <button className="btn btn-primary" type="submit" disabled={loading}
              style={{ marginTop:14,
                background: tab==='hospital' ? '#0066FF' : 'var(--primary)',
                boxShadow: tab==='hospital' ? '0 4px 14px rgba(0,102,255,0.3)' : '0 4px 14px rgba(255,45,85,0.3)' }}>
              {loading ? 'Logging in...' : `→ Login as ${tab==='hospital' ? 'Receptionist' : 'Patient / Driver'}`}
            </button>
          </form>

          <div style={{ background:'var(--bg3)', borderRadius:9, padding:'10px 13px', marginTop:14, fontSize:12, color:'var(--text2)' }}>
            <div style={{ fontWeight:700, marginBottom:5, fontSize:11, textTransform:'uppercase', letterSpacing:'.4px', color:'var(--text3)' }}>Who logs in where?</div>
            <div style={{ marginBottom:3 }}>🧑‍⚕️ <strong>Patients</strong> — Patient / Driver tab</div>
            <div style={{ marginBottom:3 }}>🚑 <strong>Drivers</strong> — Patient / Driver tab</div>
            <div>💼 <strong>Receptionists</strong> — Receptionist tab</div>
          </div>

          <p className="auth-switch" style={{ marginTop:14 }}>
            Don't have an account? <Link to="/register">Register here</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
