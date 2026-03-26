// app.js - Local WebRTC Emulator + QR Gen + Video Record for Scan2Ring

// DOM Elements - Visitor
const visitorInitial = document.getElementById('visitorInitial');
const visitorCallView = document.getElementById('visitorCallView');
const visitorLocalVideo = document.getElementById('visitorLocalVideo');
const startScanBtn = document.getElementById('startScanBtn');
const visitorEndBtn = document.getElementById('visitorEndBtn');
const visitorConnectingMsg = document.getElementById('visitorConnectingMsg');
const visitorStatus = document.getElementById('visitorStatus');

// DOM Elements - Homeowner
const homeownerDashboard = document.getElementById('homeownerDashboard');
const incomingAlert = document.getElementById('incomingAlert');
const homeownerCallView = document.getElementById('homeownerCallView');
const homeownerRemoteVideo = document.getElementById('homeownerRemoteVideo');
const acceptBtn = document.getElementById('acceptBtn');
const declineBtn = document.getElementById('declineBtn');
const homeownerEndBtn = document.getElementById('homeownerEndBtn');
const homeownerStatus = document.getElementById('homeownerStatus');
const qrContainer = document.getElementById('qrcode-container');
const exportQrBtn = document.getElementById('exportQrBtn');
const callLogList = document.getElementById('callLogList');

// New App Features State
const logs = [];
let mediaRecorder;
let recordedChunks = [];
let callStartTime;

// WebRTC State
let localStream = null;
let visitorPeer = null;    
let homeownerPeer = null;  

// 0. Initiative Feature: Secure QR Generation
function initializeQR() {
    const homeownerIdInput = "SCAN2RING-" + Math.random().toString(36).substr(2, 9).toUpperCase();
    new QRCode(qrContainer, {
        text: "https://scan2ring.app/scan?id=" + homeownerIdInput,
        width: 140,
        height: 140,
        colorDark: "#000000", 
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });
}
initializeQR();

exportQrBtn.addEventListener('click', () => {
    alert("Exporting high-resolution Secure QR array to Device Storage...");
});

// 0.5 Call Log Manager
function addLog(status, duration = null) {
    const timestamp = new Date().toLocaleTimeString();
    logs.unshift({ time: timestamp, status: status, duration: duration });
    renderLogs();
}

function renderLogs() {
    if (logs.length === 0) return;
    callLogList.innerHTML = '';
    logs.slice(0, 5).forEach(log => { // Keep last 5
        const li = document.createElement('li');
        li.className = 'log-item';
        let durStr = log.duration ? `<span>${log.duration}s</span>` : '';
        li.innerHTML = `<span>${log.time}</span> <span class="badge ${log.status === 'Accepted' ? 'success' : 'danger'}">${log.status}</span> ${durStr}`;
        callLogList.appendChild(li);
    });
}


// 1. Visitor Action: Scan QR (Simulated)
startScanBtn.addEventListener('click', async () => {
    try {
        visitorStatus.innerText = "Requesting Cam...";
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        
        visitorLocalVideo.srcObject = localStream;
        visitorInitial.classList.add('hidden');
        visitorCallView.classList.remove('hidden');
        visitorStatus.innerText = "Ringing";
        
        triggerIncomingCall();
    } catch (err) {
        alert("Camera access denied or unavailable.");
        visitorStatus.innerText = "Idle";
    }
});

function triggerIncomingCall() {
    homeownerStatus.innerText = "Ringing";
    homeownerStatus.style.background = "var(--danger)";
    incomingAlert.classList.remove('hidden');
}

// 2. Homeowner Action: Accepts Call
acceptBtn.addEventListener('click', async () => {
    incomingAlert.classList.add('hidden');
    homeownerDashboard.classList.add('hidden');
    homeownerCallView.classList.remove('hidden');
    homeownerStatus.innerText = "Recording";
    homeownerStatus.style.background = "var(--danger)";
    
    visitorConnectingMsg.innerText = "Connected";
    visitorStatus.innerText = "Live";
    visitorStatus.style.background = "var(--success)";

    callStartTime = Date.now();
    await establishWebRTC();
});

