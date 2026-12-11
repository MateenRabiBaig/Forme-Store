import { db } from "./firebaseAdmin.js";
import {
  FieldValue,
  Timestamp
} from "firebase-admin/firestore";

export const toolDefinitions = [
  {
    type: "function",
    name: "search_products",
    description: "Search real store products by name or category and optional maximum price.",
    parameters: {
      type: "object",
      properties: {
        search: { type: "string" },
        category: { type: "string" },
        maxPrice: { type: "number" }
      },
      required: [],
      additionalProperties: false
    },
    strict: true
  },
  {
    type: "function",
    name: "get_cart_total",
    description: "Calculate the authenticated customer's real cart total.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false
    },
    strict: true
  },
  {
    type: "function",
    name: "add_to_cart",
    description: "Add a real product to the authenticated customer's cart.",
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        quantity: { type: "integer" }
      },
      required: ["productId", "quantity"],
      additionalProperties: false
    },
    strict: true
  },
  {
    type: "function",
    name: "add_product",
    description: "Create a product in the store. Admin only.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        price: { type: "number" },
        category: { type: "string" },
        image: { type: "string" },
        stock: { type: "integer" }
      },
      required: [
        "name", "description", "price",
        "category", "image", "stock"
      ],
      additionalProperties: false
    },
    strict: true
  },
  {
    type: "function",
    name: "delete_product",
    description: "Delete a product by its ID. Admin only.",
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" }
      },
      required: ["productId"],
      additionalProperties: false
    },
    strict: true
  }
];

export async function executeTool(name, args, user) {
  const isAdmin = user.role === "admin";

  if (name === "search_products") {
    const snapshot = await db.collection("products").get();

    let products = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    if (args.search) {
      const term = args.search.toLowerCase();

      products = products.filter(p =>
        p.name.toLowerCase().includes(term) ||
        p.description?.toLowerCase().includes(term)
      );
    }

    if (args.category) {
      products = products.filter(
        p => p.category.toLowerCase() === args.category.toLowerCase()
      );
    }

    if (args.maxPrice !== undefined) {
      products = products.filter(p => p.price <= args.maxPrice);
    }

    return products.slice(0, 20);
  }

  if (name === "get_cart_total") {
    const snap = await db.collection("carts").doc(user.uid).get();

    const items = snap.exists ? snap.data().items || [] : [];

    return {
      items,
      total: items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      ),
      itemCount: items.reduce(
        (sum, item) => sum + item.quantity,
        0
      )
    };
  }

  if (name === "add_to_cart") {
    const { productId, quantity } = args;

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new Error("Invalid quantity.");
    }

    const productRef = db.collection("products").doc(productId);
    const cartRef = db.collection("carts").doc(user.uid);

    return db.runTransaction(async transaction => {
      const productSnap = await transaction.get(productRef);

      if (!productSnap.exists) {
        throw new Error("Product not found.");
      }

      const product = productSnap.data();

      const cartSnap = await transaction.get(cartRef);
      const items = cartSnap.exists ? cartSnap.data().items || [] : [];

      const existing = items.find(item => item.productId === productId);
      const newQuantity = (existing?.quantity || 0) + quantity;

      if (newQuantity > product.stock) {
        throw new Error("Not enough stock available.");
      }

      let updated;

      if (existing) {
        updated = items.map(item =>
          item.productId === productId
            ? {
                ...item,
                quantity: newQuantity,
                price: product.price
              }
            : item
        );
      } else {
        updated = [
          ...items,
          {
            productId,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity
          }
        ];
      }

      transaction.set(cartRef, {
        userId: user.uid,
        items: updated,
        updatedAt: FieldValue.serverTimestamp()
      });

      return {
        success: true,
        product: product.name,
        quantity: newQuantity
      };
    });
  }

  if (name === "add_product") {
    if (!isAdmin) throw new Error("Admin access required.");

    const { name, description, price, category, image, stock } = args;

    if (
      !name.trim() ||
      !description.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      !["Electronics", "Fashion", "Accessories", "Home & Living", "Footwear"].includes(category) ||
      !/^https?:\/\//i.test(image)
    ) {
      throw new Error("Invalid product details.");
    }

    const ref = await db.collection("products").add({
      name: name.trim(),
      description: description.trim(),
      price,
      category,
      image,
      stock,
      featured: false,
      createdAt: FieldValue.serverTimestamp()
    });

    return {
      success: true,
      productId: ref.id,
      name
    };
  }

  if (name === "delete_product") {
  if (!isAdmin) {
    throw new Error("Admin access required.");
  }

  if (user.confirmedAction !== args.productId) {
    return {
      requiresConfirmation: true,
      productId: args.productId,
      message: "Please confirm this deletion in the admin interface."
    };
  }

  const ref = db.collection("products").doc(args.productId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new Error("Product not found.");
  }

  await ref.delete();

  return {
    success: true,
    deleted: snap.data().name
  };
}

  throw new Error("Unknown tool.");
}