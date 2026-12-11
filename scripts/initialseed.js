import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, addDoc, collection, serverTimestamp } from "firebase/firestore";

// TODO: Replace with your actual Firebase config from your project settings
const firebaseConfig = {
  apiKey: "AIzaSyD6RXilnB3iRoS6rNZaB9mknQ2dOh2yoCE",
  authDomain: "e-commerce-497f4.firebaseapp.com",
  projectId: "e-commerce-497f4",
  storageBucket: "e-commerce-497f4.firebasestorage.app",
  messagingSenderId: "389917412859",
  appId: "1:389917412859:web:d6be62ecf6356809f60f5e"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function seedDatabase() {
  try {
    // 1. Add Customer (Using a static ID for testing)
    await setDoc(doc(db, "users", "customer_123"), {
      name: "Customer Name",
      email: "customer@example.com",
      role: "customer",
      createdAt: serverTimestamp()
    });

    // 2. Add Admin (Using a static ID for testing)
    await setDoc(doc(db, "users", "admin_123"), {
      name: "Store Admin",
      email: "admin@example.com",
      role: "admin",
      createdAt: serverTimestamp()
    });

    // 3. Add Product (Auto-generates a unique Product ID)
    const productRef = await addDoc(collection(db, "products"), {
      name: "Sony Wireless Headphones",
      description: "Wireless headphones with noise cancellation",
      price: 2499,
      category: "Electronics",
      image: "https://example.com/headphones.jpg",
      stock: 15,
      featured: true,
      createdAt: serverTimestamp()
    });

    console.log(`Database seeded successfully! Product created with ID: ${productRef.id}`);
  } catch (error) {
    console.error("Error seeding database: ", error);
  }
}

seedDatabase();
