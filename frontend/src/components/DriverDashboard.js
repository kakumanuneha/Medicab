import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { useAuth } from '../App';
import LiveMap from './LiveMap';
import RealTimeChat from './RealTimeChat';


let socket = null;

const fmt     = (n) => '₹' + (n||0).toLocaleString('en-IN');
const fmtDate = (d) => d ? new Date(d).toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }) : '—';

function Toast({ msg, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 6000); return () => clearTimeout(t); }, [onClose]);
  if (!msg) return null;
  return (
    <div className={'toast '+(msg.type||'')} role="alert" aria-live="assertive">
      <div className="toast-title">{msg.title}</div>
      <div className="toast-body">{msg.body}</div>
    </div>
  );
}

function PaymentPopup({ data, onClose }) {
  if (!data) return null;
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} role="dialog" aria-modal="true" aria-label="Payment received">
      <div style={{ background:'white', borderRadius:20, padding:32, maxWidth:360, width:'100%', textAlign:'center', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ fontSize:60, marginBottom:16 }}>💰</div>
        <div style={{ fontSize:22, fontWeight:900, color:'var(--green)', marginBottom:8 }}>Payment Received!</div>
        <div style={{ fontSize:36, fontWeight:900, color:'var(--text)', marginBottom:16 }}>{fmt(data.amount)}</div>
        <div style={{ background:'var(--bg3)', borderRadius:10, padding:'12px 16px', marginBottom:20, fontSize:13 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
            <span style={{ color:'var(--text3)' }}>Method</span>
            <span style={{ fontWeight:700, textTransform:'uppercase' }}>{data.method}</span>
          </div>
          <div style={{ display:'flex', justifyContent:'space-between' }}>
            <span style={{ color:'var(--text3)' }}>Transaction ID</span>
            <span style={{ fontWeight:600, fontFamily:'monospace', fontSize:11 }}>{data.transactionId}</span>
          </div>
        </div>
        <button onClick={onClose} style={{ width:'100%', padding:'12px', background:'var(--green)', color:'white', border:'none', borderRadius:10, fontSize:15, fontWeight:700, cursor:'pointer' }}>✓ Got it</button>
      </div>
    </div>
  );
}


function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371, toRad = x => x * Math.PI / 180;
  const dLat = toRad(lat2-lat1), dLng = toRad(lng2-lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLng/2)**2;
  return (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))).toFixed(2);
}

function getEmergencyCharge(emergency) {
  if (['cardiac','stroke'].includes(emergency)) return 300;
  if (emergency === 'accident') return 250;
  if (['maternity','respiratory'].includes(emergency)) return 200;
  return 0;
}