// Homeowner Action: Declines Call
declineBtn.addEventListener('click', () => {
    incomingAlert.classList.add('hidden');
    homeownerStatus.innerText = "Available";
    homeownerStatus.style.background = "rgba(255,255,255,0.1)";
    addLog('Declined');
    endCall(false);
});

// End Call Actions
visitorEndBtn.addEventListener('click', () => endCall(true));
homeownerEndBtn.addEventListener('click', () => endCall(true));

function endCall(wasAcceptedCall) {
    // 3. Stop Media Recording and triggers Download if applicable
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.onstop = saveRecordingToDrive;
        mediaRecorder.stop();
        const duration = Math.round((Date.now() - callStartTime) / 1000);
        addLog('Accepted', duration);
    }

    if (visitorPeer) { visitorPeer.close(); visitorPeer = null; }
    if (homeownerPeer) { homeownerPeer.close(); homeownerPeer = null; }
    
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    
    visitorLocalVideo.srcObject = null;
    visitorCallView.classList.add('hidden');
    visitorInitial.classList.remove('hidden');
    visitorConnectingMsg.innerText = "Ringing...";
    visitorStatus.innerText = "Idle";
    visitorStatus.style.background = "rgba(255,255,255,0.1)";

    homeownerRemoteVideo.srcObject = null;
    homeownerCallView.classList.add('hidden');
    homeownerDashboard.classList.remove('hidden');
    incomingAlert.classList.add('hidden');
    homeownerStatus.innerText = "Available";
    homeownerStatus.style.background = "rgba(255,255,255,0.1)";
}

// 4. Implement Video Recording (Save to Drive / Local Device Storage)
function startRecording(stream) {
    recordedChunks = [];
    const options = { mimeType: 'video/webm' };
    try {
        mediaRecorder = new MediaRecorder(stream, options);
    } catch (e) {
        mediaRecorder = new MediaRecorder(stream); // fallback
    }

    mediaRecorder.ondataavailable = function(event) {
        if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    mediaRecorder.start(100); // collect 100ms chunks of data
    console.log("MediaRecorder started: Recording visitor video to drive...");
}

function saveRecordingToDrive() {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    document.body.appendChild(a);
    a.style = 'display: none';
    a.href = url;
    a.download = `Scan2Ring_FrontDoor_${new Date().toISOString().slice(0,10)}.webm`;
    
    // Trigger "Download to Drive" interaction
    a.click();
    window.URL.revokeObjectURL(url);
    
    // Native Alert simulation
    setTimeout(() => {
        alert("Call Ended. Front door video footage has been successfully saved to your Google Drive / Local Storage.");
    }, 500);
}

// Local WebRTC Loopback Setup
async function establishWebRTC() {
    const configuration = {}; 
    visitorPeer = new RTCPeerConnection(configuration);
    homeownerPeer = new RTCPeerConnection(configuration);

    localStream.getTracks().forEach(track => {
        visitorPeer.addTrack(track, localStream);
    });

    visitorPeer.addEventListener('icecandidate', e => {
        if (e.candidate) homeownerPeer.addIceCandidate(e.candidate);
    });
    
    homeownerPeer.addEventListener('icecandidate', e => {
        if (e.candidate) visitorPeer.addIceCandidate(e.candidate);
    });

    homeownerPeer.addEventListener('track', e => {
        if (homeownerRemoteVideo.srcObject !== e.streams[0]) {
            homeownerRemoteVideo.srcObject = e.streams[0];
            console.log('Received remote stream, initializing automatic video recorder...');
            startRecording(e.streams[0]);
        }
    });

    try {
        const offer = await visitorPeer.createOffer();
        await visitorPeer.setLocalDescription(offer);
        await homeownerPeer.setRemoteDescription(offer);
        
        const answer = await homeownerPeer.createAnswer();
        await homeownerPeer.setLocalDescription(answer);
        await visitorPeer.setRemoteDescription(answer);
    } catch (e) {
        console.error("Error setting up WebRTC loopback", e);
    }
}
