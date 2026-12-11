import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "firebase/firestore";

import { db } from "./firebase/config";

export const getCart = async (userId) => {
  const snap = await getDoc(doc(db, "carts", userId));

  return snap.exists() ? snap.data().items : [];
};

export const saveCart = async (userId, items) => {
  await setDoc(doc(db, "carts", userId), {
    userId,
    items,
    updatedAt: serverTimestamp()
  });
};

export const getCartTotal = (items) => {
  return items.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
};
