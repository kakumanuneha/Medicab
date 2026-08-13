import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { useAuth } from '../App';
import LiveMap from './LiveMap';
import RealTimeChat from './RealTimeChat';
import { useRealTimeCall } from './RealTimeCall';

let socket = null;

// ── Helpers ──────────────────────────────────────────────────
const fmt     = (n) => '₹' + (n || 0).toLocaleString('en-IN');
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const fmtTime = (d) => d ? new Date(d).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' }) : '';

// ── Small reusable components ─────────────────────────────────
function Modal({ title, onClose, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
      role="dialog" aria-modal="true" aria-label={title}>
      <div style={{ background:'white', borderRadius:18, padding:24, width:'100%', maxWidth:440, maxHeight:'90vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
          <div style={{ fontSize:17, fontWeight:800, color:'#0a1628' }}>{title}</div>
          <button onClick={onClose} style={{ background:'#F0F2F8', border:'none', borderRadius:7, width:28, height:28, cursor:'pointer', fontSize:15 }} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Inp({ label, ...props }) {
  const id = label ? label.replace(/\s+/g, '-').toLowerCase() : undefined;
  return (
    <div style={{ marginBottom:11 }}>
      {label && <label htmlFor={id} style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 }}>{label}</label>}
      <input id={id} {...props} style={{ width:'100%', padding:'10px 12px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:8, fontSize:13, fontFamily:'Outfit,sans-serif', color:'#0a1628', outline:'none', boxSizing:'border-box', ...props.style }} />
    </div>
  );
}

function Sel({ label, children, ...props }) {
  const id = label ? label.replace(/\s+/g, '-').toLowerCase() : undefined;
  return (
    <div style={{ marginBottom:11 }}>
      {label && <label htmlFor={id} style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:5 }}>{label}</label>}
      <select id={id} {...props} style={{ width:'100%', padding:'10px 12px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:8, fontSize:13, fontFamily:'Outfit,sans-serif', color:'#0a1628', cursor:'pointer', boxSizing:'border-box', ...props.style }}>
        {children}
      </select>
    </div>
  );
}

// ── Toast ─────────────────────────────────────────────────────
function Toast({ msg, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 5000); return () => clearTimeout(t); }, [onClose]);
  if (!msg) return null;
  return (
    <div className={'toast ' + (msg.type || '')} role="alert" aria-live="polite">
      <div className="toast-title">{msg.title}</div>
      <div className="toast-body">{msg.body}</div>
    </div>
  );
}

// ── Connection Badge ──────────────────────────────────────────
function ConnBadge({ connected }) {
  return (
    <span className={`conn-indicator ${connected ? 'conn-online' : 'conn-offline'}`}>
      <span className="conn-dot" />
      {connected ? 'Live' : 'Offline'}
    </span>
  );
}

// ── Payment Modal ─────────────────────────────────────────────
function PaymentModal({ ride, onPay, onClose, paying }) {
  const [method, setMethod] = useState('');
  if (!ride || !ride.payment) return null;
  const p = ride.payment;
  const METHODS = [
    { id:'cash',       icon:'💵', label:'Cash'        },
    { id:'upi',        icon:'📱', label:'UPI'         },
    { id:'card',       icon:'💳', label:'Card'        },
    { id:'netbanking', icon:'🏦', label:'Net Banking' },
  ];
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }} role="dialog" aria-modal="true" aria-label="Payment">
      <div style={{ background:'white', borderRadius:20, padding:26, maxWidth:400, width:'100%', boxShadow:'0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ textAlign:'center', marginBottom:18 }}>
          <div style={{ fontSize:44, marginBottom:8 }}>🧾</div>
          <div style={{ fontSize:20, fontWeight:900 }}>Your Ride Bill</div>
          <div style={{ fontSize:13, color:'#8896B0', marginTop:4 }}>Please pay to complete your ride</div>
        </div>
        <div style={{ background:'#F8F9FC', borderRadius:12, padding:14, marginBottom:18 }}>
          {[['Base Fare', fmt(p.baseFare)], ['Distance (' + p.distanceKm + ' km × ₹25)', fmt(p.distanceCharge)]].map(([l,v]) => (
            <div key={l} style={{ display:'flex', justifyContent:'space-between', marginBottom:7, fontSize:13 }}>
              <span style={{ color:'#8896B0' }}>{l}</span><span style={{ fontWeight:600 }}>{v}</span>
            </div>
          ))}
          {p.emergencyCharge > 0 && (
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:7, fontSize:13 }}>
              <span style={{ color:'#8896B0' }}>Emergency ({ride.emergency})</span><span style={{ fontWeight:600 }}>{fmt(p.emergencyCharge)}</span>
            </div>
          )}
          <div style={{ borderTop:'1px solid #E4E8F0', marginTop:8, paddingTop:10, display:'flex', justifyContent:'space-between' }}>
            <span style={{ fontWeight:800, fontSize:15 }}>Total</span>
            <span style={{ fontWeight:900, fontSize:22, color:'#FF2D55' }}>{fmt(p.amount)}</span>
          </div>
        </div>
        <div style={{ fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', marginBottom:10 }}>Choose Payment Method</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
          {METHODS.map((m) => (
            <div key={m.id} onClick={() => setMethod(m.id)} role="button" tabIndex={0} onKeyDown={e => e.key==='Enter' && setMethod(m.id)}
              style={{ border:'2px solid '+(method===m.id?'#FF2D55':'#E4E8F0'), background:method===m.id?'rgba(255,45,85,0.05)':'#F8F9FC', borderRadius:10, padding:'11px 8px', cursor:'pointer', textAlign:'center' }}>
              <div style={{ fontSize:22, marginBottom:4 }}>{m.icon}</div>
              <div style={{ fontSize:12, fontWeight:700 }}>{m.label}</div>
            </div>
          ))}
        </div>
        {method === 'upi' && <div style={{ background:'rgba(255,45,85,0.05)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:10, padding:12, marginBottom:12, textAlign:'center' }}><div style={{ fontSize:13, fontWeight:800, color:'#FF2D55' }}>UPI ID: driver@upi</div><div style={{ fontSize:11, color:'#8896B0', marginTop:3 }}>Scan QR or enter UPI ID, then tap Pay below</div></div>}
        {method === 'card' && <div style={{ background:'rgba(255,45,85,0.05)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:10, padding:12, marginBottom:12, textAlign:'center' }}><div style={{ fontSize:13, fontWeight:800, color:'#FF2D55' }}>Swipe / Tap Card</div><div style={{ fontSize:11, color:'#8896B0', marginTop:3 }}>Use the driver POS terminal, then tap Pay below</div></div>}
        {method === 'netbanking' && <div style={{ background:'rgba(255,45,85,0.05)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:10, padding:12, marginBottom:12, textAlign:'center' }}><div style={{ fontSize:13, fontWeight:800, color:'#FF2D55' }}>Net Banking Transfer</div><div style={{ fontSize:11, color:'#8896B0', marginTop:3 }}>Transfer to driver account, then tap Pay below</div></div>}
        {method === 'cash' && <div style={{ background:'rgba(0,200,83,0.05)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:10, padding:12, marginBottom:12, textAlign:'center' }}><div style={{ fontSize:13, fontWeight:800, color:'#00C853' }}>Pay Cash to Driver</div><div style={{ fontSize:11, color:'#8896B0', marginTop:3 }}>Hand cash to driver, then tap Confirm below</div></div>}
        <button onClick={() => onPay(method)} disabled={!method || paying}
          style={{ width:'100%', padding:13, background:method?'#FF2D55':'#E4E8F0', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:method?'pointer':'not-allowed', fontFamily:'Outfit,sans-serif', marginBottom:8 }}>
          {paying ? '⏳ Processing...' : method ? ('💳 Pay ' + fmt(p.amount) + ' via ' + method.toUpperCase()) : 'Select a payment method'}
        </button>
        <button onClick={onClose} style={{ width:'100%', padding:9, background:'transparent', border:'none', color:'#8896B0', fontSize:13, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>Pay Later</button>
      </div>
    </div>
  );
}

function PaymentSuccess({ data, onClose, onGoToRoom }) {
  if (!data) return null;
  const rows = [['Amount', fmt(data.amount)], ['Method', (data.method||'').toUpperCase()], ['Transaction ID', data.transactionId], data.driverName && ['Driver', data.driverName], data.ambulanceNumber && ['Ambulance', data.ambulanceNumber], data.distanceKm && ['Distance', data.distanceKm + ' km'], data.pickup && ['Pickup', data.pickup], data.destination && ['Destination', data.destination]].filter(Boolean);
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16, overflowY:'auto' }}>
      <div style={{ background:'white', borderRadius:20, padding:26, maxWidth:400, width:'100%', textAlign:'center', boxShadow:'0 20px 60px rgba(0,0,0,0.3)', margin:'auto' }}>
        <div style={{ fontSize:56, marginBottom:8 }}>✅</div>
        <div style={{ fontSize:20, fontWeight:900, color:'#00C853', marginBottom:4 }}>Payment Successful!</div>
        <div style={{ fontSize:32, fontWeight:900, color:'#0a1628', marginBottom:16 }}>{fmt(data.amount)}</div>
        <div style={{ background:'#F8F9FC', borderRadius:12, padding:'12px 16px', marginBottom:20, textAlign:'left' }}>
          <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#8896B0', marginBottom:10 }}>🧾 Payment Receipt</div>
          {rows.map(([l,v]) => (
            <div key={l} style={{ display:'flex', justifyContent:'space-between', marginBottom:8, fontSize:13, gap:8, flexWrap:'wrap' }}>
              <span style={{ color:'#8896B0', flexShrink:0 }}>{l}</span>
              <span style={{ fontWeight:700, fontFamily:l==='Transaction ID'?'monospace':undefined, fontSize:l==='Transaction ID'?11:13, wordBreak:'break-all', textAlign:'right' }}>{v}</span>
            </div>
          ))}
        </div>
        <button onClick={onClose} style={{ width:'100%', padding:13, background:'#FF2D55', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif', marginBottom:10 }}>🎉 Done</button>
        {onGoToRoom && <button onClick={onGoToRoom} style={{ width:'100%', padding:11, background:'white', border:'2px solid #0066FF', color:'#0066FF', borderRadius:10, fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>🏠 Also Vacate My Hospital Room</button>}
      </div>
    </div>
  );
}

// ── Chat Panel ────────────────────────────────────────────────
function ChatPanel({ ride, user, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const bottomRef = useRef(null);
  const seenIds = useRef(new Set());
  const inputRef = useRef(null);

  useEffect(() => {
    const rideIdStr = ride._id.toString();
    const handler = (msg) => {
      if (msg.rideId.toString() !== rideIdStr) return;
      const key = msg.senderId + msg.time;
      if (seenIds.current.has(key)) return;
      seenIds.current.add(key);
      setMessages((prev) => [...prev, msg]);
    };
    let interval = setInterval(() => {
      if (socket) { socket.on('chat_message', handler); clearInterval(interval); }
    }, 100);
    inputRef.current?.focus();
    return () => { clearInterval(interval); if (socket) socket.off('chat_message', handler); };
  }, [ride._id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }); }, [messages]);

  const send = () => {
    if (!text.trim() || !socket) return;
    socket.emit('chat_message', { rideId:ride._id.toString(), senderId:user.id, senderName:user.name, senderRole:'user', message:text.trim() });
    setText('');
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:9999, display:'flex', alignItems:'flex-end', justifyContent:'center', padding:16 }} role="dialog" aria-modal="true" aria-label="Chat with Driver">
      <div style={{ background:'white', borderRadius:'18px 18px 14px 14px', width:'100%', maxWidth:440, maxHeight:'70vh', display:'flex', flexDirection:'column', boxShadow:'0 -8px 40px rgba(0,0,0,0.2)' }}>
        <div style={{ padding:'14px 18px', borderBottom:'1px solid #E4E8F0', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>💬 Chat with Driver</div>
            <div style={{ fontSize:12, color:'#8896B0', marginTop:2 }}>{ride.driverName || 'Driver'} &nbsp;•&nbsp; {ride.ambulanceNumber || ''}</div>
          </div>
          <button onClick={onClose} style={{ background:'#F0F2F8', border:'none', borderRadius:7, width:30, height:30, cursor:'pointer', fontSize:16 }} aria-label="Close chat">✕</button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:14, display:'flex', flexDirection:'column', gap:10 }} role="log" aria-label="Chat messages" aria-live="polite">
          {messages.length === 0 && (
            <div style={{ textAlign:'center', color:'#8896B0', fontSize:13, padding:'30px 0' }}>
              <div style={{ fontSize:36, marginBottom:8 }}>💬</div>
              Send a message to your driver
            </div>
          )}
          {messages.map((m, i) => {
            const isMe = m.senderId === user.id;
            return (
              <div key={i} style={{ display:'flex', justifyContent:isMe?'flex-end':'flex-start' }}>
                <div style={{ maxWidth:'75%', background:isMe?'#FF2D55':'#F0F2F8', color:isMe?'white':'#0a1628', borderRadius:isMe?'12px 12px 2px 12px':'12px 12px 12px 2px', padding:'9px 13px', fontSize:13 }}>
                  {!isMe && <div style={{ fontSize:10, fontWeight:700, color:'#8896B0', marginBottom:3 }}>{m.senderName}</div>}
                  <div>{m.message}</div>
                  <div style={{ fontSize:10, opacity:.7, marginTop:4, textAlign:isMe?'right':'left' }}>{fmtTime(m.time)}</div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
        <div style={{ padding:'10px 14px', borderTop:'1px solid #E4E8F0', display:'flex', gap:8 }}>
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key==='Enter' && send()}
            placeholder="Type a message..." maxLength={500} aria-label="Chat message"
            style={{ flex:1, padding:'10px 14px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:24, fontSize:13, fontFamily:'Outfit,sans-serif', outline:'none' }} />
          <button onClick={send} aria-label="Send message" style={{ width:42, height:42, background:'#FF2D55', border:'none', borderRadius:'50%', color:'white', fontSize:18, cursor:'pointer', flexShrink:0 }}>↑</button>
        </div>
      </div>
    </div>
  );
}

// ── Driver Info Card ──────────────────────────────────────────
function DriverCard({ ride, onChat, onCancelRide, cancelling }) {
  if (!ride || !ride.driverName) return null;
  return (
    <div style={{ background:'linear-gradient(135deg,#fff5f7,white)', border:'2px solid rgba(255,45,85,0.2)', borderRadius:12, padding:'14px 16px', marginBottom:14, borderLeft:'4px solid #FF2D55' }}>
      <div style={{ fontSize:11, fontWeight:700, color:'#FF2D55', textTransform:'uppercase', letterSpacing:'.6px', marginBottom:10 }}>🚑 Your Driver</div>
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        <div style={{ width:46, height:46, background:'rgba(255,45,85,0.1)', borderRadius:12, display:'flex', alignItems:'center', justifyContent:'center', fontSize:22, flexShrink:0 }}>🧑‍⚕️</div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>{ride.driverName}</div>
          {ride.ambulanceNumber && <div style={{ fontSize:12, color:'#4A5568', marginTop:2 }}>🚑 {ride.ambulanceNumber}</div>}
          {ride.hospitalName && <div style={{ fontSize:12, color:'#4A5568', marginTop:1 }}>🏥 {ride.hospitalName}</div>}
        </div>
      </div>
      <div style={{ display:'flex', gap:10, marginTop:14 }}>
        <button onClick={onChat} style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:7, padding:'11px 0', background:'#0066FF', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
          💬 Chat with Driver
        </button>
      </div>
      {/* Cancel ride — only if still pending or accepted */}
      {onCancelRide && ['pending','accepted','on_the_way','arrived'].includes(ride.status) && (
        <button onClick={onCancelRide} disabled={cancelling}
          style={{ width:'100%', marginTop:10, padding:'10px 0', background:'transparent',
            border:'1.5px solid rgba(255,45,85,0.3)', color:'#FF2D55', borderRadius:9,
            fontSize:12, fontWeight:700, cursor:cancelling?'not-allowed':'pointer',
            fontFamily:'Outfit,sans-serif', opacity:cancelling?0.5:1,
            display:'flex', alignItems:'center', justifyContent:'center', gap:5 }}>
          {cancelling ? '⏳ Cancelling...' : '✕  Cancel Ride'}
        </button>
      )}
    </div>
  );
}

// ── Room Booking ──────────────────────────────────────────────
function RoomBooking({ user }) {
  const fmtR = n => '₹' + (n||0).toLocaleString('en-IN');
  const [hospitals,  setHospitals]  = useState([]);
  const [selHosp,    setSelHosp]    = useState('');
  const [roomTypes,  setRoomTypes]  = useState([]);
  const [selType,    setSelType]    = useState(null);
  const [loading,    setLoading]    = useState(false);
  const [booking,    setBooking]    = useState(false);
  const [step,       setStep]       = useState('select');
  const [payMethod,  setPayMethod]  = useState('upi');
  const [processing, setProcessing] = useState(false);
  const [success,    setSuccess]    = useState(null);
  const [err,        setErr]        = useState('');
  const [form,       setForm]       = useState({ patientName:user.name||'', patientPhone:user.phone||'', emergency:'general' });
  const [bookingRes, setBookingRes] = useState(null);

  useEffect(() => { axios.get('/api/hospital/public/hospitals').then(r => setHospitals(r.data)).catch(() => {}); }, []);

  const loadRoomTypes = async (hosp) => {
    setLoading(true); setRoomTypes([]); setSelType(null); setErr('');
    try {
      const res = await axios.get('/api/hospital/public/room-types/' + encodeURIComponent(hosp));
      setRoomTypes(res.data.filter(rt => rt.type.trim().toLowerCase() !== 'icu'));
      if (res.data.length === 0) setErr('No available rooms at this hospital right now.');
    } catch { setErr('Could not load room types. Try again.'); }
    finally { setLoading(false); }
  };

  const bookRoom = async () => {
    if (!selType || !form.patientName || !form.patientPhone) { setErr('Select a room type and fill your details'); return; }
    setBooking(true); setErr('');
    try {
      const res = await axios.post('/api/hospital/public/rooms/book', { hospitalName:selHosp, roomType:selType.type, patientName:form.patientName, patientPhone:form.patientPhone, emergency:form.emergency });
      // Payment step removed — room booked directly without payment
      setSuccess({ ...res.data, payMethod: 'none', transactionId: 'N/A', paidAt: new Date() });
      setStep('success');
    } catch (ex) { setErr(ex.response?.data?.error || 'Booking failed'); }
    finally { setBooking(false); }
  };

  const confirmPayment = async () => {
    setProcessing(true); setErr('');
    try {
      const txnId = 'TXN' + Date.now() + Math.floor(Math.random()*9000+1000);
      setSuccess({ ...bookingRes, payMethod, transactionId:txnId, paidAt:new Date() });
      setStep('success');
    } catch { setErr('Payment failed. Try again.'); }
    setProcessing(false);
  };

  const reset = () => { setSuccess(null); setBookingRes(null); setSelHosp(''); setRoomTypes([]); setSelType(null); setStep('select'); setErr(''); };

  if (step === 'success' && success) return (
    <div className="card" style={{ textAlign:'center', padding:'28px 20px' }}>
      <div style={{ fontSize:52, marginBottom:10 }}>🏥</div>
      <div style={{ fontSize:18, fontWeight:900, color:'#00C853', marginBottom:4 }}>Room Booked Successfully!</div>
      <div style={{ fontSize:13, color:'var(--text2)', marginBottom:18 }}>Room {success.room?.roomNumber} at {selHosp} confirmed</div>
      <div style={{ background:'var(--bg3)', borderRadius:11, padding:14, marginBottom:16, textAlign:'left' }}>
        {[['Room Number',success.room?.roomNumber],['Room Type',success.room?.type],['Floor','Floor '+(success.room?.floor)],['Rate',fmtR(success.room?.pricePerDay)+'/day']].map(([l,v]) => (
          <div key={l} style={{ display:'flex', justifyContent:'space-between', fontSize:13, marginBottom:8, gap:8, flexWrap:'wrap' }}>
            <span style={{ color:'var(--text2)' }}>{l}</span>
            <span style={{ fontWeight:700, fontFamily:l==='Transaction'?'monospace':undefined, wordBreak:'break-all', textAlign:'right' }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ background:'rgba(0,102,255,0.08)', border:'1px solid rgba(0,102,255,0.2)', borderRadius:9, padding:'10px 13px', fontSize:12, color:'#0066FF', fontWeight:600, marginBottom:14 }}>
        📱 Use the "My Room" tab to pay room fees and vacate when ready
      </div>
      <button onClick={reset} style={{ width:'100%', padding:12, background:'#FF2D55', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>Book Another</button>
    </div>
  );

  // Payment step removed — booking goes directly to success

  return (
    <div className="card">
      <div className="card-header"><div className="card-title"><div className="card-title-icon icon-blue">🛏️</div>Book a Hospital Room</div></div>
      <Sel label="Select Hospital" value={selHosp} onChange={e => { setSelHosp(e.target.value); loadRoomTypes(e.target.value); }} style={{ cursor:'pointer' }}>
        <option value="">— Choose hospital —</option>
        {hospitals.map(h => <option key={h} value={h}>{h}</option>)}
      </Sel>
      {loading && <div style={{ textAlign:'center', padding:20, color:'var(--text3)', fontSize:13 }}>⏳ Loading available room types...</div>}
      {err && <div style={{ background:'rgba(255,45,85,0.08)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:8, padding:'10px 13px', color:'#FF2D55', fontSize:13, marginBottom:12 }}>⚠️ {err}</div>}
      {roomTypes.length > 0 && (
        <>
          <div style={{ fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'var(--text3)', marginBottom:10 }}>Choose Room Type</div>
          <div style={{ display:'flex', flexDirection:'column', gap:9, marginBottom:16 }}>
            {roomTypes.map(rt => (
              <div key={rt.type} onClick={() => setSelType(rt)} role="button" tabIndex={0} onKeyDown={e => e.key==='Enter' && setSelType(rt)}
                style={{ border:'2px solid '+(selType?.type===rt.type?'#0066FF':'var(--border)'), background:selType?.type===rt.type?'rgba(0,102,255,0.04)':'var(--bg3)', borderRadius:11, padding:'13px 15px', cursor:'pointer', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontSize:15, fontWeight:800, color:'var(--text)' }}>{rt.type}</div>
                  {rt.description && <div style={{ fontSize:12, color:'var(--text2)', marginTop:3 }}>{rt.description}</div>}
                  <div style={{ fontSize:12, color:'#00C853', fontWeight:700, marginTop:4 }}>{rt.availableCount} room{rt.availableCount!==1?'s':''} available</div>
                </div>
                <div style={{ textAlign:'right', flexShrink:0, marginLeft:12 }}>
                  <div style={{ fontSize:18, fontWeight:900, color:'#FF2D55' }}>{fmtR(rt.pricePerDay)}</div>
                  <div style={{ fontSize:10, color:'var(--text3)' }}>per day</div>
                </div>
              </div>
            ))}
          </div>
          {selType && (
            <>
              <div style={{ background:'rgba(0,102,255,0.08)', border:'1px solid rgba(0,102,255,0.2)', borderRadius:9, padding:'10px 13px', marginBottom:12, fontSize:12, color:'#0066FF', fontWeight:600 }}>
                Selected: {selType.type} — {fmtR(selType.pricePerDay)}/day
              </div>
              <Inp label="Your Full Name" value={form.patientName} onChange={e=>setForm({...form,patientName:e.target.value})} placeholder="Full name" required />
              <Inp label="Phone Number" value={form.patientPhone} onChange={e=>setForm({...form,patientPhone:e.target.value})} placeholder="+91 98765..." required />
              <Sel label="Emergency Type" value={form.emergency} onChange={e=>setForm({...form,emergency:e.target.value})} style={{ marginBottom:14 }}>
                {['general','cardiac','accident','stroke','maternity','respiratory'].map(e => <option key={e} value={e}>{e.charAt(0).toUpperCase()+e.slice(1)}</option>)}
              </Sel>
              <button onClick={bookRoom} disabled={booking}
                style={{ width:'100%', padding:13, background:booking?'var(--bg3)':'#0066FF', color:booking?'var(--text3)':'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:booking?'not-allowed':'pointer', fontFamily:'Outfit,sans-serif' }}>
                {booking ? '⏳ Booking...' : `🛏️ Book ${selType.type} — Confirm`}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ── My Room ───────────────────────────────────────────────────
// ── Shared payment method picker ─────────────────────────────
const PAY_METHODS = [
  { id:'cash',       icon:'💵', label:'Cash',        sub:'Pay at counter',   color:'#00C853' },
  { id:'upi',        icon:'📱', label:'UPI',          sub:'GPay / PhonePe',  color:'#FF2D55' },
  { id:'card',       icon:'💳', label:'Card',         sub:'Debit / Credit',  color:'#0066FF' },
  { id:'netbanking', icon:'🏦', label:'Net Banking',  sub:'Online transfer', color:'#FFB300' },
];

function PayMethodPicker({ selected, onSelect, accentColor }) {
  const accent = accentColor || '#FF2D55';
  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:9 }}>
      {PAY_METHODS.map(m => {
        const isActive = selected === m.id;
        return (
          <div key={m.id} onClick={() => onSelect(m.id)} role="button" tabIndex={0}
            onKeyDown={e => e.key === 'Enter' && onSelect(m.id)}
            aria-pressed={isActive}
            style={{
              border: '2px solid ' + (isActive ? m.color : 'var(--border)'),
              background: isActive ? m.color + '10' : 'var(--bg)',
              borderRadius: 12, padding: '13px 10px', textAlign: 'center',
              cursor: 'pointer', transition: 'all .15s',
            }}>
            <div style={{ fontSize: 26, marginBottom: 5 }}>{m.icon}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: isActive ? m.color : 'var(--text)' }}>{m.label}</div>
            <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>{m.sub}</div>
            {isActive && (
              <div style={{ marginTop: 6, fontSize: 10, fontWeight: 700, color: m.color }}>✓ Selected</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── UPI / Card inline instructions ───────────────────────────
function PayMethodInstructions({ method, bill }) {
  if (method === 'upi') return (
    <div style={{ background:'rgba(255,45,85,0.05)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:10, padding:'14px 16px', marginTop:12, textAlign:'center' }}>
      <div style={{ fontSize:32, marginBottom:6 }}>📱</div>
      <div style={{ fontSize:13, fontWeight:800, color:'#FF2D55' }}>UPI ID: hospital@upi</div>
      <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
        Open GPay / PhonePe → pay <strong>{fmt(bill)}</strong> to UPI ID above, then tap Confirm
      </div>
      <div style={{ marginTop:10, background:'white', borderRadius:8, padding:'8px 12px', fontSize:11, color:'var(--text2)', border:'1px solid var(--border)', display:'inline-block' }}>
        💡 Screenshot your payment confirmation as proof
      </div>
    </div>
  );
  if (method === 'card') return (
    <div style={{ background:'rgba(0,102,255,0.05)', border:'1px solid rgba(0,102,255,0.2)', borderRadius:10, padding:'14px 16px', marginTop:12, textAlign:'center' }}>
      <div style={{ fontSize:32, marginBottom:6 }}>💳</div>
      <div style={{ fontSize:13, fontWeight:800, color:'#0066FF' }}>Card / POS Terminal</div>
      <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
        Swipe or tap your card on the hospital POS machine for <strong>{fmt(bill)}</strong>, then tap Confirm
      </div>
    </div>
  );
  if (method === 'netbanking') return (
    <div style={{ background:'rgba(255,179,0,0.06)', border:'1px solid rgba(255,179,0,0.25)', borderRadius:10, padding:'14px 16px', marginTop:12, textAlign:'center' }}>
      <div style={{ fontSize:32, marginBottom:6 }}>🏦</div>
      <div style={{ fontSize:13, fontWeight:800, color:'#FFB300' }}>Net Banking Transfer</div>
      <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
        Transfer <strong>{fmt(bill)}</strong> to the hospital account, then tap Confirm
      </div>
    </div>
  );
  if (method === 'cash') return (
    <div style={{ background:'rgba(0,200,83,0.06)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:10, padding:'14px 16px', marginTop:12, textAlign:'center' }}>
      <div style={{ fontSize:32, marginBottom:6 }}>💵</div>
      <div style={{ fontSize:13, fontWeight:800, color:'#00C853' }}>Pay Cash</div>
      <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
        Hand <strong>{fmt(bill)}</strong> cash to the hospital reception desk, then tap Confirm
      </div>
    </div>
  );
  return null;
}

// ── Bill breakdown card ───────────────────────────────────────
function BillCard({ roomNumber, hospitalName, roomType, rate, days, admittedOn, bill, accentColor }) {
  const accent = accentColor || '#FF2D55';
  return (
    <div style={{ background:'var(--bg3)', borderRadius:12, padding:16, border:'1.5px solid ' + accent + '30' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
        <div>
          <div style={{ fontSize:15, fontWeight:800 }}>Room {roomNumber}</div>
          <div style={{ fontSize:11, color:'var(--text2)', marginTop:2, textTransform:'capitalize' }}>
            {roomType} &nbsp;•&nbsp; {hospitalName}
          </div>
        </div>
        <div style={{ background:accent + '15', color:accent, fontSize:10, fontWeight:700, padding:'4px 10px', borderRadius:20, textTransform:'uppercase', letterSpacing:'.4px' }}>
          Admitted
        </div>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
        {[
          ['📅 Admitted', admittedOn],
          ['🌙 Days Stayed', `${days} day${days > 1 ? 's' : ''}`],
          ['💰 Rate', `${fmt(rate)} / day`],
        ].map(([l,v]) => (
          <div key={l} style={{ background:'var(--bg)', borderRadius:8, padding:'9px 11px' }}>
            <div style={{ fontSize:10, color:'var(--text3)', marginBottom:3 }}>{l}</div>
            <div style={{ fontSize:13, fontWeight:700 }}>{v}</div>
          </div>
        ))}
        <div style={{ background:accent + '10', borderRadius:8, padding:'9px 11px', border:'1px solid ' + accent + '25' }}>
          <div style={{ fontSize:10, color:'var(--text3)', marginBottom:3 }}>💳 Total Due</div>
          <div style={{ fontSize:15, fontWeight:900, color:accent }}>{fmt(bill)}</div>
        </div>
      </div>
      <div style={{ borderTop:'1px dashed var(--border)', paddingTop:10, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span style={{ fontSize:12, color:'var(--text3)' }}>Bill = {days} days × {fmt(rate)}</span>
        <span style={{ fontSize:18, fontWeight:900, color:accent }}>{fmt(bill)}</span>
      </div>
    </div>
  );
}

// ── Payment receipt card ──────────────────────────────────────
function ReceiptCard({ receipt, onDone, doneLabel, doneColor }) {
  const rows = [
    ['Patient',         receipt.patientName],
    ['Hospital',        receipt.hospitalName],
    ['Room',            `${receipt.roomNumber} (${receipt.roomType || ''})`],
    ['Days Stayed',     `${receipt.daysStayed} day${receipt.daysStayed > 1 ? 's' : ''}`],
    ['Payment Method',  (receipt.paymentMethod || '').toUpperCase()],
    ['Transaction ID',  receipt.transactionId],
    ['Paid On',         new Date(receipt.paidAt).toLocaleString('en-IN')],
  ];
  return (
    <div style={{ textAlign:'center' }}>
      <div style={{ fontSize:56, marginBottom:10 }}>✅</div>
      <div style={{ fontSize:18, fontWeight:900, color:'#00C853', marginBottom:4 }}>Payment Successful!</div>
      <div style={{ fontSize:13, color:'var(--text2)', marginBottom:4 }}>
        Room <strong>{receipt.roomNumber}</strong> has been vacated &amp; freed
      </div>
      <div style={{ fontSize:28, fontWeight:900, color:'#0a1628', margin:'10px 0 18px' }}>{fmt(receipt.totalBill)}</div>

      <div style={{ background:'var(--bg3)', borderRadius:12, padding:'14px 16px', marginBottom:16, textAlign:'left' }}>
        <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'var(--text3)', marginBottom:10 }}>
          🧾 Official Receipt
        </div>
        {rows.map(([l, v]) => (
          <div key={l} style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:8, paddingBottom:8, borderBottom:'1px solid var(--border)', gap:8, flexWrap:'wrap' }}>
            <span style={{ color:'var(--text2)', flexShrink:0 }}>{l}</span>
            <span style={{ fontWeight:700, fontFamily: l === 'Transaction ID' ? 'monospace' : undefined, fontSize: l === 'Transaction ID' ? 11 : 12, textAlign:'right', wordBreak:'break-all' }}>{v}</span>
          </div>
        ))}
        <div style={{ display:'flex', justifyContent:'space-between', fontSize:15, fontWeight:900, marginTop:4, color:'#00C853' }}>
          <span>Total Paid</span><span>{fmt(receipt.totalBill)}</span>
        </div>
      </div>

      <div style={{ background:'rgba(0,200,83,0.08)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:9, padding:'9px 13px', fontSize:12, color:'#00C853', fontWeight:600, marginBottom:14 }}>
        🏥 Room status updated to Available — ready for next patient
      </div>

      <button onClick={onDone}
        style={{ width:'100%', padding:13, background: doneColor || '#0066FF', color:'white', border:'none', borderRadius:10, fontSize:14, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
        {doneLabel || 'Done'}
      </button>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  MY ROOM — Patient vacate flow
// ══════════════════════════════════════════════════════════════
function MyRoom({ user }) {
  const [phone,      setPhone]      = useState(user.phone || '');
  const [admissions, setAdmissions] = useState([]);
  const [loading,    setLoading]    = useState(false);
  const [searched,   setSearched]   = useState(false);
  const [err,        setErr]        = useState('');
  const [paying,     setPaying]     = useState(null);   // admission being paid
  const [method,     setMethod]     = useState('');
  const [processing, setProcessing] = useState(false);
  const [receipt,    setReceipt]    = useState(null);

  const calcBill = (a) => {
    const room = a.roomId;
    const days = Math.max(1, Math.ceil((Date.now() - new Date(a.admittedAt)) / 86400000));
    const rate = room?.pricePerDay || 0;
    return { days, bill: days * rate, rate };
  };

  useEffect(() => { if (phone) search(); }, []); // eslint-disable-line

  const search = async () => {
    if (!phone) return;
    setLoading(true); setErr(''); setAdmissions([]); setSearched(true); setPaying(null); setReceipt(null);
    try {
      const res = await axios.get('/api/hospital/public/my-room?phone=' + encodeURIComponent(phone));
      setAdmissions(res.data);
      if (res.data.length === 0) setErr('No active room booking found for this phone number.');
    } catch { setErr('Could not fetch room details. Try again.'); }
    finally { setLoading(false); }
  };

  const confirmPayment = async () => {
    if (!method) { setErr('Please choose a payment method first.'); return; }
    setProcessing(true); setErr('');
    try {
      const res = await axios.post('/api/hospital/public/rooms/pay-and-vacate', {
        admissionId: paying._id,
        patientPhone: phone,
        paymentMethod: method,
      });
      setReceipt(res.data);
      setAdmissions(prev => prev.filter(a => a._id !== paying._id));
      setPaying(null);
    } catch (ex) { setErr(ex.response?.data?.error || 'Payment failed. Try again.'); }
    finally { setProcessing(false); }
  };

  // ── Receipt screen ─────────────────────────────────────────
  if (receipt) return (
    <div className="card" style={{ padding:'24px 20px' }}>
      <ReceiptCard receipt={receipt} onDone={() => { setReceipt(null); setSearched(false); setAdmissions([]); }} doneLabel="✓ Done" doneColor="#0066FF" />
    </div>
  );

  // ── Pay screen ─────────────────────────────────────────────
  if (paying) {
    const { days, bill, rate } = calcBill(paying);
    return (
      <div className="card">
        <button onClick={() => { setPaying(null); setErr(''); setMethod(''); }}
          style={{ background:'none', border:'none', color:'var(--text2)', fontSize:13, cursor:'pointer', marginBottom:14, padding:0, display:'flex', alignItems:'center', gap:5 }}>
          ← Back
        </button>

        <div style={{ textAlign:'center', marginBottom:18 }}>
          <div style={{ fontSize:36, marginBottom:6 }}>🧾</div>
          <div style={{ fontSize:17, fontWeight:900 }}>Pay &amp; Vacate Room</div>
          <div style={{ fontSize:12, color:'var(--text2)', marginTop:4 }}>
            Choose how you'd like to pay your room charges
          </div>
        </div>

        <BillCard
          roomNumber={paying.roomNumber}
          hospitalName={paying.hospitalName}
          roomType={paying.roomType}
          rate={rate} days={days}
          admittedOn={fmtDate(paying.admittedAt)}
          bill={bill}
        />

        <div style={{ marginTop:18, marginBottom:10, fontSize:12, fontWeight:700, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'.4px' }}>
          Select Payment Method
        </div>
        <PayMethodPicker selected={method} onSelect={setMethod} />
        {method && <PayMethodInstructions method={method} bill={bill} />}

        {err && (
          <div style={{ background:'rgba(255,45,85,0.08)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:8, padding:'10px 13px', color:'#FF2D55', fontSize:13, marginTop:12 }}>
            ⚠️ {err}
          </div>
        )}

        <button onClick={confirmPayment} disabled={processing || !method}
          style={{
            width:'100%', marginTop:16, padding:14,
            background: !method || processing ? 'var(--bg3)' : '#FF2D55',
            color: !method || processing ? 'var(--text3)' : 'white',
            border:'none', borderRadius:11, fontSize:15, fontWeight:800,
            cursor: !method || processing ? 'not-allowed' : 'pointer',
            fontFamily:'Outfit,sans-serif', transition:'all .15s',
          }}>
          {processing
            ? '⏳ Processing payment...'
            : method
              ? `💳 Confirm Payment — ${fmt(bill)} via ${method.toUpperCase()}`
              : 'Select a payment method to continue'}
        </button>
        <div style={{ textAlign:'center', fontSize:11, color:'var(--text3)', marginTop:10 }}>
          🔒 Secure &nbsp;•&nbsp; Room freed immediately after payment
        </div>
      </div>
    );
  }

  // ── Search screen ──────────────────────────────────────────
  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title"><div className="card-title-icon icon-yellow">🏠</div>My Room Booking</div>
        {searched && admissions.length > 0 && (
          <button onClick={() => { setSearched(false); setAdmissions([]); setErr(''); }}
            style={{ fontSize:11, color:'var(--text3)', background:'none', border:'none', cursor:'pointer' }}>
            🔄 Search again
          </button>
        )}
      </div>

      <div style={{ background:'rgba(255,179,0,0.08)', border:'1px solid rgba(255,179,0,0.25)', borderRadius:9, padding:'10px 13px', fontSize:12, color:'var(--text2)', marginBottom:14 }}>
        📋 Enter the phone number used when booking to find your room and pay charges.
      </div>

      <div style={{ display:'flex', gap:9, marginBottom:4 }}>
        <input value={phone} onChange={e => setPhone(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()}
          placeholder="+91 98765 43210" className="form-input" style={{ flex:1 }} aria-label="Phone number" type="tel" />
        <button onClick={search} disabled={loading}
          style={{ padding:'10px 18px', background:'#0066FF', color:'white', border:'none', borderRadius:9, fontSize:13, fontWeight:700, cursor: loading ? 'not-allowed' : 'pointer', fontFamily:'Outfit,sans-serif', flexShrink:0, opacity: loading ? .7 : 1 }}>
          {loading ? '⏳' : '🔍 Find'}
        </button>
      </div>

      {loading && (
        <div style={{ textAlign:'center', padding:24, color:'var(--text3)', fontSize:13 }}>
          <div className="spinner" style={{ margin:'0 auto 8px' }} />
          Searching for your booking...
        </div>
      )}
      {err && (
        <div style={{ background:'rgba(255,45,85,0.08)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:8, padding:'10px 13px', color:'#FF2D55', fontSize:13, marginTop:10 }}>
          ⚠️ {err}
        </div>
      )}

      {admissions.map(a => {
        const { days, bill, rate } = calcBill(a);
        return (
          <div key={a._id} style={{ marginTop:14 }}>
            <BillCard
              roomNumber={a.roomNumber} hospitalName={a.hospitalName}
              roomType={a.roomType} rate={rate} days={days}
              admittedOn={fmtDate(a.admittedAt)} bill={bill}
            />
            <button onClick={() => { setPaying(a); setMethod(''); setErr(''); }}
              style={{ width:'100%', marginTop:10, padding:14, background:'#FF2D55', color:'white', border:'none', borderRadius:11, fontSize:15, fontWeight:800, cursor:'pointer', fontFamily:'Outfit,sans-serif', boxShadow:'0 4px 14px rgba(255,45,85,0.3)' }}>
              💳 Pay &amp; Vacate Room — {fmt(bill)}
            </button>
          </div>
        );
      })}

      {searched && !loading && admissions.length === 0 && !err && (
        <div className="empty" style={{ padding:'30px 0' }}>
          <div className="empty-icon">🏠</div>
          <div className="empty-title">No active bookings found</div>
          <div className="empty-sub">Try a different phone number</div>
        </div>
      )}
    </div>
  );
}


// ── Cancel Ride Modal ─────────────────────────────────────────
const CANCEL_REASONS = [
  'Changed my mind',
  'Booked by mistake',
  'Found another way',
  'Emergency resolved',
  'Driver taking too long',
  'Other',
];

function CancelRideModal({ ride, onConfirm, onClose, cancelling }) {
  const [reason, setReason] = React.useState('');
  const [custom, setCustom] = React.useState('');
  const canSubmit = reason !== '';
  const finalReason = reason === 'Other' ? (custom.trim() || 'Other') : reason;

  const isPending   = ride?.status === 'pending';
  const isAccepted  = ride?.status === 'accepted';
  const isEnRoute   = ['on_the_way','arrived'].includes(ride?.status);

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:9999,
      display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
      role="dialog" aria-modal="true" aria-label="Cancel ride">
      <div style={{ background:'white', borderRadius:18, padding:24, width:'100%', maxWidth:400,
        boxShadow:'0 20px 60px rgba(0,0,0,0.3)', maxHeight:'90vh', overflowY:'auto' }}>

        {/* Header */}
        <div style={{ textAlign:'center', marginBottom:20 }}>
          <div style={{ width:56, height:56, borderRadius:'50%', background:'rgba(255,45,85,0.1)',
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:26,
            margin:'0 auto 12px' }}>✕</div>
          <div style={{ fontSize:18, fontWeight:800, color:'#0a1628', marginBottom:5 }}>
            Cancel This Ride?
          </div>
          <div style={{ fontSize:13, color:'var(--text2)', lineHeight:1.5 }}>
            {isPending
              ? 'No driver has accepted yet — you can cancel right now.'
              : isEnRoute
                ? 'The driver is already on the way. Cancelling now will notify them immediately.'
                : 'A driver has accepted your ride and will be notified.'}
          </div>
        </div>

        {/* Status badge */}
        <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--bg3)',
          borderRadius:9, padding:'10px 13px', marginBottom:16 }}>
          <div style={{ width:8, height:8, borderRadius:'50%',
            background: isPending ? '#FFB300' : '#0066FF', flexShrink:0 }} />
          <div style={{ flex:1 }}>
            <div style={{ fontSize:12, fontWeight:700, color:'var(--text)' }}>
              {ride?.pickup} → {ride?.destination}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              Status: <strong style={{ textTransform:'capitalize',
                color: isPending ? '#FFB300' : '#0066FF' }}>{ride?.status}</strong>
              {isAccepted && ride?.driverName && ` · Driver: ${ride.driverName}`}
            </div>
          </div>
        </div>

        {/* Warning for accepted rides */}
        {(isAccepted || isEnRoute) && (
          <div style={{ background:'rgba(255,179,0,0.1)', border:'1px solid rgba(255,179,0,0.3)',
            borderRadius:9, padding:'10px 13px', marginBottom:14, fontSize:12, color:'#8B5E00',
            display:'flex', gap:8, alignItems:'flex-start' }}>
            <span style={{ flexShrink:0, fontSize:14 }}>⚠️</span>
            <span>{isEnRoute ? 'The driver is en route — consider calling them first to let them know.' : 'The driver has accepted and is heading to you. Consider calling them first.'}</span>
          </div>
        )}

        {/* Reason selection */}
        <div style={{ fontSize:11, fontWeight:700, textTransform:'uppercase',
          letterSpacing:'.5px', color:'var(--text2)', marginBottom:10 }}>
          Why are you cancelling?
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:7, marginBottom:14 }}>
          {CANCEL_REASONS.map(r => (
            <label key={r} style={{ display:'flex', alignItems:'center', gap:10,
              background: reason === r ? 'rgba(255,45,85,0.05)' : 'var(--bg3)',
              border: '1.5px solid ' + (reason === r ? '#FF2D55' : 'var(--border)'),
              borderRadius:9, padding:'10px 13px', cursor:'pointer', transition:'all .15s' }}>
              <input type="radio" name="cancel-reason" value={r}
                checked={reason === r} onChange={() => setReason(r)}
                style={{ accentColor:'#FF2D55', width:15, height:15, flexShrink:0 }} />
              <span style={{ fontSize:13, fontWeight: reason===r ? 700 : 400,
                color: reason === r ? '#FF2D55' : 'var(--text)' }}>{r}</span>
            </label>
          ))}
        </div>

        {/* Custom reason input */}
        {reason === 'Other' && (
          <div style={{ marginBottom:14 }}>
            <label style={{ fontSize:10, fontWeight:700, textTransform:'uppercase',
              letterSpacing:'.5px', color:'var(--text2)', display:'block', marginBottom:5 }}>
              Tell us more (optional)
            </label>
            <textarea value={custom} onChange={e => setCustom(e.target.value)}
              placeholder="Describe your reason..."
              maxLength={200}
              rows={3}
              style={{ width:'100%', padding:'10px 12px', background:'var(--bg3)',
                border:'1.5px solid var(--border)', borderRadius:9, fontSize:13,
                fontFamily:'Outfit,sans-serif', outline:'none', resize:'none',
                boxSizing:'border-box', color:'var(--text)' }}
              onFocus={e => e.target.style.borderColor = '#FF2D55'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'} />
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <button onClick={() => onConfirm(finalReason)} disabled={!canSubmit || cancelling}
            style={{ width:'100%', padding:13, background: !canSubmit ? 'var(--bg3)' : '#FF2D55',
              color: !canSubmit ? 'var(--text3)' : 'white', border:'none', borderRadius:10,
              fontSize:14, fontWeight:700, cursor: !canSubmit ? 'not-allowed' : 'pointer',
              fontFamily:'Outfit,sans-serif', transition:'all .15s' }}>
            {cancelling ? '⏳ Cancelling...' : '✕ Yes, Cancel This Ride'}
          </button>
          <button onClick={onClose} disabled={cancelling}
            style={{ width:'100%', padding:11, background:'white',
              border:'1.5px solid var(--border)', borderRadius:10, fontSize:13,
              fontWeight:600, cursor:'pointer', fontFamily:'Outfit,sans-serif',
              color:'var(--text2)' }}>
            Keep My Ride
          </button>
        </div>
      </div>
    </div>
  );
}


// ── History Tab ───────────────────────────────────────────────
const STATUS_FILTER_OPTIONS = [
  { id: 'all',       label: 'All' },
  { id: 'active',    label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

function HistoryTab({ rides, loading, onRefresh, onPay }) {
  const [filter, setFilter] = React.useState('all');

  const filtered = React.useMemo(() => {
    if (filter === 'all')       return rides;
    if (filter === 'active')    return rides.filter(r => ['pending','accepted','on_the_way','arrived','in_progress'].includes(r.status));
    if (filter === 'completed') return rides.filter(r => r.status === 'completed');
    if (filter === 'cancelled') return rides.filter(r => r.status === 'cancelled');
    return rides;
  }, [rides, filter]);

  const counts = React.useMemo(() => ({
    all:       rides.length,
    active:    rides.filter(r => ['pending','accepted','on_the_way','arrived','in_progress'].includes(r.status)).length,
    completed: rides.filter(r => r.status === 'completed').length,
    cancelled: rides.filter(r => r.status === 'cancelled').length,
  }), [rides]);

  const EMERGENCY_ICONS = { general:'🏥', cardiac:'❤️', accident:'🚗', stroke:'🧠', maternity:'👶', respiratory:'🫁' };

  return (
    <div className="card" role="tabpanel" aria-label="Ride history">
      <div className="card-header">
        <div className="card-title"><div className="card-title-icon icon-yellow" aria-hidden="true">📋</div>Ride History</div>
        <button className="btn btn-outline btn-sm" onClick={onRefresh} aria-label="Refresh rides">🔄 Refresh</button>
      </div>

      {/* Filter pills */}
      {rides.length > 0 && (
        <div style={{ display:'flex', gap:6, marginBottom:14, flexWrap:'wrap' }}>
          {STATUS_FILTER_OPTIONS.map(opt => (
            <button key={opt.id} onClick={() => setFilter(opt.id)}
              style={{
                padding:'4px 12px', borderRadius:20, border:'1.5px solid ',
                borderColor: filter === opt.id ? '#FF2D55' : 'var(--border)',
                background: filter === opt.id ? 'rgba(255,45,85,0.07)' : 'var(--bg3)',
                color: filter === opt.id ? '#FF2D55' : 'var(--text3)',
                fontSize:11, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif',
              }}>
              {opt.label}
              <span style={{ marginLeft:5, background: filter===opt.id?'rgba(255,45,85,0.15)':'var(--border)',
                color: filter===opt.id?'#FF2D55':'var(--text3)',
                borderRadius:10, padding:'1px 6px', fontSize:10 }}>
                {counts[opt.id]}
              </span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="loading-wrap"><div className="spinner" role="status" aria-label="Loading rides"></div></div>
      ) : rides.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🚑</div>
          <div className="empty-title">No rides yet</div>
          <div className="empty-sub">Book your first ambulance above</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty" style={{ padding:'28px 0' }}>
          <div className="empty-icon" style={{ fontSize:32 }}>🔍</div>
          <div className="empty-title">No {filter} rides</div>
          <div className="empty-sub">Try a different filter</div>
        </div>
      ) : (
        <div className="ride-list">
          {filtered.map((ride) => {
            const isCancelled = ride.status === 'cancelled';
            const isCompleted = ride.status === 'completed';
            const isActive    = ['pending','accepted','on_the_way','arrived','in_progress'].includes(ride.status);
            const emIcon      = EMERGENCY_ICONS[ride.emergency] || '🏥';

            return (
              <div key={ride._id} className="ride-card"
                style={{ opacity: isCancelled ? 0.75 : 1,
                  borderLeft: isCancelled ? '3px solid #ccc' :
                              isActive    ? '3px solid #FF2D55' :
                              isCompleted ? '3px solid #00C853' : undefined }}>

                {/* Top row */}
                <div className="ride-top">
                  <span className="ride-id" aria-label={`Ride ID ${ride._id?.slice(0,8)}`}>
                    #{ride._id?.slice(0,8)}
                  </span>
                  <div style={{ display:'flex', gap:6, alignItems:'center', flexWrap:'wrap' }}>
                    {ride.payment?.status === 'paid' && (
                      <span style={{ background:'var(--green-bg)', color:'var(--green)', fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:20 }}>
                        💰 Paid {fmt(ride.payment.amount)}
                      </span>
                    )}
                    {ride.payment?.status === 'pending' && isCompleted && (
                      <button onClick={() => onPay(ride)}
                        style={{ background:'#FF2D55', color:'white', border:'none', borderRadius:20, fontSize:10, fontWeight:700, padding:'3px 10px', cursor:'pointer' }}>
                        💳 Pay Now
                      </button>
                    )}
                    <span className={'badge badge-'+ride.status} style={{ textTransform:'capitalize' }}>
                      {STATUS_LABELS[ride.status] || ride.status}
                    </span>
                  </div>
                </div>

                {/* Route */}
                <div className="ride-route">
                  <div className="route-row"><span className="route-dot dot-green" aria-hidden="true"></span>{ride.pickup}</div>
                  <div className="route-row"><span className="route-dot dot-red" aria-hidden="true"></span>{ride.destination}</div>
                </div>

                {/* Meta */}
                <div className="ride-footer">
                  <div className="ride-meta-text" style={{ display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
                    <span>{emIcon} {ride.emergency}</span>
                    <span style={{ color:'var(--border)' }}>•</span>
                    <span>{ride.driverName ? 'Driver: '+ride.driverName : 'No driver assigned'}</span>
                    <span style={{ color:'var(--border)' }}>•</span>
                    <span>{fmtDate(ride.createdAt)}</span>
                  </div>

                  {/* Phone calls disabled */}

                  {/* Cancellation reason */}
                  {isCancelled && (
                    <div style={{ marginTop:8, background:'rgba(100,100,100,0.07)', borderRadius:7, padding:'7px 10px', fontSize:11, color:'#555', display:'flex', alignItems:'center', gap:6 }}>
                      <span style={{ flexShrink:0 }}>✕</span>
                      <span><strong>Cancelled:</strong> {ride.cancelReason || 'Cancelled by patient'}</span>
                    </div>
                  )}

                  {/* Fare summary for completed rides */}
                  {isCompleted && ride.payment?.amount > 0 && (
                    <div style={{ marginTop:8, background:'var(--bg3)', borderRadius:8, padding:'8px 11px', fontSize:11, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <span style={{ color:'var(--text3)' }}>Distance: {ride.payment.distanceKm} km</span>
                      <span style={{ fontWeight:700, color:'var(--text)' }}>Fare: {fmt(ride.payment.amount)}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
//  CONSTANTS
// ═════════════════════════════════════════════════════════════
const EMERGENCY_TYPES = [
  { id:'general',     icon:'🏥', label:'General'     },
  { id:'cardiac',     icon:'❤️', label:'Cardiac'     },
  { id:'accident',    icon:'🚗', label:'Accident'    },
  { id:'stroke',      icon:'🧠', label:'Stroke'      },
  { id:'maternity',   icon:'👶', label:'Maternity'   },
  { id:'respiratory', icon:'🫁', label:'Respiratory' },
];

const HOSPITALS_GPS = [
  { name:'Apollo Hospital',          address:'Greams Road, Chennai',           lat:13.0569, lng:80.2425 },
  { name:'Fortis Malar Hospital',    address:'Adyar, Chennai',                 lat:13.0067, lng:80.2569 },
  { name:'MIOT International',       address:'Manapakkam, Chennai',            lat:13.0154, lng:80.1760 },
  { name:'Vijaya Hospital',          address:'Vadapalani, Chennai',            lat:13.0530, lng:80.2120 },
  { name:'Kauvery Hospital',         address:'Alwarpet, Chennai',              lat:13.0339, lng:80.2530 },
  { name:'Gleneagles Global',        address:'Perumbakkam, Chennai',           lat:12.9320, lng:80.2070 },
  { name:'MGM Healthcare',           address:'Nelson Manickam Road, Chennai',  lat:13.0750, lng:80.2190 },
  { name:'Billroth Hospital',        address:'Shenoy Nagar, Chennai',          lat:13.0850, lng:80.2140 },
  { name:'Dr. Rela Institute',       address:'Chromepet, Chennai',             lat:12.9516, lng:80.1462 },
  { name:'Govt General Hospital',    address:'Park Town, Chennai',             lat:13.0836, lng:80.2824 },
  { name:'Stanley Medical College',  address:'Old Jail Road, Chennai',         lat:13.1088, lng:80.2870 },
  { name:'Other (Type manually)',    address:'', lat:null, lng:null },
];

const STATUS_STEPS  = ['pending','accepted','on_the_way','arrived','in_progress','completed'];
const STATUS_LABELS = { pending:'Pending', accepted:'Accepted', on_the_way:'On the Way', arrived:'Arrived', in_progress:'In Progress', completed:'Completed' };

// ═════════════════════════════════════════════════════════════
//  MAIN DASHBOARD
// ═════════════════════════════════════════════════════════════
export default function UserDashboard() {
  const { user, token, logout } = useAuth();
  const [rides,          setRides]          = useState([]);
  const [toast,          setToast]          = useState(null);
  const [booking,        setBooking]        = useState(false);
  const [cancelling,     setCancelling]     = useState(false);
  const [showCancelModal,setShowCancelModal]= useState(false);
  const [cancelReason,   setCancelReason]   = useState('');
  const [loading,        setLoading]        = useState(true);
  const [tab,            setTab]            = useState('book');
  const [myLocation,     setMyLocation]     = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);
  const [nearbyDrivers,  setNearbyDrivers]  = useState([]);
  const [hospitals,      setHospitals]      = useState(HOSPITALS_GPS);
  const [hospitalsLoading, setHospitalsLoading] = useState(false);
  const [customHospital, setCustomHospital] = useState(false);
  const [paymentRide,    setPaymentRide]    = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(null);
  const [paying,         setPaying]         = useState(false);
  const [showChat,       setShowChat]       = useState(false);
  const [connected,      setConnected]      = useState(false);
  const [gpsError,       setGpsError]       = useState('');
  const [gpsLoading,     setGpsLoading]     = useState(false);
  const locationWatchRef = useRef(null);

  // ── Real-time voice call ──────────────────────────────────
  const activeRideRef = rides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
  const call = useRealTimeCall({ socket, user, ride: activeRideRef, role: 'user' });

  const [form, setForm] = useState({
    pickup:'', destination:'', patientName:'', patientPhone: user.phone || '',
    emergency:'general', pickupLat:'', pickupLng:'', destLat:'', destLng:'',
  });

  const notify = useCallback((title, body, type) => setToast({ title, body, type: type || '' }), []);

  const fetchRides = useCallback(async () => {
    try {
      const res = await axios.get('/api/rides/my', { headers: { Authorization:'Bearer '+token } });
      // Handle paginated response
      setRides(Array.isArray(res.data) ? res.data : res.data.rides || []);
    } catch (e) {
      if (e.response?.status === 401) logout();
    } finally { setLoading(false); }
  }, [token, logout]);

  const fetchHospitals = useCallback(async (lat, lng) => {
    setHospitalsLoading(true);
    try {
      const url = lat && lng ? `/api/hospitals?lat=${lat}&lng=${lng}` : '/api/hospitals';
      const res = await axios.get(url, { headers: { Authorization:'Bearer '+token } });
      setHospitals(res.data);
    } catch { setHospitals(HOSPITALS_GPS); }
    finally { setHospitalsLoading(false); }
  }, [token]);

  const fetchNearby = useCallback(async (lat, lng) => {
    try {
      const res = await axios.get(`/api/drivers/nearby?lat=${lat}&lng=${lng}`, { headers: { Authorization:'Bearer '+token } });
      setNearbyDrivers(res.data);
    } catch (e) { console.log(e); }
  }, [token]);

  const getLocation = useCallback((manual = false) => {
    if (!navigator.geolocation) {
      setGpsError('Your browser does not support GPS. Please enter your address manually.');
      fetchHospitals(null, null);
      return;
    }
    if (manual) setGpsLoading(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude, lng = pos.coords.longitude;
        setGpsLoading(false); setGpsError('');
        setMyLocation({ lat, lng });
        setForm((f) => ({ ...f, pickupLat:lat, pickupLng:lng, pickup: f.pickup || `My Location (${lat.toFixed(4)}, ${lng.toFixed(4)})` }));
        fetchNearby(lat, lng); fetchHospitals(lat, lng);
        if (socket) {
          const activeRide = rides.find(r => ['accepted','on_the_way','arrived','in_progress'].includes(r.status));
          if (activeRide) socket.emit('user_location_update', { userId:user.id, rideId:activeRide._id, lat, lng });
        }
      },
      (err) => {
        setGpsLoading(false); fetchHospitals(null, null);
        if (err.code === 1) setGpsError('Location permission denied. Please allow location in your browser settings, then click Retry GPS.');
        else if (err.code === 2) setGpsError('GPS signal unavailable. Try moving to an open area or enter your address manually.');
        else if (err.code === 3) setGpsError('Location timed out. Click Retry GPS or enter your address manually.');
        else setGpsError('Could not get your location. Please enter your pickup address manually.');
      },
      { enableHighAccuracy:true, timeout:10000, maximumAge:30000 }
    );
  }, [fetchNearby, fetchHospitals, rides, user.id]);

  useEffect(() => {
    fetchRides();
    fetchHospitals(null, null);
    getLocation();
    socket = io(window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin);
    socket.on('connect',    () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.emit('register_user', user.id);
    socket.on('ride_accepted', () => { fetchRides(); notify('🚑 Driver Found!', 'A driver is heading to you!', 'success'); setTab('track'); });
    socket.on('ride_cancelled', () => { fetchRides(); notify('Ride Cancelled', 'The driver has updated the ride status.'); });
    socket.on('ride_status_update', (data) => {
      fetchRides();
      const msgs = { on_the_way:'🚗 Driver is on the way!', arrived:'📍 Ambulance has arrived!', in_progress:'🚑 Transport started!', completed:'✅ Reached hospital!' };
      if (msgs[data.status]) notify('Ride Update', msgs[data.status], 'success');
    });
    socket.on('driver_location', (data) => setDriverLocation({ lat:data.lat, lng:data.lng }));
    socket.on('ride_ended', (data) => { fetchRides(); setPaymentRide(data.ride); notify('🏁 Ride Ended', 'Please pay your fare.'); });
    locationWatchRef.current = setInterval(() => getLocation(), 15000);
    return () => { if (socket) socket.disconnect(); clearInterval(locationWatchRef.current); };
  }, []); // eslint-disable-line

  const handleCancelRide = async (reason) => {
    if (!activeRide) return;
    setCancelling(true);
    try {
      await axios.post(
        `/api/rides/${activeRide._id}/cancel`,
        { reason: reason || cancelReason || 'Cancelled by patient' },
        { headers: { Authorization:'Bearer '+token } }
      );
      setShowCancelModal(false);
      setCancelReason('');
      fetchRides();
      notify('Ride Cancelled', 'Your ride has been cancelled.', 'warning');
    } catch (err) {
      notify('Error', err.response?.data?.error || 'Could not cancel ride', 'error');
    } finally { setCancelling(false); }
  };

  const handleHospitalSelect = (e) => {
    const val = e.target.value;
    if (val === 'Other (Type manually)') {
      setCustomHospital(true);
      setForm({ ...form, destination:'', destLat:'', destLng:'' });
    } else {
      setCustomHospital(false);
      const hosp = HOSPITALS_GPS.find(h => h.name === val);
      setForm({ ...form, destination:val, destLat:hosp?.lat || '', destLng:hosp?.lng || '' });
    }
  };

  const handlePay = async (method) => {
    if (!method || !paymentRide) return;
    setPaying(true);
    try {
      const res = await axios.post(`/api/rides/${paymentRide._id}/pay`, { method }, { headers: { Authorization:'Bearer '+token } });
      setPaymentRide(null);
      setPaymentSuccess({ amount:res.data.amount, method:res.data.method, transactionId:res.data.transactionId, driverName:paymentRide.driverName, ambulanceNumber:paymentRide.ambulanceNumber, pickup:paymentRide.pickup, destination:paymentRide.destination, distanceKm:paymentRide.payment?.distanceKm });
      fetchRides();
    } catch (err) {
      notify('Payment Failed', err.response?.data?.error || 'Try again', 'error');
    } finally { setPaying(false); }
  };

  const handleBook = async (e) => {
    e.preventDefault(); setBooking(true);
    try {
      await axios.post('/api/rides/book', form, { headers: { Authorization:'Bearer '+token } });
      notify('✅ Ambulance Requested!', 'Nearest drivers have been notified.', 'success');
      setForm({ pickup:'', destination:'', patientName:'', patientPhone: user.phone || '', emergency:'general', pickupLat:'', pickupLng:'', destLat:'', destLng:'' });
      setCustomHospital(false);
      fetchRides(); setTab('rides');
    } catch (err) {
      notify('Error', err.response?.data?.error || 'Booking failed', 'error');
    } finally { setBooking(false); }
  };

  const activeRide     = rides.find(r => ['pending','accepted','on_the_way','arrived','in_progress'].includes(r.status));
  const completedRides = rides.filter(r => r.status === 'completed');
  const stepIndex      = (status) => STATUS_STEPS.indexOf(status);

  const TABS = [['book','🚑 Book'],['track','📍 Track'],['rides','📋 History'],['nearby','🗺️ Nearby'],['rooms','🛏️ Rooms'],['myroom','🏠 My Room']];

  return (
    <div className="dashboard" id="main-content">
      <nav className="topbar" role="navigation" aria-label="Main navigation">
        <div className="topbar-logo">
          <div className="logo-mark" aria-hidden="true">+</div>
          <span>Medi<span style={{ color:'var(--primary)' }}>Cab</span></span>
        </div>
        <div className="topbar-right">
          <ConnBadge connected={connected} />
          <div className="user-chip">
            <div className="user-avatar" aria-hidden="true">{user.name[0].toUpperCase()}</div>
            <span className="user-name">{user.name}</span>
          </div>
          <span className="badge badge-user">Patient</span>
          <button className="btn btn-outline btn-sm" onClick={logout} aria-label="Logout">Logout</button>
        </div>
      </nav>

      <main className="dash-body">
        {toast && <Toast msg={toast} onClose={() => setToast(null)} />}
        {paymentRide && <PaymentModal ride={paymentRide} onPay={handlePay} onClose={() => setPaymentRide(null)} paying={paying} />}
        {paymentSuccess && <PaymentSuccess data={paymentSuccess} onClose={() => setPaymentSuccess(null)} onGoToRoom={() => { setPaymentSuccess(null); setTab('myroom'); }} />}
        {/* Phone calls disabled */}
        {showCancelModal && activeRide && (
          <CancelRideModal
            ride={activeRide}
            onConfirm={handleCancelRide}
            onClose={() => setShowCancelModal(false)}
            cancelling={cancelling}
          />
        )}
        {showChat && activeRide && (
          <RealTimeChat
            socket={socket}
            ride={activeRide}
            user={user}
            role="user"
            onClose={() => setShowChat(false)}
            
            
          />
        )}

        {/* Stats */}
        <div className="stats-row" role="region" aria-label="Ride statistics">
          {[
            { num:rides.length,                                                                                        label:'Total Rides', accent:'var(--primary)' },
            { num:rides.filter(r=>r.status==='pending').length,                                                        label:'Pending',     accent:'var(--yellow)'  },
            { num:rides.filter(r=>['accepted','on_the_way','arrived','in_progress'].includes(r.status)).length,        label:'Active',      accent:'var(--blue)'    },
            { num:completedRides.length,                                                                               label:'Completed',   accent:'var(--green)'   },
          ].map(({ num, label, accent }) => (
            <div className="stat-card" key={label} style={{ '--accent':accent }}>
              <div className="stat-num">{num}</div>
              <div className="stat-label">{label}</div>
            </div>
          ))}
        </div>

        {/* Active Ride Banner */}
        {activeRide && (
          <div className="active-banner" role="region" aria-label="Active ride">
            <div className="active-pulse"><span className="pulse-dot" aria-hidden="true"></span> Live Ride Active</div>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:10 }}>
              <div>
                <div style={{ fontSize:15, fontWeight:700, marginBottom:8 }}>{activeRide.pickup} → {activeRide.destination}</div>
                {activeRide.driverName && (
                  <div style={{ fontSize:13, color:'var(--text2)' }}>
                    Driver: <strong>{activeRide.driverName}</strong>
                    {activeRide.ambulanceNumber && <span className="info-chip" style={{ marginLeft:8 }}>🚑 {activeRide.ambulanceNumber}</span>}
                  </div>
                )}
              </div>
              <span className={'badge badge-'+activeRide.status}>{STATUS_LABELS[activeRide.status]}</span>
            </div>
            <div className="status-steps" style={{ marginTop:14 }} role="progressbar" aria-label="Ride progress">
              {['accepted','on_the_way','arrived','in_progress','completed'].map((s) => (
                <div key={s} className={'step'+(stepIndex(activeRide.status)>stepIndex(s)?' done':stepIndex(activeRide.status)===stepIndex(s)?' active':'')}>{STATUS_LABELS[s]}</div>
              ))}
            </div>
            {activeRide.driverName && <DriverCard ride={activeRide} onChat={() => setShowChat(true)} onCancelRide={() => setShowCancelModal(true)} cancelling={cancelling} />}
            {!activeRide.driverName && (
              <div style={{ display:'flex', flexDirection:'column', gap:8, marginTop:12 }}>
                <div style={{ background:'rgba(255,179,0,0.1)', border:'1px solid rgba(255,179,0,0.3)', borderRadius:9, padding:'9px 13px', fontSize:12, color:'#8B5E00', display:'flex', alignItems:'center', gap:8 }}>
                  <span style={{ fontSize:16, flexShrink:0 }}>⏳</span>
                  <span>Searching for the nearest available driver...</span>
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <button className="btn btn-outline btn-sm" onClick={() => setTab('track')}>📍 View Map</button>
                  <button onClick={() => setShowCancelModal(true)} disabled={cancelling}
                    style={{ flex:1, padding:'8px 12px', background:'white', border:'1.5px solid rgba(255,45,85,0.4)',
                      color:'#FF2D55', borderRadius:9, fontSize:12, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
                    ✕ Cancel Ride
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="tabs" role="tablist" aria-label="Dashboard sections">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab===id} className={'tab'+(tab===id?' active':'')} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {/* ── BOOK TAB ── */}
        {tab === 'book' && (
          <div className="card" role="tabpanel" aria-label="Book ambulance">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-red" aria-hidden="true">🚑</div>Book Emergency Ambulance</div>
            </div>
            {activeRide && (
              <div style={{ background:'rgba(255,179,0,0.1)', border:'1.5px solid rgba(255,179,0,0.3)', borderRadius:9, padding:'11px 13px', marginBottom:14, fontSize:13, color:'var(--text)' }}>
                ⚠️ You already have an active ride. Complete or cancel it before booking a new one.
              </div>
            )}
            <form onSubmit={handleBook}>
              <div className="form-group">
                <label className="form-label" htmlFor="pickup-input">📍 Pickup Location</label>
                {gpsError && (
                  <div style={{ background:'rgba(255,45,85,0.08)', border:'1px solid rgba(255,45,85,0.25)', borderRadius:9, padding:'10px 13px', marginBottom:10, fontSize:12, color:'#FF2D55' }}>
                    <div style={{ fontWeight:700, marginBottom:4 }}>⚠️ GPS Issue</div>
                    <div style={{ marginBottom:8 }}>{gpsError}</div>
                    <button type="button" onClick={() => getLocation(true)} disabled={gpsLoading}
                      style={{ padding:'6px 14px', background:'#FF2D55', color:'white', border:'none', borderRadius:7, fontSize:12, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
                      {gpsLoading ? '⏳ Getting location...' : '🔄 Retry GPS'}
                    </button>
                  </div>
                )}
                {!gpsError && myLocation && (
                  <div style={{ background:'rgba(0,200,83,0.07)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:9, padding:'8px 13px', marginBottom:8, fontSize:12, color:'#00C853', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                    <span>✅ GPS Active — {myLocation.lat.toFixed(4)}, {myLocation.lng.toFixed(4)}</span>
                    <button type="button" onClick={() => getLocation(true)} style={{ background:'none', border:'none', color:'#00C853', fontSize:12, cursor:'pointer', textDecoration:'underline' }}>Refresh</button>
                  </div>
                )}
                <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:8 }}>
                  <button type="button" onClick={() => getLocation(true)} disabled={gpsLoading}
                    style={{ display:'flex', alignItems:'center', gap:5, padding:'8px 13px', background:myLocation?'rgba(0,200,83,0.08)':'#FF2D55', color:myLocation?'#00C853':'white', border:myLocation?'1px solid rgba(0,200,83,0.25)':'none', borderRadius:8, fontSize:12, fontWeight:700, cursor:gpsLoading?'not-allowed':'pointer', fontFamily:'Outfit,sans-serif', flexShrink:0, opacity:gpsLoading?.6:1 }}>
                    {gpsLoading ? '⏳ Locating...' : myLocation ? '✅ GPS Active' : '📍 Use My Location'}
                  </button>
                  <span style={{ fontSize:11, color:'#8896B0' }}>or type below</span>
                </div>
                <input id="pickup-input" className="form-input"
                  placeholder={gpsLoading ? 'Detecting location...' : myLocation ? 'GPS detected — edit if needed' : 'Enter your pickup address'}
                  value={form.pickup} onChange={(e) => setForm({...form, pickup:e.target.value})} required />
              </div>
              <div className="form-group">
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:7 }}>
                  <label className="form-label" style={{ marginBottom:0 }} htmlFor="destination-input">🏥 Hospital / Destination</label>
                  <button type="button" onClick={() => { setCustomHospital(!customHospital); setForm({...form, destination:''}); }}
                    style={{ fontSize:11, fontWeight:700, color:'var(--blue)', background:'var(--blue-bg)', border:'none', borderRadius:6, padding:'3px 10px', cursor:'pointer' }}>
                    {customHospital ? '📋 Use Dropdown' : '✏️ Type Manually'}
                  </button>
                </div>
                {!customHospital ? (
                  hospitalsLoading ? <div style={{ padding:12, background:'var(--bg3)', borderRadius:8, fontSize:13, color:'var(--text3)' }}>⏳ Loading hospitals...</div> : (
                    <select id="destination-input" className="form-input" onChange={handleHospitalSelect} value={form.destination||''} style={{ cursor:'pointer' }}>
                      <option value="" disabled>— Choose nearest hospital —</option>
                      {hospitals.map((h) => <option key={h.name} value={h.name}>{h.distance ? `📍 ${h.distance} km — ` : ''}{h.name}{h.address ? ` (${h.address})` : ''}</option>)}
                    </select>
                  )
                ) : (
                  <input id="destination-input" className="form-input" placeholder="Type hospital name..." value={form.destination} onChange={(e) => setForm({...form, destination:e.target.value})} required autoFocus />
                )}
              </div>
              {form.destination && (
                <div style={{ background:'var(--green-bg)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:8, padding:'9px 13px', fontSize:13, color:'var(--green)', fontWeight:600, marginBottom:16, display:'flex', alignItems:'center', gap:8 }}>
                  ✅ {form.destination}
                  <button type="button" onClick={() => setForm({...form,destination:''})} style={{ marginLeft:'auto', background:'none', border:'none', cursor:'pointer', color:'var(--text3)', fontSize:16 }} aria-label="Clear destination">✕</button>
                </div>
              )}
              <div className="form-group">
                <label className="form-label" htmlFor="patient-name">👤 Patient Name <span style={{ fontWeight:400, textTransform:'none', fontSize:10 }}>(optional)</span></label>
                <input id="patient-name" className="form-input" placeholder={user.name} value={form.patientName} onChange={(e) => setForm({...form, patientName:e.target.value})} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="patient-phone">📞 Patient Phone</label>
                <input id="patient-phone" className="form-input" placeholder="+91 98765..." value={form.patientPhone} onChange={(e) => setForm({...form, patientPhone:e.target.value})} type="tel" />
              </div>
              <div className="form-group">
                <label className="form-label">⚠️ Emergency Type</label>
                <div className="emergency-grid" role="radiogroup" aria-label="Emergency type">
                  {EMERGENCY_TYPES.map((em) => (
                    <div key={em.id} role="radio" aria-checked={form.emergency===em.id} tabIndex={0}
                      className={'em-option'+(form.emergency===em.id?' active':'')}
                      onClick={() => setForm({...form, emergency:em.id})}
                      onKeyDown={e => e.key==='Enter' && setForm({...form, emergency:em.id})}>
                      <div className="em-icon" aria-hidden="true">{em.icon}</div>
                      <div className="em-label">{em.label}</div>
                    </div>
                  ))}
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={booking || !form.destination || !!activeRide} style={{ marginTop:8 }}>
                {booking ? '⏳ Sending request...' : '🚑 Request Ambulance Now'}
              </button>
            </form>
          </div>
        )}

        {/* ── TRACK TAB ── */}
        {tab === 'track' && (
          <div className="card" role="tabpanel" aria-label="Live tracking">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-blue" aria-hidden="true">📍</div>Live Tracking</div>
            </div>
            {activeRide?.driverName && <DriverCard ride={activeRide} onChat={() => setShowChat(true)} onCancelRide={() => setShowCancelModal(true)} cancelling={cancelling} />}
            {(myLocation || driverLocation) ? (
              <LiveMap userLat={myLocation?.lat} userLng={myLocation?.lng} driverLat={driverLocation?.lat} driverLng={driverLocation?.lng} height={360} />
            ) : (
              <div className="empty">
                <div className="empty-icon">🗺️</div>
                <div className="empty-title">Waiting for location</div>
                <div className="empty-sub">Enable GPS to see the live map</div>
                <button className="btn btn-outline btn-sm" style={{ marginTop:12 }} onClick={() => getLocation(true)}>📡 Get My Location</button>
              </div>
            )}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === 'rides' && (
          <HistoryTab
            rides={rides}
            loading={loading}
            onRefresh={fetchRides}
            onPay={setPaymentRide}
          />
        )}

        {/* ── NEARBY TAB ── */}
        {tab === 'nearby' && (
          <div className="card" role="tabpanel" aria-label="Nearby ambulances">
            <div className="card-header">
              <div className="card-title"><div className="card-title-icon icon-green" aria-hidden="true">🗺️</div>Nearby Ambulances</div>
              <button className="btn btn-outline btn-sm" onClick={() => myLocation && fetchNearby(myLocation.lat, myLocation.lng)} aria-label="Refresh nearby drivers">🔄 Refresh</button>
            </div>
            {!myLocation ? (
              <div className="empty"><div className="empty-icon">📡</div><div className="empty-title">Location Required</div><div className="empty-sub">Enable GPS to see nearby ambulances</div><button className="btn btn-primary btn-sm" style={{ marginTop:12 }} onClick={() => getLocation(true)}>📡 Enable GPS</button></div>
            ) : nearbyDrivers.length === 0 ? (
              <div className="empty"><div className="empty-icon">🚑</div><div className="empty-title">No drivers nearby</div><div className="empty-sub">No online ambulances within range</div></div>
            ) : (
              <div className="driver-list" role="list">
                {nearbyDrivers.map((d, i) => (
                  <div key={d.id || i} className="driver-item" role="listitem">
                    <div className="driver-avatar" aria-hidden="true">🚑</div>
                    <div className="driver-info">
                      <div className="driver-name">#{i+1} {d.name}</div>
                      <div className="driver-detail">🚑 {d.ambulanceNumber} &nbsp;•&nbsp; 🏥 {d.hospitalName}</div>
                    </div>
                    <span className="distance-badge" aria-label={`${d.distance} kilometers away`}>{d.distance} km</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── ROOMS TAB ── */}
        {tab === 'rooms' && <div role="tabpanel" aria-label="Room booking"><RoomBooking user={user} /></div>}

        {/* ── MY ROOM TAB ── */}
        {tab === 'myroom' && <div role="tabpanel" aria-label="My room"><MyRoom user={user} /></div>}
      </main>
    </div>
  );
}