import React, { useState, useEffect, useRef, useCallback } from 'react';

// ── Quick replies differ per role ─────────────────────────────
const QUICK_REPLIES_DRIVER = [
  '🚑 On my way!',
  '📍 I have arrived.',
  '⏳ 5 minutes away',
  '✅ Patient is safe',
  '🏥 Heading to hospital',
  '📞 Please call me',
];
const QUICK_REPLIES_USER = [
  '🙏 Thank you!',
  '📍 I am at the entrance',
  '⏳ Please hurry',
  '🆘 It is an emergency',
  '📞 Please call me',
  '✅ I can see you',
];

const REACTIONS = ['👍','❤️','🙏','😮','😢'];

// ── Helpers ───────────────────────────────────────────────────
const fmtTime = (d) => d ? new Date(d).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : '';
const fmtDateLabel = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const today = new Date();
  const yest  = new Date(); yest.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yest.toDateString())  return 'Yesterday';
  return date.toLocaleDateString('en-IN', { day:'2-digit', month:'short' });
};
const newDay = (msgs, i) => {
  if (i === 0) return true;
  return new Date(msgs[i-1].time).toDateString() !== new Date(msgs[i].time).toDateString();
};
const msgKey = (m, i) => `${m.senderId}-${m.time || i}`;

// ── Message bubble ────────────────────────────────────────────
function Bubble({ msg, isMe, onReact, reactions }) {
  const [showPicker, setShowPicker] = useState(false);
  const timer = useRef(null);

  const startHold = () => { timer.current = setTimeout(() => setShowPicker(true), 500); };
  const endHold   = () => clearTimeout(timer.current);

  const rxMap = reactions || {};
  const rxEntries = Object.entries(rxMap).filter(([,c]) => c > 0);

  return (
    <div style={{ display:'flex', justifyContent: isMe ? 'flex-end' : 'flex-start',
      marginBottom: rxEntries.length ? 18 : 2, position:'relative' }}>

      {/* Reaction picker */}
      {showPicker && (
        <div style={{ position:'absolute', bottom:'calc(100% + 6px)',
          [isMe?'right':'left']: 0, background:'white',
          border:'0.5px solid #E4E8F0', borderRadius:22, padding:'6px 10px',
          display:'flex', gap:8, zIndex:200,
          boxShadow:'0 4px 20px rgba(0,0,0,0.14)' }}>
          {REACTIONS.map(r => (
            <span key={r} onMouseDown={() => { onReact(msgKey(msg, 0), r); setShowPicker(false); }}
              style={{ fontSize:20, cursor:'pointer', lineHeight:1 }}>{r}</span>
          ))}
          <span onMouseDown={() => setShowPicker(false)}
            style={{ fontSize:13, color:'#8896B0', cursor:'pointer', alignSelf:'center' }}>✕</span>
        </div>
      )}

      {/* Bubble */}
      <div onMouseDown={startHold} onMouseUp={endHold}
        onTouchStart={startHold} onTouchEnd={endHold}
        onMouseLeave={() => { endHold(); setShowPicker(false); }}
        style={{
          maxWidth:'78%', position:'relative',
          background: isMe ? '#FF2D55' : '#F0F2F8',
          color: isMe ? 'white' : '#0a1628',
          borderRadius: isMe ? '16px 16px 3px 16px' : '16px 16px 16px 3px',
          padding:'10px 14px', cursor:'default', userSelect:'none',
        }}>
        {!isMe && msg.senderName && (
          <div style={{ fontSize:10, fontWeight:700, color:'#8896B0', marginBottom:3 }}>
            {msg.senderName}
          </div>
        )}
        <div style={{ fontSize:13, lineHeight:1.55, wordBreak:'break-word' }}>{msg.message}</div>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end',
          gap:4, marginTop:5, opacity:.65, fontSize:10 }}>
          <span>{fmtTime(msg.time)}</span>
          {isMe && <span style={{ fontSize:12 }}>{msg.read ? '✓✓' : '✓'}</span>}
        </div>

        {/* Emoji reactions */}
        {rxEntries.length > 0 && (
          <div style={{ position:'absolute', bottom:-16, [isMe?'right':'left']:8,
            background:'white', border:'0.5px solid #E4E8F0', borderRadius:12,
            padding:'2px 7px', display:'flex', gap:4, fontSize:13,
            boxShadow:'0 2px 6px rgba(0,0,0,0.09)' }}>
            {rxEntries.map(([e,c]) => <span key={e}>{e}{c > 1 ? c : ''}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ══════════════════════════════════════════════════════════════
export default function RealTimeChat({ socket, ride, user, role, onClose, onStartCall, callAvailable }) {
  const [messages,      setMessages]      = useState([]);
  const [text,          setText]          = useState('');
  const [remoteTyping,  setRemoteTyping]  = useState(false);
  const [sending,       setSending]       = useState(false);
  const [atBottom,      setAtBottom]      = useState(true);
  const [showDown,      setShowDown]      = useState(false);
  const [unread,        setUnread]        = useState(0);
  const [reactions,     setReactions]     = useState({});
  const [connected,     setConnected]     = useState(!!socket?.connected);
  const [offlineQ,      setOfflineQ]      = useState([]);

  const listRef     = useRef(null);
  const bottomRef   = useRef(null);
  const inputRef    = useRef(null);
  const seenRef     = useRef(new Set());
  const typingOut   = useRef(null);
  const myTyping    = useRef(false);
  const rideIdStr   = ride?._id?.toString();

  // ── Scroll helpers ────────────────────────────────────────
  const toBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    setUnread(0);
    setShowDown(false);
  }, []);

  const onScroll = () => {
    if (!listRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    const bottom = scrollHeight - scrollTop - clientHeight < 70;
    setAtBottom(bottom);
    if (bottom) { setUnread(0); setShowDown(false); }
    else setShowDown(true);
  };

  useEffect(() => {
    if (atBottom) toBottom();
  }, [messages, atBottom, toBottom]);

  // ── Mount: focus input ────────────────────────────────────
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 80);
    toBottom(false);
  }, [toBottom]);

  // ── Socket listeners ──────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onConnect    = () => { setConnected(true); flushQueue(); };
    const onDisconnect = () => setConnected(false);

    const onMsg = (msg) => {
      if (!msg || msg.rideId?.toString() !== rideIdStr) return;
      const key = `${msg.senderId}-${msg.time}`;
      if (seenRef.current.has(key)) return;
      seenRef.current.add(key);

      const isMe = msg.senderId === user.id;
      setMessages(prev => [...prev, { ...msg, read: false }]);

      if (!isMe) {
        // Emit read receipt
        socket.emit('chat:read', { rideId: rideIdStr, senderId: msg.senderId });
        if (!atBottom) setUnread(u => u + 1);
      }
    };

    const onTyping = ({ rideId, senderId }) => {
      if (rideId !== rideIdStr || senderId === user.id) return;
      setRemoteTyping(true);
      clearTimeout(typingOut.current);
      typingOut.current = setTimeout(() => setRemoteTyping(false), 3500);
    };

    const onStopTyping = ({ rideId, senderId }) => {
      if (rideId !== rideIdStr || senderId === user.id) return;
      setRemoteTyping(false);
    };

    const onRead = ({ senderId }) => {
      if (senderId !== user.id) return; // remote read my messages
      setMessages(prev => prev.map(m =>
        m.senderId === user.id ? { ...m, read: true } : m
      ));
    };

    const onReaction = ({ msgId, emoji }) => {
      setReactions(prev => {
        const cur = { ...(prev[msgId] || {}) };
        cur[emoji] = (cur[emoji] || 0) + 1;
        return { ...prev, [msgId]: cur };
      });
    };

    socket.on('connect',          onConnect);
    socket.on('disconnect',       onDisconnect);
    socket.on('chat_message',     onMsg);
    socket.on('chat:typing',      onTyping);
    socket.on('chat:stop_typing', onStopTyping);
    socket.on('chat:read',        onRead);
    socket.on('chat:reaction',    onReaction);

    return () => {
      socket.off('connect',          onConnect);
      socket.off('disconnect',       onDisconnect);
      socket.off('chat_message',     onMsg);
      socket.off('chat:typing',      onTyping);
      socket.off('chat:stop_typing', onStopTyping);
      socket.off('chat:read',        onRead);
      socket.off('chat:reaction',    onReaction);
    };
  }, [socket, rideIdStr, user.id, atBottom]); // eslint-disable-line

  // ── Offline queue flush ───────────────────────────────────
  const flushQueue = useCallback(() => {
    if (!socket?.connected || offlineQ.length === 0) return;
    offlineQ.forEach(p => socket.emit('chat_message', p));
    setOfflineQ([]);
  }, [socket, offlineQ]);

  // ── Handle typing emit ────────────────────────────────────
  const handleChange = (e) => {
    setText(e.target.value);
    if (!socket || !rideIdStr) return;
    if (!myTyping.current) {
      myTyping.current = true;
      socket.emit('chat:typing', { rideId: rideIdStr, senderId: user.id, senderRole: role });
    }
    clearTimeout(typingOut.current);
    typingOut.current = setTimeout(() => {
      myTyping.current = false;
      socket.emit('chat:stop_typing', { rideId: rideIdStr, senderId: user.id });
    }, 2200);
  };

  // ── Send message ──────────────────────────────────────────
  const send = useCallback((override) => {
    const body = (override || text).trim();
    if (!body || !ride) return;

    const now = new Date().toISOString();
    const key  = `${user.id}-${now}`;

    // Optimistic add (show immediately)
    const optimistic = { rideId: rideIdStr, senderId: user.id, senderName: user.name, senderRole: role, message: body, time: now, read: false };
    seenRef.current.add(key);
    setMessages(prev => [...prev, optimistic]);

    const payload = { rideId: rideIdStr, senderId: user.id, senderName: user.name, senderRole: role, message: body };

    if (socket?.connected) {
      socket.emit('chat_message', payload);
    } else {
      setOfflineQ(q => [...q, payload]);
    }

    myTyping.current = false;
    socket?.emit('chat:stop_typing', { rideId: rideIdStr, senderId: user.id });
    if (!override) setText('');
    setSending(true);
    setTimeout(() => setSending(false), 200);
  }, [text, ride, rideIdStr, user, role, socket]);

  // ── React to message ──────────────────────────────────────
  const handleReact = useCallback((mKey, emoji) => {
    setReactions(prev => {
      const cur = { ...(prev[mKey] || {}) };
      cur[emoji] = (cur[emoji] || 0) + 1;
      return { ...prev, [mKey]: cur };
    });
    socket?.emit('chat:reaction', { rideId: rideIdStr, msgId: mKey, emoji, senderId: user.id });
  }, [socket, rideIdStr, user.id]);

  // ── Derived ───────────────────────────────────────────────
  const remoteName = role === 'user'
    ? (ride?.driverName    || 'Driver')
    : (ride?.patientName   || 'Patient');
  const remoteInfo = role === 'user'
    ? (ride?.ambulanceNumber ? `🚑 ${ride.ambulanceNumber}` : (ride?.driverPhone || ''))
    : (ride?.patientPhone   || '');

  const QUICK = role === 'driver' ? QUICK_REPLIES_DRIVER : QUICK_REPLIES_USER;
  const accentColor = role === 'driver' ? '#FF2D55' : '#FF2D55';

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)',
      zIndex:9999, display:'flex', alignItems:'flex-end', justifyContent:'center' }}
      role="dialog" aria-modal="true" aria-label="Chat">

      <div style={{ background:'white', width:'100%', maxWidth:500, maxHeight:'90vh',
        display:'flex', flexDirection:'column', borderRadius:'20px 20px 0 0',
        boxShadow:'0 -10px 44px rgba(0,0,0,0.28)', overflow:'hidden' }}>

        {/* ── Header ── */}
        <div style={{ background: accentColor, padding:'14px 16px',
          display:'flex', alignItems:'center', gap:11, flexShrink:0 }}>
          <div style={{ width:42, height:42, borderRadius:12,
            background:'rgba(255,255,255,0.2)',
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:20, flexShrink:0 }}>
            {role === 'user' ? '🚑' : '🧑‍⚕️'}
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:15, fontWeight:800, color:'white',
              display:'flex', alignItems:'center', gap:7 }}>
              {remoteName}
              <span style={{ width:7, height:7, borderRadius:'50%', flexShrink:0,
                background: connected ? '#90EE90' : 'rgba(255,255,255,0.35)' }} />
            </div>
            {remoteInfo && (
              <div style={{ fontSize:11, color:'rgba(255,255,255,0.72)', marginTop:2 }}>
                {remoteInfo}
              </div>
            )}
            {remoteTyping && (
              <div style={{ fontSize:11, color:'rgba(255,255,255,0.8)', marginTop:2, fontStyle:'italic' }}>
                typing...
              </div>
            )}
          </div>

          {/* Call button */}
          {callAvailable && (
            <button onClick={onStartCall}
              style={{ width:38, height:38, borderRadius:'50%',
                background:'rgba(255,255,255,0.22)', border:'none',
                cursor:'pointer', fontSize:18, display:'flex',
                alignItems:'center', justifyContent:'center',
                color:'white', transition:'background 0.18s' }}
              title="Start voice call" aria-label="Start voice call"
              onMouseEnter={e => e.currentTarget.style.background='rgba(255,255,255,0.35)'}
              onMouseLeave={e => e.currentTarget.style.background='rgba(255,255,255,0.22)'}>
              📞
            </button>
          )}

          <button onClick={onClose}
            style={{ width:34, height:34, borderRadius:9,
              background:'rgba(255,255,255,0.2)', border:'none',
              cursor:'pointer', fontSize:17, color:'white' }}
            aria-label="Close chat">✕</button>
        </div>

        {/* Offline banner */}
        {!connected && (
          <div style={{ background:'#FF2D55', color:'white', fontSize:11,
            padding:'5px 14px', textAlign:'center', flexShrink:0 }}>
            ⚠️ Reconnecting… messages queued ({offlineQ.length})
          </div>
        )}

        {/* ── Messages ── */}
        <div ref={listRef} onScroll={onScroll}
          style={{ flex:1, overflowY:'auto', padding:'14px 14px 6px',
            display:'flex', flexDirection:'column', gap:6 }}
          role="log" aria-live="polite" aria-label="Messages">

          {messages.length === 0 && (
            <div style={{ textAlign:'center', padding:'48px 20px', color:'#8896B0' }}>
              <div style={{ fontSize:44, marginBottom:10 }}>💬</div>
              <div style={{ fontSize:14, fontWeight:700, marginBottom:5 }}>Start the conversation</div>
              <div style={{ fontSize:12 }}>Messages appear here in real time</div>
            </div>
          )}

          {messages.map((msg, i) => {
            const isMe = msg.senderId === user.id;
            const key  = msgKey(msg, i);
            return (
              <React.Fragment key={key}>
                {newDay(messages, i) && (
                  <div style={{ textAlign:'center', margin:'10px 0 6px' }}>
                    <span style={{ fontSize:10, color:'#8896B0', background:'#F0F2F8',
                      padding:'3px 12px', borderRadius:10 }}>
                      {fmtDateLabel(msg.time)}
                    </span>
                  </div>
                )}
                <Bubble
                  msg={msg}
                  isMe={isMe}
                  onReact={handleReact}
                  reactions={reactions[key]}
                />
              </React.Fragment>
            );
          })}

          {/* Typing dots */}
          {remoteTyping && (
            <div style={{ display:'flex', justifyContent:'flex-start', marginTop:2 }}>
              <div style={{ background:'#F0F2F8', borderRadius:'14px 14px 14px 3px',
                padding:'10px 14px', display:'flex', gap:5, alignItems:'center' }}>
                {[0,1,2].map(i => (
                  <div key={i} style={{ width:7, height:7, borderRadius:'50%', background:'#8896B0',
                    animation:'bounce 1.1s ease-in-out ' + (i*0.18) + 's infinite' }} />
                ))}
              </div>
            </div>
          )}

          <div ref={bottomRef} style={{ height:1 }} />
        </div>

        {/* Scroll-to-bottom + unread badge */}
        {showDown && (
          <button onClick={() => toBottom(true)}
            style={{ position:'absolute', bottom:88, right:16,
              width:38, height:38, borderRadius:'50%', background:accentColor,
              color:'white', border:'none', cursor:'pointer', fontSize:16,
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:'0 3px 14px rgba(255,45,85,0.4)' }}
            aria-label="Scroll to latest">
            {unread > 0
              ? <span style={{ fontSize:12, fontWeight:700 }}>{unread}</span>
              : '↓'}
          </button>
        )}

        {/* ── Quick replies ── */}
        <div style={{ display:'flex', gap:7, overflowX:'auto', padding:'7px 12px 0',
          borderTop:'1px solid #F0F2F8', flexShrink:0 }}>
          {QUICK.map(q => (
            <button key={q} onClick={() => send(q)}
              style={{ padding:'5px 12px', background:'#F0F2F8', border:'1px solid #E4E8F0',
                borderRadius:20, fontSize:11, fontWeight:600, color:'#4A5568',
                cursor:'pointer', whiteSpace:'nowrap', flexShrink:0, fontFamily:'inherit' }}>
              {q}
            </button>
          ))}
        </div>

        {/* ── Input bar ── */}
        <div style={{ padding:'8px 12px 14px', display:'flex', gap:9,
          alignItems:'flex-end', flexShrink:0 }}>
          <div style={{ flex:1, position:'relative' }}>
            <textarea
              ref={inputRef}
              value={text}
              onChange={handleChange}
              onKeyDown={e => { if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Type a message… (Enter to send)"
              maxLength={500} rows={1}
              style={{ width:'100%', padding:'11px 42px 11px 15px',
                background:'#F0F2F8', border:'1.5px solid #E4E8F0',
                borderRadius:24, fontSize:13, fontFamily:'Outfit,sans-serif',
                outline:'none', resize:'none', lineHeight:1.5,
                maxHeight:110, overflowY:'auto', transition:'border-color .18s',
                boxSizing:'border-box', color:'#0a1628' }}
              onFocus={e => e.target.style.borderColor = accentColor}
              onBlur={e => e.target.style.borderColor = '#E4E8F0'}
              aria-label="Message input"
            />
            {text.length > 420 && (
              <div style={{ position:'absolute', right:12, bottom:7,
                fontSize:9, color: text.length > 480 ? '#FF2D55' : '#8896B0' }}>
                {500 - text.length}
              </div>
            )}
          </div>
          <button onClick={() => send()} disabled={!text.trim() || sending}
            style={{ width:46, height:46, borderRadius:'50%', flexShrink:0,
              background: text.trim() ? accentColor : '#E4E8F0', border:'none',
              cursor: text.trim() ? 'pointer' : 'not-allowed', fontSize:19,
              display:'flex', alignItems:'center', justifyContent:'center',
              transition:'background .18s, transform .1s',
              transform: sending ? 'scale(0.9)' : 'scale(1)' }}
            aria-label="Send message">
            {sending ? '⏳' : '↑'}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes bounce {
          0%,60%,100% { transform: translateY(0); }
          30%           { transform: translateY(-6px); }
        }
      `}</style>
    </div>
  );
}
