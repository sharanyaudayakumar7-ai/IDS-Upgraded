import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut as firebaseSignOut,
  User as FirebaseUser
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { User, UserRole } from '../types';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  bypassLogin: () => void;
  changeRole: (role: UserRole) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        // Check if user exists in Firestore
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        const userDoc = await getDoc(userDocRef);
        
        let userData: User;
        
        if (userDoc.exists()) {
          userData = userDoc.data() as User;
        } else {
          // Defaults to Analyst for demo purposes if not specified
          userData = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            role: 'Analyst', // Default role
            createdAt: Date.now()
          };
          await setDoc(userDocRef, userData);
        }
        setCurrentUser(userData);
      } else {
        setCurrentUser(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const bypassLogin = () => {
    setCurrentUser({
      uid: 'demo-user-123',
      email: 'demo.admin@example.com',
      displayName: 'Demo Admin',
      photoURL: null,
      role: 'Admin',
      createdAt: Date.now()
    });
  };

  const changeRole = async (newRole: UserRole) => {
    if (!currentUser) return;
    
    // Update local state instantly for UI
    setCurrentUser({ ...currentUser, role: newRole });
    
    // Persist to firestore if it's a real user (not the bypass demo account)
    if (currentUser.uid !== 'demo-user-123') {
      const userDocRef = doc(db, 'users', currentUser.uid);
      await setDoc(userDocRef, { role: newRole }, { merge: true });
    }
  };

  return (
    <AuthContext.Provider value={{ currentUser, loading, signInWithGoogle, signOut, bypassLogin, changeRole }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
