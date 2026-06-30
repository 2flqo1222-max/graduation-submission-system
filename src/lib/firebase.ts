import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";

// Configuration loaded from firebase-applet-config.json
const firebaseConfig = {
  projectId: "turing-perigee-lwjkk",
  appId: "1:839496562140:web:f510b0502a750bfbbbcb19",
  apiKey: "AIzaSyA-4Zleu2trxEyez3hOw4a1codXvMn6tDY",
  authDomain: "turing-perigee-lwjkk.firebaseapp.com",
  databaseId: "ai-studio-5a5bbd6a-defd-4fa5-9a1c-6c5f0a4fc66b",
  storageBucket: "turing-perigee-lwjkk.firebasestorage.app",
  messagingSenderId: "839496562140",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, "ai-studio-5a5bbd6a-defd-4fa5-9a1c-6c5f0a4fc66b");

// Anonymous auth to satisfy Firestore security rules (required for AI Studio projects)
const auth = getAuth(app);
signInAnonymously(auth).catch((err) => {
  console.warn("익명 인증 실패 (Firestore 읽기전용 모드로 동작):", err.message);
});
