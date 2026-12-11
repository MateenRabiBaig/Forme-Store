import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "firebase/firestore";

import { db } from "./firebase/config";

const productsRef = collection(db, "products");

export const getProducts = async () => {
  const q = query(productsRef, orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
};

export const getProduct = async (id) => {
  const snap = await getDoc(doc(db, "products", id));

  return snap.exists()
    ? { id: snap.id, ...snap.data() }
    : null;
};

export const addProduct = async (product) => {
  return await addDoc(productsRef, {
    ...product,
    price: Number(product.price),
    stock: Number(product.stock),
    createdAt: serverTimestamp()
  });
};

export const updateProduct = async (id, data) => {
  return await updateDoc(doc(db, "products", id), {
    ...data,
    updatedAt: serverTimestamp()
  });
};

export const deleteProduct = async (id) => {
  return await deleteDoc(doc(db, "products", id));
};
