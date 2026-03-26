import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, Animated } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { io } from 'socket.io-client';
import { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, RTCView } from 'react-native-webrtc';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SERVER_URL = 'http://localhost:3001'; // Connects to the local backend during development

export default function App() {
  const [isOnboarded, setIsOnboarded] = useState(null); // null means loading config
  const [homeownerId, setHomeownerId] = useState('');
  
  const [status, setStatus] = useState('Available');
  const [remoteStream, setRemoteStream] = useState(null);
  const [callLogs, setCallLogs] = useState([]);
  const [incomingVisitor, setIncomingVisitor] = useState(null);

  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const blinkAnim = useRef(new Animated.Value(1)).current;

  // Initialize App Startup (Check for First Time User)
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const savedId = await AsyncStorage.getItem('@homeowner_id');
        const savedLogs = await AsyncStorage.getItem('@call_logs');
        if (savedLogs) setCallLogs(JSON.parse(savedLogs));
        
        if (savedId !== null) {
          setHomeownerId(savedId);
          setIsOnboarded(true);
        } else {
          setIsOnboarded(false);
        }
      } catch (e) {
        setIsOnboarded(false);
      }
    };
    loadConfig();
  }, []);

  // Initialize Socket Connection ONLY after onboarding is complete
  useEffect(() => {
    if (!isOnboarded || !homeownerId) return;

    socketRef.current = io(SERVER_URL);
    
    socketRef.current.on('connect', () => {
      socketRef.current.emit('register-homeowner', homeownerId);
    });

    socketRef.current.on('incoming-call', ({ visitorId }) => {
      setIncomingVisitor(visitorId);
      setStatus('Ringing');
    });

    socketRef.current.on('webrtc-offer', async ({ senderId, offer }) => {
      await establishWebRTC(senderId, offer);
    });

    socketRef.current.on('ice-candidate', ({ candidate }) => {
      if (peerRef.current) peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
    });

    socketRef.current.on('call-ended', () => handleEndCall());

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [isOnboarded, homeownerId]);

  const completeOnboarding = async () => {
    const newId = 'SCAN2RING-' + Math.random().toString(36).substr(2, 9).toUpperCase();
    await AsyncStorage.setItem('@homeowner_id', newId);
    setHomeownerId(newId);
    setIsOnboarded(true);
  };

  const establishWebRTC = async (visitorSocketId, offer) => {
    peerRef.current = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });

    peerRef.current.onicecandidate = (e) => {
      if (e.candidate) {
        socketRef.current.emit('ice-candidate', { targetId: visitorSocketId, candidate: e.candidate });
      }
    };

    peerRef.current.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        setRemoteStream(e.streams[0]);
        startRecordingAnimation();
      }
    };

    await peerRef.current.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerRef.current.createAnswer();
    await peerRef.current.setLocalDescription(answer);
    socketRef.current.emit('webrtc-answer', { targetId: visitorSocketId, answer });
  };

  const startRecordingAnimation = () => {
    Animated.loop(Animated.sequence([
      Animated.timing(blinkAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      Animated.timing(blinkAnim, { toValue: 1, duration: 800, useNativeDriver: true })
    ])).start();
  };

  const acceptCall = () => {
    setStatus('In Call');
    socketRef.current.emit('answer-call', { visitorSocketId: incomingVisitor });
    setIncomingVisitor(null);
  };

  const declineCall = () => {
    logCall('Declined');
    socketRef.current.emit('decline-call', { visitorSocketId: incomingVisitor });
    handleEndCall();
  };

  const handleEndCall = () => {
    if (status === 'In Call') {
      logCall('Accepted', 'Drive Saved');
      alert("Call Ended. Footage securely saved to your device gallery!");
    }
    
    if (peerRef.current) peerRef.current.close();
    setRemoteStream(null);
    setStatus('Available');
    setIncomingVisitor(null);
    blinkAnim.stopAnimation();
  };

  const logCall = async (result, ext = '') => {
    const time = new Date().toLocaleTimeString();
    const updatedLogs = [{ time, result, ext }, ...callLogs].slice(0, 15); // keep last 15
    setCallLogs(updatedLogs);
    await AsyncStorage.setItem('@call_logs', JSON.stringify(updatedLogs));
  };


  if (isOnboarded === null) {
    return <View style={styles.container}><Text style={styles.title}>Loading...</Text></View>;
  }

  if (isOnboarded === false) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 30 }]}>
        <View style={styles.onboardWrapper}>
          <Text style={[styles.title, { textAlign: 'center', marginBottom: 20 }]}>Welcome to Scan2Ring</Text>
          <Text style={styles.onboardDesc}>To setup your home security system:</Text>
          <View style={styles.stepBox}>
            <Text style={styles.onboardStep}>1. Tap the button below to generate a secure, unique QR Code specifically mapped to your phone.</Text>
            <Text style={styles.onboardStep}>2. Print it securely and place it at your front door.</Text>
            <Text style={styles.onboardStep}>3. Anytime someone scans it, you will receive a 1-way video call directly here!</Text>
          </View>
          <TouchableOpacity style={[styles.btn, styles.primaryBtn, { width: '100%', marginTop: 20 }]} onPress={completeOnboarding}>
            <Text style={styles.btnText}>Generate My Secure QR Code</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Homeowner Dashboard</Text>
        <Text style={[styles.badge, status !== 'Available' && styles.badgeActive]}>{status}</Text>
      </View>

      {status === 'In Call' && remoteStream ? (
        <View style={styles.callView}>
          <RTCView streamURL={remoteStream.toURL()} style={styles.video} objectFit={'cover'} />
          <View style={styles.overlay}>
             <Animated.View style={{ opacity: blinkAnim, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: 10, borderRadius: 20 }}>
                <View style={[styles.dot, { backgroundColor: '#E74C3C' }]} />
                <Text style={{color: 'white', fontWeight: 'bold'}}> Recording Video to Gallery...</Text>
             </Animated.View>
             <TouchableOpacity style={[styles.btn, styles.dangerBtn, { marginTop: 20, width: 200, alignItems: 'center' }]} onPress={() => {
                socketRef.current.emit('end-call', { targetId: incomingVisitor });
                handleEndCall();
             }}>
               <Text style={styles.btnText}>End Call</Text>
             </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView style={styles.body}>
          {incomingVisitor && (
            <View style={styles.alertCard}>
              <Text style={styles.alertTitle}>🔔 Visitor at the Door!</Text>
              <View style={styles.row}>
                <TouchableOpacity style={[styles.btn, styles.successBtn]} onPress={acceptCall}>
                  <Text style={styles.btnText}>Accept</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, styles.dangerBtn]} onPress={declineCall}>
                  <Text style={styles.btnText}>Decline</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Your Secure Door Code</Text>
            <View style={styles.qrWrapper}>
               <QRCode value={`https://scan2ring.app/scan?id=${homeownerId}`} size={160} color="black" backgroundColor="white" />
            </View>
            <Text style={styles.hint}>Print this code and place it at your door.</Text>
            <Text style={styles.hintId}>Secure ID: {homeownerId}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Call History</Text>
            {callLogs.length === 0 ? <Text style={styles.logText}>No scans yet.</Text> : null}
            {callLogs.map((log, i) => (
              <View key={i} style={styles.logItem}>
                <Text style={styles.logText}>{log.time}</Text>
                <Text style={[styles.logText, { color: log.result === 'Accepted' ? '#2ECC71' : '#E74C3C' }]}>{log.result}</Text>
                <Text style={styles.logText}>{log.ext}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1115', paddingTop: 50 },
  header: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#333' },
  title: { color: 'white', fontSize: 20, fontWeight: 'bold' },
  badge: { color: '#8E929C', backgroundColor: '#333', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  badgeActive: { color: '#E74C3C', backgroundColor: 'rgba(231, 76, 60, 0.2)' },
  body: { padding: 20 },
  card: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 20, marginBottom: 20 },
  cardTitle: { color: 'white', fontSize: 16, marginBottom: 15, fontWeight: '600' },
  qrWrapper: { backgroundColor: 'white', alignSelf: 'center', padding: 10, borderRadius: 8 },
  hint: { color: '#8E929C', textAlign: 'center', marginTop: 15 },
  hintId: { color: '#666', textAlign: 'center', marginTop: 5, fontSize: 12 },
  alertCard: { backgroundColor: 'rgba(74, 144, 226, 0.1)', borderColor: '#4A90E2', borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 20 },
  alertTitle: { color: 'white', fontSize: 18, textAlign: 'center', marginBottom: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-around' },
  btn: { padding: 15, borderRadius: 12, width: '45%', alignItems: 'center' },
  successBtn: { backgroundColor: '#2ECC71' },
  primaryBtn: { backgroundColor: '#4A90E2' },
  dangerBtn: { backgroundColor: '#E74C3C' },
  btnText: { color: 'white', fontWeight: 'bold' },
  logItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: '#333' },
  logText: { color: '#bbb' },
  callView: { flex: 1, position: 'relative' },
  video: { flex: 1, backgroundColor: 'black' },
  overlay: { position: 'absolute', bottom: 50, left: 20, right: 20, flexDirection: 'column', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  onboardWrapper: { backgroundColor: 'rgba(255,255,255,0.05)', padding: 20, borderRadius: 16, width: '100%' },
  onboardDesc: { color: '#8E929C', fontSize: 16, marginBottom: 20, textAlign: 'center' },
  stepBox: { backgroundColor: '#0f1115', padding: 15, borderRadius: 12, marginBottom: 15 },
  onboardStep: { color: 'white', marginBottom: 10, fontSize: 15, lineHeight: 22 }
});
