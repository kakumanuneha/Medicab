import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const api   = t => ({ headers: { Authorization: 'Bearer ' + t } });
const fmt   = n => '₹' + (n||0).toLocaleString('en-IN');
const fmtD  = d => d ? new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}) : '—';
const daysN = d => Math.max(1, Math.ceil((Date.now()-new Date(d))/86400000));

const STATUS_COLOR = { available:'#00C853', occupied:'#FF2D55', maintenance:'#FFB300', reserved:'#0066FF' };
const PAY_METHODS  = ['cash','upi','card','netbanking'];

// ── UI primitives ────────────────────────────────────────────
const S = {
  card: { background:'white', borderRadius:14, border:'1px solid #E4E8F0', padding:'16px 18px', marginBottom:12 },
  inp:  { width:'100%', padding:'9px 11px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:8, fontSize:13, fontFamily:'Outfit,sans-serif', color:'#0a1628', boxSizing:'border-box' },
  sel:  { width:'100%', padding:'9px 11px', background:'#F0F2F8', border:'1.5px solid #E4E8F0', borderRadius:8, fontSize:13, fontFamily:'Outfit,sans-serif', color:'#0a1628', cursor:'pointer', boxSizing:'border-box' },
  lbl:  { fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', display:'block', marginBottom:4 },
};

const Inp = ({ label, style, ...p }) => (
  <div style={{ marginBottom:10 }}>
    {label && <label style={S.lbl}>{label}</label>}
    <input {...p} style={{ ...S.inp, ...style }} />
  </div>
);
const Sel = ({ label, children, ...p }) => (
  <div style={{ marginBottom:10 }}>
    {label && <label style={S.lbl}>{label}</label>}
    <select {...p} style={S.sel}>{children}</select>
  </div>
);
const Btn = ({ children, onClick, color='#0066FF', outline, sm, disabled, style={} }) => (
  <button onClick={onClick} disabled={disabled} style={{
    padding: sm?'6px 12px':'10px 18px', background: outline?'white':color,
    color: outline?color:'white', border:'1.5px solid '+color, borderRadius:8,
    fontSize:sm?11:13, fontWeight:700, cursor:disabled?'not-allowed':'pointer',
    fontFamily:'Outfit,sans-serif', opacity:disabled?.6:1, ...style,
  }}>{children}</button>
);
const Badge = ({ children, color='#0066FF' }) => (
  <span style={{ padding:'3px 9px', borderRadius:20, fontSize:10, fontWeight:700,
    background:color+'20', color, textTransform:'capitalize' }}>{children}</span>
);
const Row2 = ({ children }) => <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>{children}</div>;

const Modal = ({ title, onClose, children, wide }) => (
  <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}>
    <div style={{ background:'white', borderRadius:16, padding:24, width:'100%', maxWidth:wide?640:440, maxHeight:'90vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(0,0,0,0.25)' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
        <div style={{ fontSize:17, fontWeight:800, color:'#0a1628' }}>{title}</div>
        <button onClick={onClose} style={{ background:'#F0F2F8', border:'none', borderRadius:7, width:28, height:28, cursor:'pointer', fontSize:15, fontFamily:'Outfit,sans-serif' }}>✕</button>
      </div>
      {children}
    </div>
  </div>
);

const Toast = ({ data }) => data?.msg ? (
  <div style={{ position:'fixed', bottom:24, right:24, background:data.type==='error'?'#FF2D55':'#00C853',
    color:'white', padding:'12px 20px', borderRadius:10, fontWeight:700, fontSize:13,
    zIndex:99999, boxShadow:'0 4px 20px rgba(0,0,0,0.2)', maxWidth:320 }}>{data.msg}</div>
) : null;

// ── Stat cards ───────────────────────────────────────────────
function StatBar({ stats, lastRefresh }) {
  return (
    <div style={{ marginBottom:14 }}>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:9, marginBottom:9 }}>
        {[
          { n:stats.availableRooms,    l:'Available',    c:'#00C853' },
          { n:stats.occupiedRooms,     l:'Occupied',     c:'#FF2D55' },
          { n:stats.currentPatients,   l:'Patients',     c:'#0066FF' },
          { n:stats.todayAppointments, l:'Appts Today',  c:'#FFB300' },
        ].map(s => (
          <div key={s.l} style={{ background:'white', borderRadius:11, border:'1px solid #E4E8F0', padding:'12px 14px', position:'relative', overflow:'hidden' }}>
            <div style={{ position:'absolute', bottom:0, left:0, width:'100%', height:3, background:s.c }} />
            <div style={{ fontSize:24, fontWeight:900, color:s.c, fontFamily:'monospace' }}>{s.n ?? '—'}</div>
            <div style={{ fontSize:10, color:'#64748B', marginTop:2, textTransform:'uppercase', letterSpacing:'.3px' }}>{s.l}</div>
          </div>
        ))}
      </div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <span style={{ fontSize:11, color:'#64748B', background:'white', padding:'4px 10px', borderRadius:7, border:'1px solid #E4E8F0' }}>
            🏥 Total: <strong>{stats.totalRooms ?? '—'}</strong>
          </span>
          <span style={{ fontSize:11, color:'#FFB300', background:'#FFFBF0', padding:'4px 10px', borderRadius:7, border:'1px solid #FFE4A0' }}>
            🔧 Maintenance: <strong>{stats.maintenanceRooms ?? 0}</strong>
          </span>
          {stats.grandRevenue > 0 && (
            <span style={{ fontSize:11, color:'#00C853', background:'rgba(0,200,83,0.08)', padding:'4px 10px', borderRadius:7, border:'1px solid rgba(0,200,83,0.25)', fontWeight:700 }}>
              💰 Revenue: ₹{(stats.grandRevenue||0).toLocaleString('en-IN')}
            </span>
          )}
        </div>
        {lastRefresh && (
          <span style={{ fontSize:10, color:'#94A3B8' }}>
            Updated {lastRefresh.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}
          </span>
        )}
      </div>
    </div>
  );
}

// ── ROOMS TAB ────────────────────────────────────────────────
function RoomsTab({ token }) {
  const [rooms,      setRooms]      = useState([]);
  const [filter,     setFilter]     = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showAdd,    setShowAdd]    = useState(false);
  const [editRoom,   setEditRoom]   = useState(null);
  const [admitRoom,  setAdmitRoom]  = useState(null);
  const [toast,      setToast]      = useState(null);
  const [addForm, setAddForm] = useState({ roomNumber:'', type:'', floor:'1', capacity:1, pricePerDay:'', description:'' });
  const [admForm, setAdmForm] = useState({ patientName:'', patientPhone:'', patientAge:'', bloodGroup:'', emergency:'general', diagnosis:'' });

  const load  = useCallback(async () => { try { const r = await axios.get('/api/hospital/rooms', api(token)); setRooms(r.data); } catch {} }, [token]);
  const toast_ = (msg, type='ok') => { setToast({msg,type}); setTimeout(()=>setToast(null),3500); };

  useEffect(() => { load(); }, [load]);

  const roomTypes = [...new Set(rooms.map(r => r.type))];

  const filtered = rooms.filter(r => {
    const sf = filter === 'all' || r.status === filter;
    const tf = typeFilter === 'all' || r.type === typeFilter;
    return sf && tf;
  });

  const addRoom = async () => {
    if (!addForm.roomNumber || !addForm.type || !addForm.pricePerDay) { toast_('Fill all required fields','error'); return; }
    if (addForm.type.trim().toLowerCase() === 'icu') { toast_('ICU rooms cannot be added through this portal. Contact system administrator.','error'); return; }
    try {
      await axios.post('/api/hospital/rooms', { ...addForm, pricePerDay:parseFloat(addForm.pricePerDay) }, api(token));
      toast_('Room added!'); setShowAdd(false); setAddForm({ roomNumber:'', type:'', floor:'1', capacity:1, pricePerDay:'', description:'' }); load();
    } catch (e) { toast_(e.response?.data?.error||'Failed','error'); }
  };

  const saveEdit = async () => {
    try {
      await axios.put('/api/hospital/rooms/'+editRoom._id, {
        type:editRoom.type, pricePerDay:parseFloat(editRoom.pricePerDay),
        floor:editRoom.floor, description:editRoom.description,
        status: editRoom.status === 'occupied' ? undefined : editRoom.status,
      }, api(token));
      toast_('Room updated!'); setEditRoom(null); load();
    } catch (e) { toast_(e.response?.data?.error||'Failed','error'); }
  };

  const setStatus = async (room, status) => {
    try { await axios.put('/api/hospital/rooms/'+room._id, { status }, api(token)); load(); } catch {}
  };

  const admit = async () => {
    if (!admForm.patientName || !admForm.patientPhone) { toast_('Name and phone required','error'); return; }
    try {
      await axios.post('/api/hospital/admissions', { roomId:admitRoom._id, ...admForm }, api(token));
      toast_('Patient admitted!'); setAdmitRoom(null); setAdmForm({ patientName:'', patientPhone:'', patientAge:'', bloodGroup:'', emergency:'general', diagnosis:'' }); load();
    } catch (e) { toast_(e.response?.data?.error||'Failed','error'); }
  };

  const delRoom = async (room) => {
    if (!window.confirm('Delete room '+room.roomNumber+'?')) return;
    try { await axios.delete('/api/hospital/rooms/'+room._id, api(token)); load(); } catch (e) { toast_(e.response?.data?.error||'Failed','error'); }
  };

  return (
    <div style={S.card}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
        <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>🛏️ Room Management</div>
        <Btn sm onClick={()=>setShowAdd(true)}>+ Add Room</Btn>
      </div>

      {/* Filters */}
      <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:10 }}>
        {['all','available','occupied','maintenance'].map(f=>(
          <button key={f} onClick={()=>setFilter(f)} style={{
            padding:'4px 11px', borderRadius:20, border:'1px solid '+(filter===f?STATUS_COLOR[f]||'#0066FF':'#E4E8F0'),
            background:filter===f?STATUS_COLOR[f]||'#0066FF':'white',
            color:filter===f?'white':'#64748B', fontSize:11, fontWeight:600, cursor:'pointer', textTransform:'capitalize'
          }}>{f} ({f==='all'?rooms.length:rooms.filter(r=>r.status===f).length})</button>
        ))}
        {roomTypes.length > 1 && (
          <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}
            style={{ padding:'4px 10px', borderRadius:20, border:'1px solid #E4E8F0', fontSize:11, cursor:'pointer', background:'white', color:'#64748B' }}>
            <option value="all">All types</option>
            {roomTypes.map(t=><option key={t} value={t}>{t}</option>)}
          </select>
        )}
      </div>

      {/* Room Type Summary */}
      {roomTypes.length > 0 && (
        <div style={{ display:'flex', gap:7, flexWrap:'wrap', marginBottom:12 }}>
          {roomTypes.map(t => {
            const avail = rooms.filter(r=>r.type===t&&r.status==='available').length;
            const total = rooms.filter(r=>r.type===t).length;
            const price = rooms.find(r=>r.type===t)?.pricePerDay||0;
            return (
              <div key={t} style={{ background:'#F8FAFC', border:'1px solid #E4E8F0', borderRadius:9, padding:'8px 12px', fontSize:12 }}>
                <div style={{ fontWeight:800, color:'#0a1628' }}>{t}</div>
                <div style={{ color:'#64748B', marginTop:1 }}>{fmt(price)}/day &nbsp;·&nbsp; <span style={{ color:'#00C853', fontWeight:700 }}>{avail}</span>/{total} available</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Room Grid */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:9 }}>
        {filtered.map(room => (
          <div key={room._id} style={{ background:'#F8FAFC', border:'1px solid #E4E8F0', borderRadius:11, padding:11, position:'relative', overflow:'hidden' }}>
            <div style={{ position:'absolute', top:0, left:0, width:'100%', height:4, background:STATUS_COLOR[room.status] }} />
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginTop:4 }}>
              <div>
                <div style={{ fontSize:13, fontWeight:800, color:'#0a1628' }}>{room.roomNumber}</div>
                <div style={{ fontSize:10, color:'#64748B', marginTop:1 }}>{room.type} · Floor {room.floor}</div>
              </div>
              <Badge color={STATUS_COLOR[room.status]}>{room.status}</Badge>
            </div>
            <div style={{ fontSize:12, fontWeight:700, color:'#0a1628', margin:'7px 0 3px' }}>{fmt(room.pricePerDay)}<span style={{ fontSize:10, fontWeight:400, color:'#64748B' }}>/day</span></div>
            {room.description && <div style={{ fontSize:10, color:'#94A3B8', marginBottom:6 }}>{room.description}</div>}
            <div style={{ display:'flex', flexDirection:'column', gap:4, marginTop:6 }}>
              {room.status === 'available' && <Btn sm color="#00C853" onClick={()=>setAdmitRoom(room)} style={{ width:'100%' }}>Admit Patient</Btn>}
              {room.status === 'occupied'  && <Btn sm color="#FF2D55" outline style={{ width:'100%', cursor:'default' }}>Occupied</Btn>}
              {room.status === 'maintenance' && <Btn sm color="#00C853" onClick={()=>setStatus(room,'available')} style={{ width:'100%' }}>Mark Available</Btn>}
              {room.status === 'available'   && <Btn sm outline color="#FFB300" onClick={()=>setStatus(room,'maintenance')} style={{ width:'100%' }}>Set Maintenance</Btn>}
              <div style={{ display:'flex', gap:4 }}>
                <Btn sm outline color="#0066FF" onClick={()=>setEditRoom({...room})} style={{ flex:1 }}>Edit</Btn>
                <Btn sm outline color="#FF2D55" onClick={()=>delRoom(room)} style={{ flex:1 }}>Del</Btn>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div style={{ gridColumn:'1/-1', textAlign:'center', padding:30, color:'#94A3B8' }}>No rooms match this filter</div>
        )}
      </div>

      {/* Add Room Modal */}
      {showAdd && (
        <Modal title="➕ Add New Room" onClose={()=>setShowAdd(false)}>
          <Inp label="Room Number *" value={addForm.roomNumber} onChange={e=>setAddForm({...addForm,roomNumber:e.target.value})} placeholder="e.g. R-101" />
          <Inp label="Room Type *" value={addForm.type} onChange={e=>setAddForm({...addForm,type:e.target.value})} placeholder="e.g. General Ward, Private Room, Emergency" />
          <Row2>
            <Inp label="Floor" value={addForm.floor} onChange={e=>setAddForm({...addForm,floor:e.target.value})} placeholder="1" />
            <Inp label="Price Per Day (₹) *" type="number" value={addForm.pricePerDay} onChange={e=>setAddForm({...addForm,pricePerDay:e.target.value})} placeholder="800" />
          </Row2>
          <Inp label="Description" value={addForm.description} onChange={e=>setAddForm({...addForm,description:e.target.value})} placeholder="Brief description..." />
          <div style={{ display:'flex', gap:8, marginTop:4 }}>
            <Btn onClick={addRoom} style={{ flex:1 }}>Add Room</Btn>
            <Btn outline onClick={()=>setShowAdd(false)} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </Modal>
      )}

      {/* Edit Room Modal */}
      {editRoom && (
        <Modal title={`✏️ Edit Room ${editRoom.roomNumber}`} onClose={()=>setEditRoom(null)}>
          <Inp label="Room Type" value={editRoom.type} onChange={e=>setEditRoom({...editRoom,type:e.target.value})} placeholder="General Ward" />
          <Row2>
            <Inp label="Floor" value={editRoom.floor} onChange={e=>setEditRoom({...editRoom,floor:e.target.value})} />
            <Inp label="Price Per Day (₹)" type="number" value={editRoom.pricePerDay} onChange={e=>setEditRoom({...editRoom,pricePerDay:e.target.value})} />
          </Row2>
          <Sel label="Availability Status" value={editRoom.status} onChange={e=>setEditRoom({...editRoom,status:e.target.value})}>
            <option value="available">Available</option>
            <option value="maintenance">Under Maintenance</option>
            <option value="reserved">Reserved</option>
          </Sel>
          <Inp label="Description" value={editRoom.description||''} onChange={e=>setEditRoom({...editRoom,description:e.target.value})} placeholder="Brief description..." />
          <div style={{ display:'flex', gap:8, marginTop:4 }}>
            <Btn onClick={saveEdit} style={{ flex:1 }}>Save Changes</Btn>
            <Btn outline onClick={()=>setEditRoom(null)} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </Modal>
      )}

      {/* Admit Patient Modal */}
      {admitRoom && (
        <Modal title={`🏥 Admit to Room ${admitRoom.roomNumber}`} onClose={()=>setAdmitRoom(null)}>
          <div style={{ background:'rgba(0,200,83,0.08)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:8, padding:'9px 12px', marginBottom:14, fontSize:12, color:'#00C853', fontWeight:600 }}>
            {admitRoom.type} · {fmt(admitRoom.pricePerDay)}/day · Floor {admitRoom.floor}
          </div>
          <Inp label="Patient Full Name *" value={admForm.patientName} onChange={e=>setAdmForm({...admForm,patientName:e.target.value})} placeholder="Full name" />
          <Row2>
            <Inp label="Phone *" value={admForm.patientPhone} onChange={e=>setAdmForm({...admForm,patientPhone:e.target.value})} placeholder="+91 98765..." />
            <Inp label="Age" type="number" value={admForm.patientAge} onChange={e=>setAdmForm({...admForm,patientAge:e.target.value})} placeholder="35" />
          </Row2>
          <Row2>
            <Sel label="Blood Group" value={admForm.bloodGroup} onChange={e=>setAdmForm({...admForm,bloodGroup:e.target.value})}>
              <option value="">Select</option>
              {['A+','A-','B+','B-','O+','O-','AB+','AB-'].map(b=><option key={b}>{b}</option>)}
            </Sel>
            <Sel label="Emergency Type" value={admForm.emergency} onChange={e=>setAdmForm({...admForm,emergency:e.target.value})}>
              {['general','cardiac','accident','stroke','maternity','respiratory'].map(e=><option key={e} value={e}>{e.charAt(0).toUpperCase()+e.slice(1)}</option>)}
            </Sel>
          </Row2>
          <Inp label="Diagnosis" value={admForm.diagnosis} onChange={e=>setAdmForm({...admForm,diagnosis:e.target.value})} placeholder="Initial diagnosis..." />
          <div style={{ display:'flex', gap:8, marginTop:4 }}>
            <Btn onClick={admit} color="#00C853" style={{ flex:1 }}>✅ Confirm Admission</Btn>
            <Btn outline onClick={()=>setAdmitRoom(null)} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </Modal>
      )}
      <Toast data={toast} />
    </div>
  );
}

// ── ADMISSIONS TAB ────────────────────────────────────────────
function AdmissionsTab({ token }) {
  const [admissions, setAdmissions] = useState([]);
  const [search,     setSearch]     = useState('');
  const [discharging,setDischarging]= useState(null);
  const [payMethod,  setPayMethod]  = useState('cash');
  const [receipt,    setReceipt]    = useState(null);
  const [toast,      setToast]      = useState(null);
  const [processing, setProcessing] = useState(false);

  const load   = useCallback(async()=>{ try{ const r=await axios.get('/api/hospital/admissions',api(token)); setAdmissions(r.data); }catch{} },[token]);
  const toast_ = (msg,type='ok')=>{ setToast({msg,type}); setTimeout(()=>setToast(null),3500); };

  useEffect(()=>{ load(); },[load]);

  const discharge = async () => {
    setProcessing(true);
    try {
      const r = await axios.post('/api/hospital/admissions/'+discharging._id+'/discharge-pay', { paymentMethod: payMethod }, api(token));
      setReceipt(r.data);
      setDischarging(null);
      setPayMethod('cash');
      load();
    } catch(e){ toast_(e.response?.data?.error||'Failed','error'); }
    setProcessing(false);
  };

  const active   = admissions.filter(a=>a.status==='admitted');
  const past     = admissions.filter(a=>a.status!=='admitted');
  const filterFn = list => search ? list.filter(a=>a.patientName.toLowerCase().includes(search.toLowerCase())||a.patientPhone?.includes(search)) : list;

  const AdCard = ({ a, isActive }) => {
    const daysS = isActive ? daysN(a.admittedAt) : Math.max(1, Math.ceil((new Date(a.dischargedAt)-new Date(a.admittedAt))/86400000));
    return (
      <div style={{ background:'#F8FAFC', border:'1px solid #E4E8F0', borderLeft:'4px solid '+(isActive?'#0066FF':'#00C853'), borderRadius:10, padding:13, marginBottom:8 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
          <div>
            <div style={{ fontSize:14, fontWeight:800, color:'#0a1628' }}>{a.patientName}</div>
            <div style={{ fontSize:11, color:'#64748B', marginTop:2 }}>Room {a.roomNumber} · {a.roomType} · {a.hospitalName}</div>
          </div>
          <Badge color={isActive?'#0066FF':'#00C853'}>{a.status}</Badge>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6, marginBottom:isActive?10:0 }}>
          {[
            ['Admitted', fmtD(a.admittedAt)],
            [isActive?'Days Stayed':'Discharged', isActive?daysS+' day(s)':fmtD(a.dischargedAt)],
            ['Phone', a.patientPhone||'—'],
            [isActive?'Est. Bill':'Final Bill', fmt(isActive?(daysS * (a.roomId?.pricePerDay||0)):a.totalBill)],
          ].map(([l,v])=>(
            <div key={l} style={{ background:'white', borderRadius:7, padding:'7px 9px' }}>
              <div style={{ fontSize:9, color:'#94A3B8', textTransform:'uppercase', letterSpacing:'.4px', marginBottom:2 }}>{l}</div>
              <div style={{ fontSize:12, fontWeight:600 }}>{v}</div>
            </div>
          ))}
        </div>
        {isActive && (
          <button onClick={()=>setDischarging(a)} style={{ width:'100%', padding:'8px', background:'#FF2D55', color:'white', border:'none', borderRadius:8, fontSize:12, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif' }}>
            🚪 Discharge &amp; Collect Payment
          </button>
        )}
        {!isActive && a.totalBill > 0 && (
          <div style={{ marginTop:8, background:'rgba(0,200,83,0.07)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:7, padding:'7px 10px', fontSize:11, color:'#00C853', fontWeight:700 }}>
            ✅ Paid {fmt(a.totalBill)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={S.card}>
      <div style={{ fontSize:15, fontWeight:800, color:'#0a1628', marginBottom:12 }}>🏥 Patient Admissions</div>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Search name or phone..."
        style={{ ...S.inp, marginBottom:12 }} />
      <div style={{ fontSize:11, fontWeight:700, color:'#0066FF', marginBottom:7, textTransform:'uppercase', letterSpacing:'.5px' }}>Active ({filterFn(active).length})</div>
      {filterFn(active).length===0 && <div style={{ color:'#94A3B8', fontSize:13, marginBottom:10 }}>No active admissions</div>}
      {filterFn(active).map(a=><AdCard key={a._id} a={a} isActive />)}
      {past.length>0 && <>
        <div style={{ fontSize:11, fontWeight:700, color:'#00C853', marginBottom:7, marginTop:14, textTransform:'uppercase', letterSpacing:'.5px' }}>Recent Discharges ({filterFn(past).length})</div>
        {filterFn(past).slice(0,8).map(a=><AdCard key={a._id} a={a} isActive={false} />)}
      </>}

      {/* ── Discharge + Payment Modal ── */}
      {discharging && (() => {
        const days = daysN(discharging.admittedAt);
        const rate = discharging.roomId?.pricePerDay || 0;
        const bill = days * rate;
        return (
          <Modal title={`🚪 Discharge — ${discharging.patientName}`} onClose={() => { setDischarging(null); setPayMethod('cash'); }}>
            {/* Bill summary */}
            <div style={{ background:'#F8FAFC', borderRadius:11, padding:14, marginBottom:16 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                <div>
                  <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>Room {discharging.roomNumber}</div>
                  <div style={{ fontSize:11, color:'#64748B', marginTop:2 }}>{discharging.roomType}</div>
                </div>
                <span style={{ background:'rgba(255,45,85,0.1)', color:'#FF2D55', fontSize:10, fontWeight:700, padding:'3px 10px', borderRadius:20 }}>ADMITTED</span>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
                {[
                  ['Admitted', fmtD(discharging.admittedAt)],
                  ['Days Stayed', `${days} day${days > 1 ? 's' : ''}`],
                  ['Rate / Day', fmt(rate)],
                  ['Phone', discharging.patientPhone || '—'],
                ].map(([l, v]) => (
                  <div key={l} style={{ background:'white', borderRadius:8, padding:'8px 10px' }}>
                    <div style={{ fontSize:9, color:'#94A3B8', textTransform:'uppercase', letterSpacing:'.4px', marginBottom:2 }}>{l}</div>
                    <div style={{ fontSize:12, fontWeight:700 }}>{v}</div>
                  </div>
                ))}
              </div>
              {discharging.diagnosis && (
                <div style={{ background:'rgba(0,102,255,0.06)', borderRadius:8, padding:'7px 10px', fontSize:11, color:'#185FA5', marginBottom:10 }}>
                  📋 Diagnosis: {discharging.diagnosis}
                </div>
              )}
              {/* Total bill highlighted */}
              <div style={{ background:'rgba(255,45,85,0.06)', border:'1.5px solid rgba(255,45,85,0.2)', borderRadius:10, padding:'12px 14px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontSize:13, fontWeight:700, color:'#0a1628' }}>Total Bill</span>
                <span style={{ fontSize:22, fontWeight:900, color:'#FF2D55' }}>{fmt(bill)}</span>
              </div>
              <div style={{ textAlign:'center', marginTop:6, fontSize:10, color:'#94A3B8' }}>
                {days} day{days > 1 ? 's' : ''} × {fmt(rate)} / day
              </div>
            </div>

            {/* Payment Method Selection */}
            <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#4A5568', marginBottom:10 }}>
              Choose Payment Method
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
              {[
                { id:'cash',       icon:'💵', label:'Cash',        color:'#00C853' },
                { id:'upi',        icon:'📱', label:'UPI',          color:'#FF2D55' },
                { id:'card',       icon:'💳', label:'Card',         color:'#0066FF' },
                { id:'netbanking', icon:'🏦', label:'Net Banking',  color:'#FFB300' },
              ].map(m => {
                const isActive = payMethod === m.id;
                return (
                  <button key={m.id} onClick={() => setPayMethod(m.id)} style={{
                    padding:'12px 8px', border:'2px solid ' + (isActive ? m.color : '#E4E8F0'),
                    borderRadius:10, background: isActive ? `${m.color}12` : 'white',
                    cursor:'pointer', fontFamily:'Outfit,sans-serif', textAlign:'center',
                    transition:'all .15s',
                  }}>
                    <div style={{ fontSize:22, marginBottom:4 }}>{m.icon}</div>
                    <div style={{ fontSize:12, fontWeight:700, color: isActive ? m.color : '#4A5568' }}>{m.label}</div>
                    {isActive && <div style={{ fontSize:10, color:m.color, marginTop:3, fontWeight:700 }}>✓ Selected</div>}
                  </button>
                );
              })}
            </div>

            {/* Method-specific instructions */}
            {payMethod === 'upi' && (
              <div style={{ background:'rgba(255,45,85,0.05)', border:'1px solid rgba(255,45,85,0.2)', borderRadius:10, padding:13, marginBottom:14, textAlign:'center' }}>
                <div style={{ fontSize:26, marginBottom:4 }}>📱</div>
                <div style={{ fontSize:13, fontWeight:800, color:'#FF2D55' }}>UPI: hospital@upi</div>
                <div style={{ fontSize:11, color:'#64748B', marginTop:3 }}>Ask patient to scan &amp; pay <strong>{fmt(bill)}</strong>, then tap Confirm below</div>
              </div>
            )}
            {payMethod === 'card' && (
              <div style={{ background:'rgba(0,102,255,0.05)', border:'1px solid rgba(0,102,255,0.2)', borderRadius:10, padding:13, marginBottom:14, textAlign:'center' }}>
                <div style={{ fontSize:26, marginBottom:4 }}>💳</div>
                <div style={{ fontSize:13, fontWeight:800, color:'#0066FF' }}>POS Terminal</div>
                <div style={{ fontSize:11, color:'#64748B', marginTop:3 }}>Patient swipes/taps card for <strong>{fmt(bill)}</strong>, then tap Confirm below</div>
              </div>
            )}
            {payMethod === 'netbanking' && (
              <div style={{ background:'rgba(255,179,0,0.06)', border:'1px solid rgba(255,179,0,0.25)', borderRadius:10, padding:13, marginBottom:14, textAlign:'center' }}>
                <div style={{ fontSize:26, marginBottom:4 }}>🏦</div>
                <div style={{ fontSize:13, fontWeight:800, color:'#FFB300' }}>Bank Transfer</div>
                <div style={{ fontSize:11, color:'#64748B', marginTop:3 }}>Patient transfers <strong>{fmt(bill)}</strong> to hospital account, then tap Confirm below</div>
              </div>
            )}
            {payMethod === 'cash' && (
              <div style={{ background:'rgba(0,200,83,0.06)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:10, padding:13, marginBottom:14, textAlign:'center' }}>
                <div style={{ fontSize:26, marginBottom:4 }}>💵</div>
                <div style={{ fontSize:13, fontWeight:800, color:'#00C853' }}>Cash at Counter</div>
                <div style={{ fontSize:11, color:'#64748B', marginTop:3 }}>Collect <strong>{fmt(bill)}</strong> cash from patient, then tap Confirm below</div>
              </div>
            )}

            <div style={{ display:'flex', gap:8 }}>
              <Btn onClick={discharge} disabled={processing} color="#00C853" style={{ flex:2 }}>
                {processing ? '⏳ Processing...' : `✅ Confirm Payment & Discharge`}
              </Btn>
              <Btn outline onClick={() => { setDischarging(null); setPayMethod('cash'); }} style={{ flex:1 }}>Cancel</Btn>
            </div>
            <div style={{ textAlign:'center', fontSize:10, color:'#94A3B8', marginTop:8 }}>
              Room will be freed automatically after confirmation
            </div>
          </Modal>
        );
      })()}

      {/* ── Receipt Modal ── */}
      {receipt && (
        <Modal title="🧾 Payment Receipt" onClose={() => setReceipt(null)}>
          <div style={{ textAlign:'center', marginBottom:16 }}>
            <div style={{ fontSize:48, marginBottom:8 }}>✅</div>
            <div style={{ fontSize:20, fontWeight:900, color:'#00C853' }}>Payment Collected!</div>
            <div style={{ fontSize:32, fontWeight:900, color:'#0a1628', margin:'6px 0' }}>{fmt(receipt.totalBill)}</div>
          </div>
          <div style={{ background:'#F8FAFC', borderRadius:10, padding:14, marginBottom:14 }}>
            <div style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'#94A3B8', marginBottom:10 }}>🧾 Official Receipt</div>
            {[
              ['Patient',         receipt.patientName],
              ['Room',            receipt.roomNumber + ' — ' + receipt.roomType],
              ['Days Stayed',     receipt.daysStayed + ' day' + (receipt.daysStayed > 1 ? 's' : '')],
              ['Payment Method',  (receipt.paymentMethod||'').toUpperCase()],
              ['Transaction ID',  receipt.transactionId],
              ['Discharged At',   new Date(receipt.paidAt).toLocaleString('en-IN')],
            ].map(([l,v]) => (
              <div key={l} style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:8, paddingBottom:8, borderBottom:'1px solid #E4E8F0', flexWrap:'wrap', gap:4 }}>
                <span style={{ color:'#64748B', flexShrink:0 }}>{l}</span>
                <span style={{ fontWeight:700, fontFamily: l==='Transaction ID'?'monospace':undefined, wordBreak:'break-all', textAlign:'right' }}>{v}</span>
              </div>
            ))}
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:15, fontWeight:900, color:'#00C853', marginTop:4 }}>
              <span>Total Collected</span><span>{fmt(receipt.totalBill)}</span>
            </div>
          </div>
          <div style={{ background:'rgba(0,200,83,0.07)', border:'1px solid rgba(0,200,83,0.2)', borderRadius:9, padding:'9px 13px', fontSize:12, color:'#00C853', fontWeight:600, marginBottom:14 }}>
            🏥 Room {receipt.roomNumber} is now Available for new admissions
          </div>
          <Btn onClick={() => { setReceipt(null); load(); }} color="#0066FF" style={{ width:'100%' }}>✓ Done — Close Receipt</Btn>
        </Modal>
      )}

      <Toast data={toast} />
    </div>
  );
}

// ── APPOINTMENTS TAB ──────────────────────────────────────────
function AppointmentsTab({ token }) {
  const [appts,   setAppts]   = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [toast,   setToast]   = useState(null);
  const [form,    setForm]    = useState({ patientName:'', patientPhone:'', date:'', time:'', type:'consultation', fee:'', notes:'' });

  const load   = useCallback(async()=>{ try{ const r=await axios.get('/api/hospital/appointments',api(token)); setAppts(r.data); }catch{} },[token]);
  const toast_ = (msg,type='ok')=>{ setToast({msg,type}); setTimeout(()=>setToast(null),3500); };

  useEffect(()=>{ load(); },[load]);

  const add = async () => {
    if (!form.patientName||!form.date||!form.time){ toast_('Name, date and time required','error'); return; }
    try {
      await axios.post('/api/hospital/appointments',{ ...form, fee:parseFloat(form.fee)||0 },api(token));
      toast_('Appointment booked!'); setShowAdd(false);
      setForm({ patientName:'', patientPhone:'', date:'', time:'', type:'consultation', fee:'', notes:'' });
      load();
    } catch(e){ toast_(e.response?.data?.error||'Failed','error'); }
  };

  const cancel   = async id => { try{ await axios.put('/api/hospital/appointments/'+id,{ status:'cancelled' },api(token)); load(); toast_('Appointment cancelled'); }catch{} };
  const complete = async id => { try{ await axios.put('/api/hospital/appointments/'+id,{ status:'completed' },api(token)); load(); toast_('Marked as completed'); }catch{} };

  const today    = new Date().toISOString().split('T')[0];
  const todayA   = appts.filter(a=>a.date===today&&a.status!=='cancelled');
  const upcoming = appts.filter(a=>a.date>today&&a.status!=='cancelled');
  const past     = appts.filter(a=>a.date<today||a.status==='cancelled');

  const ApptCard = ({ a }) => (
    <div style={{ display:'flex', gap:9, alignItems:'center', background:'#F8FAFC', border:'1px solid #E4E8F0', borderRadius:9, padding:10, marginBottom:7 }}>
      <div style={{ textAlign:'center', minWidth:42, background:'white', borderRadius:7, padding:'4px 3px' }}>
        <div style={{ fontSize:13, fontWeight:800, color:'#0066FF' }}>{a.time}</div>
        <div style={{ fontSize:8, color:'#94A3B8', textTransform:'uppercase' }}>TIME</div>
      </div>
      <div style={{ flex:1 }}>
        <div style={{ fontSize:13, fontWeight:700, color:'#0a1628' }}>{a.patientName}</div>
        <div style={{ fontSize:11, color:'#64748B', marginTop:2 }}>{a.type} · {a.patientPhone||'—'}{a.fee?` · ${fmt(a.fee)}`:''}</div>
      </div>
      <div style={{ display:'flex', gap:5, alignItems:'center' }}>
        <Badge color={a.status==='completed'?'#00C853':a.status==='cancelled'?'#FF2D55':'#0066FF'}>{a.status}</Badge>
        {a.status==='scheduled'&&<button onClick={()=>complete(a._id)} style={{ background:'none', border:'none', cursor:'pointer', fontSize:12, color:'#00C853', fontWeight:700 }} title="Mark complete">✓</button>}
        {a.status==='scheduled'&&<button onClick={()=>cancel(a._id)} style={{ background:'none', border:'none', cursor:'pointer', fontSize:14, color:'#FF2D55', fontWeight:700 }} title="Cancel">✕</button>}
      </div>
    </div>
  );

  return (
    <div style={S.card}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
        <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>📅 Appointments</div>
        <Btn sm onClick={()=>setShowAdd(true)}>+ Book Appointment</Btn>
      </div>
      {todayA.length>0&&<><div style={{ fontSize:11, fontWeight:700, color:'#0066FF', marginBottom:7, textTransform:'uppercase', letterSpacing:'.5px' }}>Today ({todayA.length})</div>{todayA.map(a=><ApptCard key={a._id} a={a}/>)}</>}
      {upcoming.length>0&&<><div style={{ fontSize:11, fontWeight:700, color:'#FFB300', marginBottom:7, marginTop:12, textTransform:'uppercase', letterSpacing:'.5px' }}>Upcoming</div>{upcoming.slice(0,5).map(a=><ApptCard key={a._id} a={a}/>)}</>}
      {past.length>0&&<><div style={{ fontSize:11, fontWeight:700, color:'#94A3B8', marginBottom:7, marginTop:12, textTransform:'uppercase', letterSpacing:'.5px' }}>Past / Cancelled</div>{past.slice(0,5).map(a=><ApptCard key={a._id} a={a}/>)}</>}
      {appts.length===0&&<div style={{ color:'#94A3B8', fontSize:13 }}>No appointments yet</div>}
      {showAdd&&(
        <Modal title="📅 Book Appointment" onClose={()=>setShowAdd(false)}>
          <Inp label="Patient Name *" value={form.patientName} onChange={e=>setForm({...form,patientName:e.target.value})} placeholder="Full name" />
          <Inp label="Phone" value={form.patientPhone} onChange={e=>setForm({...form,patientPhone:e.target.value})} placeholder="+91 98765..." />
          <Row2>
            <Inp label="Date *" type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} />
            <Inp label="Time *" type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})} />
          </Row2>
          <Row2>
            <Sel label="Type" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
              {['consultation','follow-up','emergency','procedure','checkup'].map(t=><option key={t} value={t}>{t.charAt(0).toUpperCase()+t.slice(1)}</option>)}
            </Sel>
            <Inp label="Fee (₹)" type="number" value={form.fee} onChange={e=>setForm({...form,fee:e.target.value})} placeholder="500" />
          </Row2>
          <Inp label="Notes" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Optional..." />
          <div style={{ display:'flex', gap:8, marginTop:4 }}>
            <Btn onClick={add} style={{ flex:1 }}>Book Appointment</Btn>
            <Btn outline onClick={()=>setShowAdd(false)} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </Modal>
      )}
      <Toast data={toast} />
    </div>
  );
}

// ── ROOM TYPES TAB ────────────────────────────────────────────
function RoomTypesTab({ token }) {
  const [types,    setTypes]    = useState([]);
  const [editing,  setEditing]  = useState(null);
  const [toast,    setToast]    = useState(null);
  const [saving,   setSaving]   = useState(false);

  const load   = useCallback(async()=>{ try{ const r=await axios.get('/api/hospital/room-types',api(token)); setTypes(r.data); }catch{} },[token]);
  const toast_ = (msg,type='ok')=>{ setToast({msg,type}); setTimeout(()=>setToast(null),3500); };
  useEffect(()=>{ load(); },[load]);

  const save = async () => {
    setSaving(true);
    try {
      await axios.put('/api/hospital/room-types/bulk-price', {
        type: editing.type,
        pricePerDay: parseFloat(editing.pricePerDay),
        description: editing.description,
      }, api(token));
      toast_('Price updated for all ' + editing.type + ' rooms!');
      setEditing(null); load();
    } catch(e){ toast_(e.response?.data?.error||'Failed','error'); }
    setSaving(false);
  };

  const occupancy = (t) => t.total === 0 ? 0 : Math.round((t.occupied / t.total) * 100);

  return (
    <div style={S.card}>
      <div style={{ fontSize:15, fontWeight:800, color:'#0a1628', marginBottom:4 }}>🏷️ Room Types & Pricing</div>
      <div style={{ fontSize:12, color:'#64748B', marginBottom:14 }}>Update prices here to apply to all rooms of that type instantly.</div>

      {types.length === 0 && <div style={{ color:'#94A3B8', fontSize:13 }}>No room types found. Add rooms first.</div>}

      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
        {types.map(t => (
          <div key={t.type} style={{ background:'#F8FAFC', border:'1px solid #E4E8F0', borderRadius:12, padding:14 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
              <div>
                <div style={{ fontSize:15, fontWeight:800, color:'#0a1628' }}>{t.type}</div>
                {t.description && <div style={{ fontSize:11, color:'#94A3B8', marginTop:2 }}>{t.description}</div>}
              </div>
              <div style={{ textAlign:'right' }}>
                <div style={{ fontSize:18, fontWeight:900, color:'#0066FF' }}>{fmt(t.pricePerDay)}<span style={{ fontSize:11, fontWeight:400, color:'#94A3B8' }}>/day</span></div>
              </div>
            </div>

            {/* Stats row */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:7, marginBottom:12 }}>
              {[
                ['Total Rooms', t.total, '#0a1628'],
                ['Available', t.available, '#00C853'],
                ['Occupied', t.occupied, '#FF2D55'],
              ].map(([l,v,c])=>(
                <div key={l} style={{ background:'white', borderRadius:8, padding:'8px 10px', textAlign:'center' }}>
                  <div style={{ fontSize:18, fontWeight:900, color:c }}>{v}</div>
                  <div style={{ fontSize:9, color:'#94A3B8', textTransform:'uppercase', letterSpacing:'.4px' }}>{l}</div>
                </div>
              ))}
            </div>

            {/* Occupancy bar */}
            <div style={{ marginBottom:12 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'#64748B', marginBottom:4 }}>
                <span>Occupancy</span><span style={{ fontWeight:700 }}>{occupancy(t)}%</span>
              </div>
              <div style={{ background:'#E4E8F0', borderRadius:20, height:6 }}>
                <div style={{ width:occupancy(t)+'%', background: occupancy(t)>80?'#FF2D55':occupancy(t)>50?'#FFB300':'#00C853', borderRadius:20, height:6, transition:'width .4s' }} />
              </div>
            </div>

            <Btn sm onClick={()=>setEditing({ type:t.type, pricePerDay:t.pricePerDay, description:t.description||'' })} color="#0066FF" style={{ width:'100%' }}>
              ✏️ Update Price &amp; Description
            </Btn>
          </div>
        ))}
      </div>

      {editing && (
        <Modal title={`✏️ Update — ${editing.type}`} onClose={()=>setEditing(null)}>
          <div style={{ background:'rgba(0,102,255,0.06)', border:'1px solid rgba(0,102,255,0.2)', borderRadius:8, padding:10, marginBottom:14, fontSize:12, color:'#0066FF', fontWeight:600 }}>
            This will update the price for ALL rooms of type "{editing.type}" immediately.
          </div>
          <Inp label="Price Per Day (₹) *" type="number" value={editing.pricePerDay}
            onChange={e=>setEditing({...editing,pricePerDay:e.target.value})} placeholder="800" />
          <Inp label="Description" value={editing.description}
            onChange={e=>setEditing({...editing,description:e.target.value})} placeholder="e.g. AC room with attached bathroom" />
          <div style={{ display:'flex', gap:8, marginTop:4 }}>
            <Btn onClick={save} disabled={saving} style={{ flex:1 }}>{saving?'Saving...':'Save Changes'}</Btn>
            <Btn outline onClick={()=>setEditing(null)} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </Modal>
      )}
      <Toast data={toast} />
    </div>
  );
}

// ── MAIN DASHBOARD ────────────────────────────────────────────
export default function HospitalDashboard() {
  const token    = localStorage.getItem('hospital_token');
  const staffRaw = localStorage.getItem('hospital_staff');
  const staff    = staffRaw ? JSON.parse(staffRaw) : {};
  const hospName = staff.hospitalName || 'Hospital';

  const [tab,        setTab]        = useState('rooms');
  const [stats,      setStats]      = useState({ availableRooms:0, occupiedRooms:0, currentPatients:0, todayAppointments:0, totalRooms:0, maintenanceRooms:0, totalRevenue:0, grandRevenue:0 });
  const [lastRefresh,setLastRefresh]= useState(null);

  const loadStats = useCallback(async () => {
    try {
      const r = await axios.get('/api/hospital/stats', api(token));
      setStats(r.data);
      setLastRefresh(new Date());
    } catch {}
  }, [token]);
  useEffect(() => { loadStats(); const t = setInterval(loadStats, 20000); return () => clearInterval(t); }, [loadStats]);

  const logout = () => { localStorage.removeItem('hospital_token'); localStorage.removeItem('hospital_staff'); window.location.href='/login'; };

  const TABS = [['rooms','🛏️ Rooms'],['room-types','🏷️ Room Types'],['admissions','🏥 Admissions'],['appointments','📅 Appointments']];

  return (
    <div style={{ minHeight:'100vh', background:'#F0F2F8', fontFamily:'Outfit,sans-serif' }}>
      {/* Topbar */}
      <div style={{ background:'white', borderBottom:'1px solid #E4E8F0', padding:'0 20px', height:54, display:'flex', alignItems:'center', justifyContent:'space-between', position:'sticky', top:0, zIndex:100 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <div style={{ width:30, height:30, background:'#0066FF', borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontWeight:900, fontSize:14 }}>+</div>
          <span style={{ fontSize:16, fontWeight:800, color:'#0a1628' }}>Hospital<span style={{ color:'#0066FF' }}>MS</span></span>
          <span style={{ fontSize:11, color:'#94A3B8', background:'#F0F2F8', padding:'2px 9px', borderRadius:20 }}>{hospName}</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <div style={{ display:'flex', alignItems:'center', gap:6, background:'#F0F2F8', borderRadius:20, padding:'4px 12px 4px 5px' }}>
            <div style={{ width:24, height:24, background:'#0066FF', borderRadius:50, display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:10, fontWeight:700 }}>
              {staff.name?.[0]?.toUpperCase()||'R'}
            </div>
            <span style={{ fontSize:12, fontWeight:600, color:'#0a1628' }}>{staff.name||'Receptionist'}</span>
          </div>
          <Badge color="#0066FF">Receptionist</Badge>
          <button onClick={logout} style={{ background:'none', border:'1px solid #E4E8F0', borderRadius:7, padding:'5px 12px', fontSize:11, cursor:'pointer', color:'#FF2D55', fontWeight:600 }}>Logout</button>
        </div>
      </div>

      <div style={{ maxWidth:1100, margin:'0 auto', padding:'16px 14px' }}>
        <StatBar stats={stats} lastRefresh={lastRefresh} />
        {/* Tab bar */}
        <div style={{ display:'flex', gap:4, background:'white', padding:4, borderRadius:11, border:'0.5px solid #E4E8F0', marginBottom:14 }}>
          {TABS.map(([id,label])=>(
            <button key={id} onClick={()=>setTab(id)} style={{
              flex:1, padding:'8px 4px', borderRadius:8, border:'none',
              background:tab===id?'#0066FF':'transparent',
              color:tab===id?'white':'#64748B',
              fontSize:12, fontWeight:700, cursor:'pointer', fontFamily:'Outfit,sans-serif'
            }}>{label}</button>
          ))}
        </div>
        {tab==='rooms'        && <RoomsTab token={token} />}
        {tab==='room-types'   && <RoomTypesTab token={token} />}
        {tab==='admissions'   && <AdmissionsTab token={token} />}
        {tab==='appointments' && <AppointmentsTab token={token} />}
      </div>
    </div>
  );
}
