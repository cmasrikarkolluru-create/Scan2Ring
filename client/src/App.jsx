import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import './index.css';

const SERVER_URL = 'http://localhost:3001';

function App() {
  const [status, setStatus] = useState('Idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [homeownerId, setHomeownerId] = useState('');
  
  const videoRef = useRef(null);
  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    // Extract ID from URL (e.g., ?id=SCAN2RING-XXXXX)
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (id) {
      setHomeownerId(id);
    } else {
      setErrorMsg("Invalid QR Code: Missing Homeowner ID in URL");
    }

    socketRef.current = io(SERVER_URL);

    socketRef.current.on('call-accepted', async ({ homeownerSocketId }) => {
      setStatus('Connected');
      // Create WebRTC Offer to send to homeowner
      await establishWebRTC(homeownerSocketId);
    });

    socketRef.current.on('call-declined', () => {
      setStatus('Declined');
      stopCall();
    });
    
    socketRef.current.on('call-ended', () => {
      setStatus('Call Ended');
      stopCall();
    });

    socketRef.current.on('webrtc-answer', async ({ answer }) => {
      if (peerRef.current) {
        await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));
      }
    });

    socketRef.current.on('ice-candidate', ({ candidate }) => {
      if (peerRef.current) {
        peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      }
    });

    return () => {
      socketRef.current.disconnect();
    };
  }, []);

  const startScan = async () => {
    try {
      setStatus('Requesting Camera...');
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      
      setStatus('Ringing');
      // Dispatch ringing event
      socketRef.current.emit('initiate-call', { 
        homeownerId: homeownerId, 
        visitorId: 'Visitor-' + Math.floor(Math.random() * 1000) 
      });

    } catch (err) {
      console.error(err);
      setErrorMsg("Camera access denied.");
      setStatus('Idle');
    }
  };

  const stopCall = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (peerRef.current) {
      peerRef.current.close();
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStatus('Idle');
  };

  const endCall = () => {
    socketRef.current.emit('end-call', { targetId: homeownerId });
    stopCall();
  };

  const establishWebRTC = async (targetId) => {
    peerRef.current = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    streamRef.current.getTracks().forEach(track => {
      peerRef.current.addTrack(track, streamRef.current);
    });

    peerRef.current.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current.emit('ice-candidate', { targetId, candidate: event.candidate });
      }
    };

    const offer = await peerRef.current.createOffer();
    await peerRef.current.setLocalDescription(offer);
    socketRef.current.emit('webrtc-offer', { targetId, offer });
  };

  return (
    <div className="app-container">
      <div className="visitor-device">
        <div className="device-header">
          <h3>Frontend Mode</h3>
          <span className={`badge ${status === 'Connected' ? 'success' : ''}`}>{status}</span>
        </div>
        
        <div className="device-body">
          {errorMsg ? (
            <div className="error-box">{errorMsg}</div>
          ) : status === 'Idle' || status === 'Call Ended' || status === 'Declined' ? (
            <div className="initial-view">
              <div className="scan-anim-wrapper">
                <div className="qr-mock"></div>
              </div>
              <h2>Scan2Ring</h2>
              <p>You are at {homeownerId || 'Unknown Door'}. No app required.</p>
              <button className="primary-btn pulse" onClick={startScan}>Tap to Ring</button>
            </div>
          ) : (
            <div className="call-view">
              <video ref={videoRef} autoPlay muted playsInline className="video-preview"></video>
              <div className="call-overlay">
                <h2 className="connecting-text">{status === 'Ringing' ? 'Ringing Homeowner...' : 'Live Connected'}</h2>
                <div className="call-controls">
                  <button className="danger-btn icon-btn" onClick={endCall}>End</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
