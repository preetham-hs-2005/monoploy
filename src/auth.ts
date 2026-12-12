import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const app = initializeApp({
  apiKey: "AIzaSyCiqE5NiYKbnG6nQwTDNPcsRFudW8TvMlQ",
  authDomain: "monopoly24.firebaseapp.com",
  projectId: "monopoly24",
  storageBucket: "monopoly24.firebasestorage.app",
  messagingSenderId: "490930376306",
  appId: "1:490930376306:web:32c3861c6c22c057423ceb",
});
export const auth = getAuth(app);
export async function authHeaders(): Promise<Record<string, string>> {
  return auth.currentUser
    ? { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }
    : {};
}
