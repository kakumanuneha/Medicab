import React, { useState, useEffect, useRef, useCallback } from 'react';

// ── Free public STUN servers ──────────────────────────────────
const ICE_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    { urls: ['stun:stun.cloudflare.com:3478'] },
  ],
};

function fmtDuration(s) {
  return `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;
}

// ══════════════════════════════════════════════════════════════
//  INCOMING CALL SCREEN
// ══════════════════════════════════════════════════════════════
export function IncomingCallModal({ callerName, callerRole, onAccept, onReject }) {
  const [pulse, setPulse] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setPulse(p => !p), 700);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{ position:'fixed', inset:0, background:'#0a0e1a', zIndex:10000,
      display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:24 }}
      role="dialog" aria-modal="true" aria-label="Incoming call">

      {/* Ripple avatar */}
      <div style={{ position:'relative', width:110, height:110 }}>
        {[0,1,2].map(i => (
          <div key={i} style={{
            position:'absolute', inset:0, borderRadius:'50%',
            border:'2px solid rgba(0,200,83,0.3)',
            transform:'scale(' + (1 + i * 0.35) + ')',
            animation:'ring 1.8s ease-out ' + (i * 0.4) + 's infinite',
            opacity: pulse ? 0.8 : 0.3,
            transition:'opacity 0.3s',
          }} />
        ))}
        <div style={{
          position:'absolute', inset:8, borderRadius:'50%',
          background: pulse ? '#00C853' : '#009940',
          display:'flex', alignItems:'center', justifyContent:'center',
          fontSize:40, transition:'background 0.3s',
          boxShadow:'0 0 0 4px rgba(0,200,83,0.2)',
        }}>
          {callerRole === 'driver' ? '🚑' : '🧑‍⚕️'}
        </div>
      </div>

      <div style={{ textAlign:'center' }}>
        <div style={{ fontSize:12, color:'rgba(255,255,255,0.5)', letterSpacing:1.5, textTransform:'uppercase', marginBottom:8 }}>
          Incoming voice call
        </div>
        <div style={{ fontSize:24, fontWeight:800, color:'white', marginBottom:5 }}>{callerName}</div>
        <div style={{ fontSize:13, color:'rgba(255,255,255,0.45)' }}>
          {callerRole === 'driver' ? 'Ambulance Driver' : 'Patient'}
        </div>
      </div>

      <div style={{ display:'flex', gap:48, alignItems:'center', marginTop:8 }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:8 }}>
          <button onClick={onReject} style={{
            width:68, height:68, borderRadius:'50%', background:'#FF2D55',
            border:'none', cursor:'pointer', fontSize:28,
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow:'0 6px 24px rgba(255,45,85,0.5)',
          }} aria-label="Decline call">📵</button>
          <span style={{ fontSize:11, color:'rgba(255,255,255,0.4)' }}>Decline</span>
        </div>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:8 }}>
          <button onClick={onAccept} style={{
            width:68, height:68, borderRadius:'50%', background:'#00C853',
            border:'none', cursor:'pointer', fontSize:28,
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow:'0 6px 24px rgba(0,200,83,0.5)',
          }} aria-label="Answer call">📞</button>
          <span style={{ fontSize:11, color:'rgba(255,255,255,0.4)' }}>Answer</span>
        </div>
      </div>

      <style>{`
        @keyframes ring {
          0%   { transform: scale(1);   opacity: 0.7; }
          100% { transform: scale(2.2); opacity: 0;   }
        }
      `}</style>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  ACTIVE CALL SCREEN
// ══════════════════════════════════════════════════════════════
export function ActiveCallScreen({ remoteName, remoteRole, callState, onHangUp,
  remoteStream, isMuted, onToggleMute, isSpeaker, onToggleSpeaker, callError }) {

  const [secs, setSecs] = useState(0);
  const [bars, setBars] = useState(Array(14).fill(4));
  const remoteAudioRef  = useRef(null);
  const connected = callState === 'active' && !!remoteStream;

  useEffect(() => {
    const t = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Animate sound bars when connected
  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => {
      setBars(Array.from({ length:14 }, () => 4 + Math.floor(Math.random() * 28)));
    }, 150);
    return () => clearInterval(t);
  }, [connected]);

  // Attach remote audio
  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  return (
    <div style={{ position:'fixed', inset:0, background:'#0a0e1a', zIndex:10000,
      display:'flex', flexDirection:'column', alignItems:'center',
      justifyContent:'space-between', padding:'60px 24px 52px' }}
      role="dialog" aria-modal="true" aria-label="Active call">

      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display:'none' }} />

      {/* Remote party */}
      <div style={{ textAlign:'center' }}>
        <div style={{
          width:88, height:88, borderRadius:'50%', margin:'0 auto 20px',
          background: remoteRole==='driver' ? 'rgba(0,200,83,0.15)' : 'rgba(255,45,85,0.15)',
          border:'3px solid ' + (remoteRole==='driver' ? '#00C853' : '#FF2D55'),
          display:'flex', alignItems:'center', justifyContent:'center', fontSize:40,
          boxShadow:'0 0 0 6px ' + (remoteRole==='driver' ? 'rgba(0,200,83,0.1)' : 'rgba(255,45,85,0.1)'),
        }}>
          {remoteRole==='driver' ? '🚑' : '🧑‍⚕️'}
        </div>
        <div style={{ fontSize:26, fontWeight:700, color:'white', marginBottom:6 }}>{remoteName}</div>
        <div style={{ fontSize:13, color:'rgba(255,255,255,0.45)', marginBottom:18 }}>
          {remoteRole==='driver' ? 'Ambulance Driver' : 'Patient'}
        </div>
        <div style={{
          fontSize:34, fontWeight:300, color: connected ? '#00C853' : '#FFB300',
          fontFamily:'monospace', letterSpacing:4, marginBottom:8,
        }}>
          {fmtDuration(secs)}
        </div>
        <div style={{ fontSize:12, color:'rgba(255,255,255,0.3)' }}>
          {callState==='calling' ? '📡 Ringing...' : connected ? '🔴 Connected' : '⏳ Connecting...'}
        </div>
        {callError && (
          <div style={{ fontSize:12, color:'#FF2D55', marginTop:8, background:'rgba(255,45,85,0.1)',
            borderRadius:8, padding:'6px 14px' }}>
            ⚠️ {callError}
          </div>
        )}
      </div>

      {/* Sound wave bars */}
      <div style={{ display:'flex', alignItems:'center', gap:3, height:48 }}>
        {bars.map((h,i) => (
          <div key={i} style={{
            width:4, borderRadius:2,
            background: connected ? (i%3===0 ? '#00C853' : 'rgba(0,200,83,0.6)') : 'rgba(255,255,255,0.12)',
            height: connected ? h : 4,
            transition:'height 0.12s ease',
          }} />
        ))}
      </div>

      {/* Controls */}
      <div style={{ display:'flex', gap:32, alignItems:'center' }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:7 }}>
          <button onClick={onToggleMute} style={{
            width:58, height:58, borderRadius:'50%',
            background: isMuted ? '#FF2D55' : 'rgba(255,255,255,0.1)',
            border:'1px solid ' + (isMuted ? '#FF2D55' : 'rgba(255,255,255,0.15)'),
            cursor:'pointer', fontSize:22, display:'flex', alignItems:'center', justifyContent:'center',
          }} aria-label={isMuted ? 'Unmute' : 'Mute'}>
            {isMuted ? '🔇' : '🎤'}
          </button>
          <span style={{ fontSize:10, color:'rgba(255,255,255,0.35)' }}>{isMuted ? 'Unmute' : 'Mute'}</span>
        </div>

        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:7 }}>
          <button onClick={onHangUp} style={{
            width:76, height:76, borderRadius:'50%', background:'#FF2D55',
            border:'none', cursor:'pointer', fontSize:32,
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow:'0 8px 28px rgba(255,45,85,0.5)',
          }} aria-label="End call">📵</button>
          <span style={{ fontSize:10, color:'rgba(255,255,255,0.35)' }}>End call</span>
        </div>

        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:7 }}>
          <button onClick={onToggleSpeaker} style={{
            width:58, height:58, borderRadius:'50%',
            background: isSpeaker ? '#0066FF' : 'rgba(255,255,255,0.1)',
            border:'1px solid ' + (isSpeaker ? '#0066FF' : 'rgba(255,255,255,0.15)'),
            cursor:'pointer', fontSize:22, display:'flex', alignItems:'center', justifyContent:'center',
          }} aria-label={isSpeaker ? 'Earpiece' : 'Speaker'}>
            {isSpeaker ? '🔊' : '🔈'}
          </button>
          <span style={{ fontSize:10, color:'rgba(255,255,255,0.35)' }}>{isSpeaker ? 'Speaker' : 'Earpiece'}</span>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  useRealTimeCall — fully working WebRTC hook
//
//  Signaling flow:
//    Caller  → call:start  → Callee shows IncomingCallModal
//    Caller  → call:offer  (sent after callee accepts & sends call:ready)
//    Callee  → call:ready  → Caller sends offer
//    Callee  → call:answer → Caller sets remote desc
//    Both    ↔ call:ice    (trickle ICE)
//    Either  → call:end    → both hang up
// ══════════════════════════════════════════════════════════════
export function useRealTimeCall({ socket, user, ride, role }) {
  const [callState,    setCallState]    = useState('idle'); // idle|calling|incoming|connecting|active
  const [incomingData, setIncomingData] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted,      setIsMuted]      = useState(false);
  const [isSpeaker,    setIsSpeaker]    = useState(false);
  const [callError,    setCallError]    = useState('');

  const pcRef             = useRef(null);
  const localStreamRef    = useRef(null);
  const pendingIceRef     = useRef([]);   // ICE candidates queued before remote desc
  const isCallerRef       = useRef(false);
  const remoteSetRef      = useRef(false);

  // ── Cleanup everything ────────────────────────────────────
  const cleanup = useCallback(() => {
    if (pcRef.current) { pcRef.current.close(); pcRef.current = null; }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
      localStreamRef.current = null;
    }
    pendingIceRef.current = [];
    isCallerRef.current   = false;
    remoteSetRef.current  = false;
    setRemoteStream(null);
    setCallState('idle');
    setIncomingData(null);
    setCallError('');
    setIsMuted(false);
  }, []);

  // ── Create RTCPeerConnection ──────────────────────────────
  const createPC = useCallback(() => {
    const pc = new RTCPeerConnection(ICE_CONFIG);

    pc.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        setRemoteStream(e.streams[0]);
        setCallState('active');
      }
    };

    pc.onicecandidate = (e) => {
      if (!e.candidate || !socket || !ride) return;
      socket.emit('call:ice', {
        rideId: ride._id.toString(),
        candidate: e.candidate.toJSON(),
        targetRole: role === 'user' ? 'driver' : 'user',
      });
    };

    pc.onconnectionstatechange = () => {
      if (['disconnected','failed','closed'].includes(pc.connectionState)) {
        setCallError('Call disconnected.');
        cleanup();
      }
    };

    pcRef.current   = pc;
    remoteSetRef.current = false;
    return pc;
  }, [socket, ride, role, cleanup]);

  // ── Apply queued ICE candidates ───────────────────────────
  const flushIce = useCallback(async () => {
    if (!pcRef.current || !remoteSetRef.current) return;
    for (const c of pendingIceRef.current) {
      try { await pcRef.current.addIceCandidate(new RTCIceCandidate(c)); } catch {}
    }
    pendingIceRef.current = [];
  }, []);

  // ── Get microphone ────────────────────────────────────────
  const getMic = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
    localStreamRef.current = stream;
    return stream;
  }, []);

  // ── CALLER: start a call ──────────────────────────────────
  const startCall = useCallback(async () => {
    if (!socket || !ride || !user || callState !== 'idle') return;
    try {
      setCallState('calling');
      setCallError('');
      isCallerRef.current = true;

      const stream = await getMic();
      const pc     = createPC();
      stream.getTracks().forEach(t => pc.addTrack(t, stream));

      // Tell the other party — the offer is sent when they signal ready
      socket.emit('call:start', {
        rideId:     ride._id.toString(),
        callerId:   user.id,
        callerRole: role,
        callerName: user.name,
      });
    } catch (err) {
      setCallError('Microphone access denied. Allow mic in browser settings.');
      setCallState('idle');
    }
  }, [socket, ride, user, role, callState, getMic, createPC]);

  // ── CALLEE: accept call ───────────────────────────────────
  const acceptCall = useCallback(async () => {
    if (!incomingData || !socket) return;
    try {
      setCallState('connecting');
      setCallError('');
      isCallerRef.current = false;

      const stream = await getMic();
      const pc     = createPC();
      stream.getTracks().forEach(t => pc.addTrack(t, stream));

      // Tell caller we're ready — they will now send the offer
      socket.emit('call:ready', {
        rideId:     ride._id.toString(),
        targetRole: incomingData.callerRole,
      });
    } catch (err) {
      setCallError('Microphone access denied. Allow mic in browser settings.');
      setCallState('idle');
    }
  }, [incomingData, socket, ride, getMic, createPC]);

  // ── Reject incoming call ──────────────────────────────────
  const rejectCall = useCallback(() => {
    if (!socket || !ride) return;
    socket.emit('call:reject', { rideId: ride._id.toString() });
    cleanup();
  }, [socket, ride, cleanup]);

  // ── Hang up ───────────────────────────────────────────────
  const hangUp = useCallback(() => {
    if (!socket || !ride) return;
    socket.emit('call:end', { rideId: ride._id.toString() });
    cleanup();
  }, [socket, ride, cleanup]);

  // ── Toggle mute ───────────────────────────────────────────
  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = !t.enabled; });
    setIsMuted(m => !m);
  }, []);

  const toggleSpeaker = useCallback(() => setIsSpeaker(s => !s), []);

  // ── Socket event listeners ────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // Someone is calling us
    const onIncoming = (data) => {
      if (callState !== 'idle') return;
      setIncomingData(data);
      setCallState('incoming');
    };

    // Callee is ready → Caller creates & sends offer
    const onReady = async () => {
      if (!pcRef.current || !isCallerRef.current) return;
      try {
        const offer = await pcRef.current.createOffer({ offerToReceiveAudio:true });
        await pcRef.current.setLocalDescription(offer);
        socket.emit('call:offer', {
          rideId:     ride._id.toString(),
          offer:      pcRef.current.localDescription,
          targetRole: role === 'user' ? 'driver' : 'user',
        });
      } catch (err) { console.error('offer error', err); }
    };

    // Callee receives offer → creates answer
    const onOffer = async (data) => {
      if (!pcRef.current || isCallerRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
        remoteSetRef.current = true;
        await flushIce();
        const answer = await pcRef.current.createAnswer();
        await pcRef.current.setLocalDescription(answer);
        socket.emit('call:answer', {
          rideId:     ride._id.toString(),
          answer:     pcRef.current.localDescription,
          targetRole: role === 'user' ? 'driver' : 'user',
        });
      } catch (err) { console.error('answer error', err); }
    };

    // Caller receives answer
    const onAnswer = async (data) => {
      if (!pcRef.current || !isCallerRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
        remoteSetRef.current = true;
        await flushIce();
        setCallState('active');
      } catch (err) { console.error('setAnswer error', err); }
    };

    // ICE candidate from remote
    const onIce = async (data) => {
      if (!data.candidate) return;
      if (pcRef.current && remoteSetRef.current) {
        try { await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch {}
      } else {
        pendingIceRef.current.push(data.candidate);
      }
    };

    const onEnded  = () => { cleanup(); };
    const onReject = () => { setCallError('Call was declined.'); cleanup(); };

    socket.on('call:incoming', onIncoming);
    socket.on('call:ready',    onReady);
    socket.on('call:offer',    onOffer);
    socket.on('call:answer',   onAnswer);
    socket.on('call:ice',      onIce);
    socket.on('call:ended',    onEnded);
    socket.on('call:rejected', onReject);

    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:ready',    onReady);
      socket.off('call:offer',    onOffer);
      socket.off('call:answer',   onAnswer);
      socket.off('call:ice',      onIce);
      socket.off('call:ended',    onEnded);
      socket.off('call:rejected', onReject);
    };
  }, [socket, callState, role, ride, cleanup, flushIce]); // eslint-disable-line

  useEffect(() => () => cleanup(), [cleanup]);

  // ── Build UI ──────────────────────────────────────────────
  const remoteName = incomingData?.callerName
    || (role === 'user' ? ride?.driverName : ride?.patientName)
    || 'Unknown';
  const remoteRole = role === 'user' ? 'driver' : 'user';

  const ui = (
    <>
      {callState === 'incoming' && incomingData && (
        <IncomingCallModal
          callerName={incomingData.callerName}
          callerRole={incomingData.callerRole}
          onAccept={acceptCall}
          onReject={rejectCall}
        />
      )}
      {['calling','connecting','active'].includes(callState) && (
        <ActiveCallScreen
          remoteName={remoteName}
          remoteRole={remoteRole}
          callState={callState}
          onHangUp={hangUp}
          remoteStream={remoteStream}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          isSpeaker={isSpeaker}
          onToggleSpeaker={toggleSpeaker}
          callError={callError}
        />
      )}
    </>
  );

  return { callState, callError, startCall, hangUp, ui, isIdle: callState === 'idle' };
}