function EndRideModal({ ride, onConfirm, onCancel, loading }) {
  const autoDistance = (ride.pickupLat && ride.pickupLng && ride.destLat && ride.destLng)
    ? haversineKm(parseFloat(ride.pickupLat), parseFloat(ride.pickupLng), parseFloat(ride.destLat), parseFloat(ride.destLng))
    : null;
  const [distanceKm, setDistanceKm] = useState(autoDistance || '');
  const [autoCalc] = useState(!!autoDistance);
  if (!ride) return null;
  const dist = parseFloat(distanceKm) || 0;
  const base = 100, distCharge = Math.ceil(dist) * 25, emergency = getEmergencyCharge(ride.emergency);
  const total = base + distCharge + emergency;

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9998, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} role="dialog" aria-modal="true" aria-label="End ride">
      <div style={{ background:'white', borderRadius:20, padding:28, maxWidth:400, width:'100%', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ fontSize:28, marginBottom:12 }}>🏁 End Ride</div>
        <div style={{ fontSize:15, fontWeight:700, marginBottom:4 }}>{ride.patientName}</div>
        <div style={{ fontSize:13, color:'var(--text2)', marginBottom:16 }}>{ride.pickup} → {ride.destination}</div>
        <label style={{ fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'var(--text2)', display:'block', marginBottom:6 }}>Distance Travelled (km)</label>
        {autoCalc ? (
          <div style={{ background:'rgba(0,200,83,0.08)', border:'1.5px solid rgba(0,200,83,0.3)', borderRadius:9, padding:'12px 14px', marginBottom:8, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
            <div>
              <div style={{ fontSize:18, fontWeight:900, color:'#00C853' }}>{distanceKm} km</div>
              <div style={{ fontSize:11, color:'#4A5568', marginTop:2 }}>📡 Auto-calculated from GPS</div>
            </div>
            <div style={{ fontSize:28 }}>📍</div>
          </div>
        ) : (
          <>
            <div style={{ background:'rgba(255,179,0,0.08)', border:'1px solid rgba(255,179,0,0.3)', borderRadius:8, padding:'9px 12px', marginBottom:10, fontSize:12, color:'#FFB300', fontWeight:500 }}>
              ⚠️ GPS coordinates not available — please enter distance manually
            </div>
            <input type="number" min="0.1" step="0.1" placeholder="e.g. 5.2" value={distanceKm} onChange={e => setDistanceKm(e.target.value)} aria-label="Distance in kilometers"
              style={{ width:'100%', padding:'11px 14px', background:'#F8F9FC', border:'1.5px solid #E4E8F0', borderRadius:9, fontSize:15, fontFamily:'Outfit,sans-serif', marginBottom:8, outline:'none' }} />
          </>
        )}
        {dist > 0 && (
          <div style={{ background:'rgba(255,45,85,.05)', border:'1px solid rgba(255,45,85,.2)', borderRadius:10, padding:'14px', marginBottom:16, fontSize:13 }}>
            <div style={{ fontWeight:700, color:'#FF2D55', marginBottom:10 }}>💰 Fare Breakdown</div>
            {[['Base Fare', base], ['Distance ('+distanceKm+' km × ₹25)', distCharge]].map(([l,v]) => (
              <div key={l} style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                <span style={{ color:'#8896B0' }}>{l}</span><span style={{ fontWeight:600 }}>{fmt(v)}</span>
              </div>
            ))}
            {emergency > 0 && (
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                <span style={{ color:'#8896B0' }}>Emergency ({ride.emergency})</span><span style={{ fontWeight:600 }}>{fmt(emergency)}</span>
              </div>
            )}
            <div style={{ borderTop:'1px solid #E4E8F0', marginTop:8, paddingTop:10, display:'flex', justifyContent:'space-between' }}>
              <span style={{ fontWeight:800, fontSize:15 }}>Total</span>
              <span style={{ fontWeight:900, color:'#FF2D55', fontSize:22 }}>{fmt(total)}</span>
            </div>
          </div>
        )}
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={onCancel} style={{ flex:1, padding:'12px', background:'white', border:'1.5px solid #E4E8F0', borderRadius:10, fontSize:14, fontWeight:600, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>Cancel</button>
          <button onClick={() => onConfirm(distanceKm)} disabled={!distanceKm || dist <= 0 || loading}
            style={{ flex:2, padding:'12px', background:'#FF2D55', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', opacity:(!distanceKm||loading)?.6:1 }}>
            {loading ? 'Ending...' : `🏁 End & Bill (${dist > 0 ? fmt(total) : '...'})`}
          </button>
        </div>
      </div>
    </div>
  );
}

const STATUS_FLOW = {
  accepted:   { next:'on_the_way',  label:'🚗 Start Driving to Patient' },
  on_the_way: { next:'arrived',     label:'📍 I Have Arrived'           },
  arrived:    { next:'in_progress', label:'🚑 Begin Transport'          },
};
const STATUS_LABELS = { pending:'Pending', accepted:'Accepted', on_the_way:'On the Way', arrived:'Arrived', in_progress:'In Progress', completed:'Completed', cancelled:'Cancelled' };

export default function DriverDashboard() {
  const { user, token, logout } = useAuth();
  const [pending,         setPending]         = useState([]);
  const [myRides,         setMyRides]         = useState([]);
  const [toast,           setToast]           = useState(null);
  const [loading,         setLoading]         = useState(true);
  const [tab,             setTab]             = useState('available');
  const [myLocation,      setMyLocation]      = useState(null);
  const [patientLocation, setPatientLocation] = useState(null);
  const [showEndModal,    setShowEndModal]    = useState(false);
  const [endingRide,      setEndingRide]      = useState(false);
  const [paymentPopup,    setPaymentPopup]    = useState(null);
  const [showChat,        setShowChat]        = useState(false);
  const [chatUnread,      setChatUnread]      = useState(0);
  const [connected,       setConnected]       = useState(false);
  const [totalEarnings,   setTotalEarnings]   = useState(0);
  const locationWatchRef = useRef(null);

  // ── Real-time voice call ──────────────────────────────────
  const activeRideForCall = myRides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
  // const call = useRealTimeCall({ socket, user, ride: activeRideForCall, role: 'driver' });

  const notify = useCallback((title, body, type='') => setToast({ title, body, type }), []);

  const fetchData = useCallback(async () => {
    try {
      const [p, m, s] = await Promise.all([
        axios.get('/api/rides/pending', { headers: { Authorization:`Bearer ${token}` } }),
        axios.get('/api/rides/my',      { headers: { Authorization:`Bearer ${token}` } }),
        axios.get('/api/stats',         { headers: { Authorization:`Bearer ${token}` } }),
      ]);
      setPending(p.data);
      // Handle paginated response
      setMyRides(Array.isArray(m.data) ? m.data : m.data.rides || []);
      setTotalEarnings(s.data.totalEarnings || 0);
    } catch (e) {
      if (e.response?.status === 401) logout();
    } finally { setLoading(false); }
  }, [token, logout]);

  const broadcastLocation = useCallback((lat, lng) => {
    if (!socket) return;
    setMyLocation({ lat, lng });
    const activeRide = myRides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
    socket.emit('driver_location_update', { driverId:user.id, rideId:activeRide?._id || null, lat, lng });
  }, [myRides, user.id]);

  const getLocation = useCallback(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => broadcastLocation(pos.coords.latitude, pos.coords.longitude),
      (err) => console.log('Location error:', err.message),
      { enableHighAccuracy:true }
    );
  }, [broadcastLocation]);

  const setupSocket = useCallback(() => {
    if (!socket) return;
    socket.on('connect',    () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('new_ride_request', (ride) => {
      setPending((prev) => prev.find(r => r._id === ride._id) ? prev : [ride, ...prev]);
      const dist = ride.distanceFromDriver ? ` (${ride.distanceFromDriver} km away)` : '';
      notify('🚨 New Request!', `${ride.patientName} — ${ride.emergency}${dist}`, 'warning');
    });
    socket.on('ride_taken',       (rideId) => setPending((prev) => prev.filter(r => r._id !== rideId)));
    socket.on('ride_cancelled', ({ rideId }) => {
      fetchData();
      notify('🚫 Ride Cancelled', 'The patient has cancelled this ride. You are now available for new requests.', 'warning');
      // Make driver available again immediately in UI
      setMyRides(prev => prev.map(r => r._id === rideId ? { ...r, status: 'cancelled' } : r));
    });
    socket.on('patient_location', ({ lat, lng }) => setPatientLocation({ lat, lng }));
    socket.on('payment_received', (data) => { setPaymentPopup(data); fetchData(); });
    socket.on('chat_message', (msg) => { if (msg.senderRole === 'user' && msg.rideId) setChatUnread(n => n+1); });
  }, [notify, fetchData]);

  useEffect(() => {
    fetchData();
    const initSocket = (lat = 0, lng = 0) => {
      socket = io(window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin);
      socket.emit('register_driver', { driverId:user.id, lat, lng });
      setupSocket();
    };
    navigator.geolocation?.getCurrentPosition(
      (pos) => { const { latitude:lat, longitude:lng } = pos.coords; setMyLocation({ lat, lng }); initSocket(lat, lng); },
      () => initSocket()
    );
    locationWatchRef.current = setInterval(getLocation, 8000);
    return () => { socket?.disconnect(); clearInterval(locationWatchRef.current); };
  }, []); // eslint-disable-line

  const acceptRide = async (rideId) => {
    try {
      await axios.post(`/api/rides/${rideId}/accept`, {}, { headers: { Authorization:`Bearer ${token}` } });
      notify('✅ Ride Accepted!', 'Head to the patient pickup location.', 'success');
      fetchData(); setTab('active');
    } catch (err) { notify('Error', err.response?.data?.error || 'Could not accept', 'error'); }
  };

  const updateStatus = async (rideId, status) => {
    try {
      await axios.post(`/api/rides/${rideId}/status`, { status }, { headers: { Authorization:`Bearer ${token}` } });
      fetchData();
    } catch { notify('Error', 'Status update failed', 'error'); }
  };

  const endRide = async (distanceKm) => {
    const activeRide = myRides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
    if (!activeRide) return;
    setEndingRide(true);
    try {
      const res = await axios.post(`/api/rides/${activeRide._id}/end`, { distanceKm }, { headers: { Authorization:`Bearer ${token}` } });
      notify('🏁 Ride Ended!', `Bill: ${fmt(res.data.fare.total)}. Awaiting payment.`, 'success');
      setShowEndModal(false); fetchData(); setTab('history');
    } catch (err) { notify('Error', err.response?.data?.error || 'Could not end ride', 'error'); }
    finally { setEndingRide(false); }
  };

  const activeRide      = myRides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
  const completedRides  = myRides.filter(r => r.status === 'completed');
  const paidRides       = completedRides.filter(r => r.payment?.status === 'paid');

  return (
    <div className="dashboard" id="main-content">
      {showEndModal && <EndRideModal ride={activeRide} onConfirm={endRide} onCancel={() => setShowEndModal(false)} loading={endingRide} />}
      {paymentPopup && <PaymentPopup data={paymentPopup} onClose={() => setPaymentPopup(null)} />}
      {/* Phone calls disabled */}
      {showChat && activeRide && (
        <RealTimeChat
          socket={socket}
          ride={activeRide}
          user={user}
          role="driver"
          onClose={() => { setShowChat(false); setChatUnread(0); }}
          onStartCall={() => { setShowChat(false); call.startCall(); }}
          callAvailable={call.isIdle}
        />
      )}

      <nav className="topbar" role="navigation" aria-label="Driver navigation">
        <div className="topbar-logo">
          <div className="logo-mark" aria-hidden="true">+</div>
          <span>Medi<span style={{ color:'var(--primary)' }}>Cab</span></span>
        </div>
        <div className="topbar-right">
          <span className={`conn-indicator ${connected?'conn-online':'conn-offline'}`}>
            <span className="conn-dot" aria-hidden="true" />
            {connected ? 'Live' : 'Offline'}
          </span>
          <div className="user-chip">
            <div className="user-avatar" style={{ background:'var(--green)' }} aria-hidden="true">{user.name[0].toUpperCase()}</div>
            <span className="user-name">{user.name}</span>
          </div>
          {user.ambulanceNumber && <span className="info-chip">🚑 {user.ambulanceNumber}</span>}
          <span className="badge badge-driver">Driver</span>
          <button className="btn btn-outline btn-sm" onClick={logout} aria-label="Logout">Logout</button>
        </div>
      </nav>

      <main className="dash-body">
        {toast && <Toast msg={toast} onClose={() => setToast(null)} />}

        {/* Stats */}
        <div className="stats-row" role="region" aria-label="Driver statistics">
          {[
            { num:pending.length,       label:'Available',  accent:'var(--yellow)' },
            { num:activeRide ? 1 : 0,   label:'Active',     accent:'var(--blue)'   },
            { num:completedRides.length, label:'Completed',  accent:'var(--green)'  },
            { num:myRides.length,        label:'Total',      accent:'var(--primary)'},
          ].map(({ num, label, accent }) => (
            <div className="stat-card" key={label} style={{ '--accent':accent }}>
              <div className="stat-num">{num}</div>
              <div className="stat-label">{label}</div>
            </div>
          ))}
        </div>

        {/* Earnings badge */}
        {totalEarnings > 0 && (
          <div className="earnings-badge" style={{ marginBottom:14 }} role="region" aria-label="Total earnings">
            <div style={{ fontSize:28 }}>💰</div>
            <div>
              <div className="earnings-amount">{fmt(totalEarnings)}</div>
              <div className="earnings-label">Total Earnings ({paidRides.length} paid rides)</div>
            </div>
          </div>
        )}

        {/* Hospital / GPS bar */}
        {user.hospitalName && (
          <div className="location-bar" style={{ background:'var(--green-bg)', borderColor:'rgba(0,200,83,0.2)', color:'var(--green)', marginBottom:14 }}>
            🏥 <strong style={{ marginLeft:4 }}>{user.hospitalName}</strong>
            {myLocation && <span style={{ marginLeft:16, opacity:.7 }}>📡 {myLocation.lat.toFixed(4)}, {myLocation.lng.toFixed(4)}</span>}
          </div>
        )}

        {/* Active Ride Banner */}
        {activeRide && (
          <div className="active-banner" role="region" aria-label="Active ride">
            <div className="active-pulse"><span className="pulse-dot" aria-hidden="true"></span>Active Ride</div>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:12, marginBottom:14 }}>
              <div>
                <div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>Patient: <strong>{activeRide.patientName}</strong></div>
                <div className="ride-route" style={{ background:'white', marginBottom:0 }}>
                  <div className="route-row"><span className="route-dot dot-green" aria-hidden="true"></span>📍 {activeRide.pickup}</div>
                  <div className="route-row"><span className="route-dot dot-red" aria-hidden="true"></span>🏥 {activeRide.destination}</div>
                </div>
              </div>
              <div style={{ textAlign:'right' }}>
                <span className={`badge badge-${activeRide.status}`} style={{ display:'block', marginBottom:8 }}>{STATUS_LABELS[activeRide.status]}</span>
                <span className="info-chip">⚠️ {activeRide.emergency}</span>
              </div>
            </div>
            <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
              {STATUS_FLOW[activeRide.status] && (
                <button className="btn btn-primary btn-sm" onClick={() => updateStatus(activeRide._id, STATUS_FLOW[activeRide.status].next)}>
                  {STATUS_FLOW[activeRide.status].label}
                </button>
              )}
              {['in_progress','arrived','on_the_way','accepted'].includes(activeRide.status) && (
                <button onClick={() => setShowEndModal(true)}
                  style={{ padding:'8px 18px', background:'#FF2D55', color:'white', border:'none', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', boxShadow:'0 4px 12px rgba(255,45,85,0.3)' }}>
                  🏁 End Ride & Bill Patient
                </button>
              )}
              <button className="btn btn-outline btn-sm" onClick={() => setTab('map')}>📍 Map</button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="tabs" role="tablist" aria-label="Driver sections">
          {[
            ['available', `🔔 Available (${pending.length})`],
            ['active',    '🚑 Active'],
            ['map',       '📍 Map'],
            ['history',   '📋 History'],
          ].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab===id} className={`tab ${tab===id?'active':''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {/* ── AVAILABLE TAB ── */}
        {tab === 'available' && (
          <div className="card" role="tabpanel" aria-label="Available ride requests">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-yellow" aria-hidden="true">🔔</div>Ride Requests</div>
              <button className="btn btn-outline btn-sm" onClick={fetchData} aria-label="Refresh ride requests">🔄 Refresh</button>
            </div>
            {loading ? (
              <div className="loading-wrap"><div className="spinner" role="status" aria-label="Loading requests"></div></div>
            ) : pending.length === 0 ? (
              <div className="empty">
                <div className="empty-icon">📡</div>
                <div className="empty-title">No pending requests</div>
                <div className="empty-sub">Stay online — new requests appear here automatically</div>
              </div>
            ) : (
              <div className="ride-list" role="list">
                {pending.map((ride) => (
                  <div key={ride._id} className="ride-card" role="listitem">
                    <div className="ride-top">
                      <span className="ride-id">#{ride._id?.slice(0,8)}</span>
                      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                        {ride.distanceFromDriver && <span className="distance-badge">{ride.distanceFromDriver} km</span>}
                        <span className="badge badge-pending">Pending</span>
                      </div>
                    </div>
                    <div className="ride-route">
                      <div className="route-row"><span className="route-dot dot-green" aria-hidden="true"></span>{ride.pickup}</div>
                      <div className="route-row"><span className="route-dot dot-red" aria-hidden="true"></span>{ride.destination}</div>
                    </div>
                    <div className="ride-footer" style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', flexWrap:'wrap', gap:8 }}>
                      <div>
                        <div className="ride-meta-text">Patient: <strong>{ride.patientName}</strong></div>
                        <div className="ride-meta-text" style={{ marginTop:4 }}>
                          <span style={{ color:'var(--primary)', fontWeight:600 }}>⚠️ {ride.emergency}</span>
                          &nbsp;•&nbsp; {fmtDate(ride.createdAt)}
                        </div>
                      </div>
                      {!activeRide && (
                        <button onClick={() => acceptRide(ride._id)}
                          style={{ padding:'9px 20px', background:'var(--green)', color:'white', border:'none', borderRadius:9, fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', boxShadow:'0 3px 10px rgba(0,200,83,0.3)' }}>
                          ✓ Accept Ride
                        </button>
                      )}
                      {activeRide && <span style={{ fontSize:11, color:'var(--text3)' }}>Finish current ride first</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── ACTIVE TAB ── */}
        {tab === 'active' && (
          <div className="card" role="tabpanel" aria-label="Current active ride">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-red" aria-hidden="true">🚑</div>Current Ride</div>
            </div>
            {!activeRide ? (
              <div className="empty"><div className="empty-icon">✅</div><div className="empty-title">No active ride</div><div className="empty-sub">Accept a ride from the Available tab</div></div>
            ) : (
              <div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:16 }}>
                  {[['Patient',activeRide.patientName],['Emergency',activeRide.emergency],['Pickup',activeRide.pickup],['Destination',activeRide.destination]].map(([k,v]) => (
                    <div key={k} style={{ background:'var(--bg3)', borderRadius:8, padding:'12px 14px' }}>
                      <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', marginBottom:4 }}>{k}</div>
                      <div style={{ fontSize:13, fontWeight:600, textTransform:k==='Emergency'?'capitalize':'none' }}>{v}</div>
                    </div>
                  ))}
                </div>
                {activeRide.patientPhone && (
                  <div style={{ background:'var(--bg3)', borderRadius:9, padding:'10px 13px', marginBottom:14, display:'flex', alignItems:'center', gap:10 }}>
                    <div style={{ flex:1, fontSize:13 }}>📞 {activeRide.patientPhone}</div>
                    
                  </div>
                )}
                <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
                  {STATUS_FLOW[activeRide.status] && (
                    <button className="btn btn-primary" onClick={() => updateStatus(activeRide._id, STATUS_FLOW[activeRide.status].next)}>
                      {STATUS_FLOW[activeRide.status].label}
                    </button>
                  )}
                  <button onClick={() => { setShowChat(true); setChatUnread(0); }}
                    style={{ position:'relative', padding:'12px 20px', background:'#0a1628', color:'white', border:'none', borderRadius:9, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', display:'flex', alignItems:'center', gap:7 }}>
                    💬 Chat
                    {chatUnread > 0 && (
                      <span style={{ position:'absolute', top:-6, right:-6, background:'#FF2D55', color:'white', borderRadius:'50%', width:20, height:20, fontSize:11, fontWeight:800, display:'flex', alignItems:'center', justifyContent:'center' }} aria-label={`${chatUnread} unread`}>
                        {chatUnread}
                      </span>
                    )}
                  </button>
                  <button onClick={() => setShowEndModal(true)}
                    style={{ padding:'12px 20px', background:'#FF2D55', color:'white', border:'none', borderRadius:9, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
                    🏁 End Ride & Bill
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── MAP TAB ── */}
        {tab === 'map' && (
          <div className="card" role="tabpanel" aria-label="Live map">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-blue" aria-hidden="true">📍</div>Live Map</div>
            </div>
            {(myLocation || patientLocation) ? (
              <LiveMap userLat={patientLocation?.lat} userLng={patientLocation?.lng} driverLat={myLocation?.lat} driverLng={myLocation?.lng} height={400} />
            ) : (
              <div className="empty"><div className="empty-icon">🗺️</div><div className="empty-title">Waiting for GPS</div><div className="empty-sub">Enable location to see live map</div></div>
            )}
            <div style={{ marginTop:12, fontSize:12, color:'var(--text3)', display:'flex', gap:16 }}>
              <span>🔵 Patient</span><span>🔴 You (Ambulance)</span>
            </div>
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === 'history' && (
          <div className="card" role="tabpanel" aria-label="Ride history">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-green" aria-hidden="true">📋</div>Ride History</div>
              <button className="btn btn-outline btn-sm" onClick={fetchData} aria-label="Refresh history">🔄 Refresh</button>
            </div>
            {myRides.length === 0 ? (
              <div className="empty"><div className="empty-icon">🚑</div><div className="empty-title">No rides yet</div><div className="empty-sub">Accepted rides will appear here</div></div>
            ) : (
              <div className="ride-list" role="list">
                {myRides.map((ride) => (
                  <div key={ride._id} className="ride-card" role="listitem"
                    style={{
                      borderLeft: ride.status === 'cancelled' ? '3px solid #ccc' :
                                  ride.status === 'completed' && ride.payment?.status === 'paid' ? '3px solid var(--green)' :
                                  ride.status === 'completed' ? '3px solid var(--yellow)' : undefined,
                      opacity: ride.status === 'cancelled' ? 0.75 : 1,
                    }}>
                    <div className="ride-top">
                      <span className="ride-id">#{ride._id?.slice(0,8)}</span>
                      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                        {ride.payment?.status === 'paid' && <span style={{ background:'var(--green-bg)', color:'var(--green)', fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:20 }}>💰 {fmt(ride.payment.amount)}</span>}
                        {ride.payment?.status === 'pending' && ride.status === 'completed' && <span style={{ background:'var(--yellow-bg)', color:'var(--yellow)', fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:20 }}>⏳ Awaiting Payment</span>}
                        <span className={`badge badge-${ride.status}`}>{STATUS_LABELS[ride.status]}</span>
                      </div>
                    </div>
                    <div className="ride-route">
                      <div className="route-row"><span className="route-dot dot-green" aria-hidden="true"></span>{ride.pickup}</div>
                      <div className="route-row"><span className="route-dot dot-red" aria-hidden="true"></span>{ride.destination}</div>
                    </div>
                    <div className="ride-meta-text" style={{ display:'flex', gap:5, flexWrap:'wrap', alignItems:'center' }}>
                      <span>Patient: <strong>{ride.patientName}</strong></span>
                      <span style={{ color:'var(--border)' }}>•</span>
                      <span>⚠️ {ride.emergency}</span>
                      <span style={{ color:'var(--border)' }}>•</span>
                      <span>{fmtDate(ride.createdAt)}</span>
                    </div>
                    {ride.status === 'cancelled' && ride.cancelReason && (
                      <div style={{ marginTop:7, background:'rgba(100,100,100,0.07)', borderRadius:7, padding:'7px 10px', fontSize:11, color:'#555', display:'flex', alignItems:'center', gap:5 }}>
                        <span style={{ flexShrink:0 }}>✕</span>
                        <span><strong>Cancelled by patient:</strong> {ride.cancelReason}</span>
                      </div>
                    )}
                    {ride.payment?.amount > 0 && (
                      <div style={{ marginTop:10, background:'var(--bg3)', borderRadius:8, padding:'10px 12px', fontSize:12 }}>
                        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                          <span style={{ color:'var(--text3)' }}>Distance</span>
                          <span style={{ fontWeight:600 }}>{ride.payment.distanceKm} km</span>
                        </div>
                        <div style={{ display:'flex', justifyContent:'space-between', fontWeight:800, fontSize:14 }}>
                          <span>Total Fare</span>
                          <span style={{ color:'var(--primary)' }}>{fmt(ride.payment.amount)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
