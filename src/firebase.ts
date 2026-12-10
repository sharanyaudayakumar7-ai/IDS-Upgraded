import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCOfR5YBN4OauF0nY2bTa3Fj0_DTSSTiDc",
  authDomain: "intrusion-detection-syst-59b37.firebaseapp.com",
  projectId: "intrusion-detection-syst-59b37",
  storageBucket: "intrusion-detection-syst-59b37.firebasestorage.app",
  messagingSenderId: "441539972281",
  appId: "1:441539972281:web:95ac8b6e4950f7442b1f68",
  measurementId: "G-EV3JMDVDF4"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
