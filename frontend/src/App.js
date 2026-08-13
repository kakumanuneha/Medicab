import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './components/Login';
import Register from './components/Register';
import UserDashboard from './components/UserDashboard';
import DriverDashboard from './components/DriverDashboard';
import HospitalDashboard from './components/HospitalDashboard';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// ── Error Boundary ────────────────────────────────────────────
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(err, info) { console.error('App error:', err, info); }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#F8F9FC', padding:20 }}>
          <div style={{ background:'white', borderRadius:16, padding:32, maxWidth:420, width:'100%', textAlign:'center', boxShadow:'0 8px 40px rgba(0,0,0,0.12)', border:'1px solid #E4E8F0' }}>
            <div style={{ fontSize:48, marginBottom:12 }}>🚨</div>
            <div style={{ fontSize:18, fontWeight:800, marginBottom:8, color:'#0A0E1A' }}>Something went wrong</div>
            <div style={{ fontSize:13, color:'#8896B0', marginBottom:20 }}>An unexpected error occurred. Please refresh the page.</div>
            <button onClick={() => window.location.reload()} style={{ padding:'11px 24px', background:'#FF2D55', color:'white', border:'none', borderRadius:9, fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
              🔄 Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Token expiry helper ───────────────────────────────────────
function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp * 1000 < Date.now();
  } catch { return true; }
}

export default function App() {
  const [user, setUser]           = useState(() => { try { return JSON.parse(localStorage.getItem('medicab_user')); } catch { return null; } });
  const [token, setToken]         = useState(() => localStorage.getItem('medicab_token') || '');
  const [hospUser, setHospUser]   = useState(() => { try { return JSON.parse(localStorage.getItem('hospital_staff')); } catch { return null; } });
  const [hospToken, setHospToken] = useState(() => localStorage.getItem('hospital_token') || '');

  // Auto-logout on token expiry
  useEffect(() => {
    if (token && isTokenExpired(token)) {
      logout();
    }
    if (hospToken && isTokenExpired(hospToken)) {
      hospLogout();
    }
  }, []); // eslint-disable-line

  const login = useCallback((u, t) => {
    setUser(u); setToken(t);
    localStorage.setItem('medicab_user', JSON.stringify(u));
    localStorage.setItem('medicab_token', t);
  }, []);

  const logout = useCallback(() => {
    setUser(null); setToken('');
    localStorage.removeItem('medicab_user');
    localStorage.removeItem('medicab_token');
  }, []);

  const hospLogin = useCallback((u, t) => {
    setHospUser(u); setHospToken(t);
    localStorage.setItem('hospital_staff', JSON.stringify(u));
    localStorage.setItem('hospital_token', t);
  }, []);

  const hospLogout = useCallback(() => {
    setHospUser(null); setHospToken('');
    localStorage.removeItem('hospital_staff');
    localStorage.removeItem('hospital_token');
  }, []);

  return (
    <ErrorBoundary>
      <AuthContext.Provider value={{ user, token, login, logout, hospUser, hospToken, hospLogin, hospLogout }}>
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <BrowserRouter>
          <Routes>
            <Route path="/login"    element={hospUser ? <Navigate to="/hospital" /> : user ? <Navigate to="/" /> : <Login />} />
            <Route path="/register" element={hospUser ? <Navigate to="/hospital" /> : user ? <Navigate to="/" /> : <Register />} />
            <Route path="/"         element={!user ? <Navigate to="/login" /> : user.role === 'driver' ? <DriverDashboard /> : <UserDashboard />} />
            <Route path="/hospital" element={hospUser ? <HospitalDashboard /> : <Navigate to="/login" />} />
            <Route path="/hospital/login" element={<Navigate to="/login" />} />
            <Route path="*"         element={<Navigate to="/" />} />
          </Routes>
        </BrowserRouter>
      </AuthContext.Provider>
    </ErrorBoundary>
  );
}
