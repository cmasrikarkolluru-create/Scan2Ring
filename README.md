# Scan2Ring: The Hardware-Free Smart Video Doorbell

[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](https://choosealicense.com/licenses/mit/)
[![Platform](https://img.shields.io/badge/Platform-iOS%20%7C%20Android%20%7C%20Web-blue.svg)]()

Scan2Ring is a frictionless, privacy-first alternative to traditional smart video doorbells. By utilizing a securely generated QR code placed at your home or office entrance, visitors can initiate an instant, one-way video / two-way audio feed directly to your native smartphone application. 

**Zero hardware required. Zero visitor app-downloads.**

## 🎯 Architecture

This repository operates as a monorepo consisting of three tightly integrated components:

1. **`mobile/` (React Native / Expo)**: The primary Homeowner App serving as the dashboard, QR code generator (using SVG hashes), call historian, and WebRTC streaming receiver. 
2. **`client/` (React / Vite)**: The Visitor Web Portal. A heavily optimized, mobile-first Web App utilizing `getUserMedia` and WebRTC to broadcast the visitor's feed without ever touching persistent backend storage.
3. **`server/` (Node.js / Express / Socket.io)**: A lightweight, low-latency signaling bridge that negotiates peer-to-peer WebRTC connections between the Homeowner App and the Visitor Portal.

## 🚀 Quick Start (Local Development)

### 1. Start the Signaling Bridge
```bash
cd server
npm install
npm run start
```
*Listens on port 3001 for Socket.io traffic.*

### 2. Start the Visitor Portal
```bash
cd client
npm install
npm run dev
```

### 3. Start the Homeowner App
```bash
cd mobile
npm install
npm run start
```
*Run via the Expo Go app on your physical device or "w" for local web-simulation.*

## 🔒 Security & Privacy

Scan2Ring utilizes WebRTC (`RTCPeerConnection`). Audio and Video streams flow **directly** from the visitor's smartphone to the homeowner's smartphone. The backend `server/` acts merely as a signaling handshake and does not intercept, relay, or store any media.

Homeowner QR codes are salted securely into `AsyncStorage` and can be regenerated on-demand to prevent duplicate prints or link tracking.
