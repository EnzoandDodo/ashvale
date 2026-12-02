// Ashvale website settings.
// 1) Firebase console → Project settings → General → Your apps → Web app → "SDK setup and configuration" → Config.
//    Copy those values here. (A Firebase web apiKey only identifies your project; it is not a password.)
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  appId: 'YOUR_APP_ID',
};

// 2) Servers that help two browsers find each other for WebRTC.
//    STUN is enough for most home networks. Players on strict school, office or mobile networks
//    may also need a TURN relay. Add one like this:
//    { urls: 'turn:turn.example.com:3478', username: 'name', credential: 'secret' }
export const iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];
