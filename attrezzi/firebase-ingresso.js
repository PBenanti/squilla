export { initializeApp } from 'firebase/app';
export { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, writeBatch, serverTimestamp, query, where, orderBy, limit, getDocsFromServer, getDocFromServer, deleteDoc, terminate, clearIndexedDbPersistence } from 'firebase/firestore';
export { getMessaging, register, unregister, onRegistered, isSupported } from 'firebase/messaging';
