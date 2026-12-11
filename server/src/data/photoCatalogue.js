import { createHash } from "node:crypto";

// The original seed photos are representative images shared within each category.
export const images = {
  Electronics: [
    "photo-1505740420928-5e560c06d30e",
    "photo-1496181133206-80ce9b88a853",
    "photo-1523275335684-37898b6baf30",
    "photo-1503602642458-232111445657",
    "photo-1516035069371-29a1b244cc32",
    "photo-1593359677879-a4bb92f829d1"
  ],

  Fashion: [
    "photo-1521572163474-6864f9cf17ab",
    "photo-1551028719-00167b16eac5",
    "photo-1434389677669-e08b4cac3105",
    "photo-1543076447-215ad9ba6923",
    "photo-1483985988355-763728e1935b",
    "photo-1490481651871-ab68de25d43d"
  ],

  Accessories: [
    "photo-1523275335684-37898b6baf30",
    "photo-1511499767150-a48a237f0083",
    "photo-1553062407-98eeb64c6a62",
    "photo-1584917865442-de89df76afd3",
    "photo-1572635196237-14b3f281503f",
    "photo-1523170335258-f5ed11844a49"
  ],

  "Home & Living": [
    "photo-1507473885765-e6ed057f782c",
    "photo-1555041469-a586c61ea9bc",
    "photo-1494438639946-1ebd1d20bf85",
    "photo-1493663284031-b7e3aefcae8e",
    "photo-1556911220-e15b29be8c8f",
    "photo-1616486338812-3dadae4b4ace"
  ],

  Footwear: [
    "photo-1542291026-7eec264c27ff",
    "photo-1549298916-b41d501d3772",
    "photo-1460353581641-37baddab0fa2",
    "photo-1495555961986-6d4c1ecb7be3",
    "photo-1552346154-21d32810aba3",
    "photo-1600185365483-26d7a4cc7519"
  ]
};

export const catalogue = {
  Electronics: [
    "Wireless Headphones",
    "Bluetooth Speaker",
    "Mechanical Keyboard",
    "Wireless Mouse",
    "Gaming Monitor",
    "Smart Watch",
    "Portable SSD",
    "Webcam",
    "USB-C Hub",
    "Laptop Stand",
    "Noise Cancelling Earbuds",
    "Power Bank",
    "Digital Camera",
    "Ring Light",
    "Tablet",
    "Gaming Controller",
    "Laptop Backpack",
    "Wireless Charger",
    "Microphone",
    "LED Desk Light",
    "Portable Projector",
    "Smart Bulb",
    "External Hard Drive",
    "Drawing Tablet"
  ],

  Fashion: [
    "Classic Cotton T-Shirt",
    "Oversized Graphic T-Shirt",
    "Casual Denim Jacket",
    "Slim Fit Jeans",
    "Relaxed Fit Trousers",
    "Formal White Shirt",
    "Linen Summer Shirt",
    "Classic Hoodie",
    "Zip-Up Sweatshirt",
    "Casual Polo Shirt",
    "Everyday Chinos",
    "Winter Puffer Jacket",
    "Floral Summer Dress",
    "Casual Kurta",
    "Track Pants",
    "Bomber Jacket",
    "Cotton Shorts",
    "Formal Blazer",
    "Ribbed Tank Top",
    "Wool Sweater",
    "Cargo Pants",
    "Printed Shirt",
    "Casual Cardigan",
    "Athletic T-Shirt"
  ],

  Accessories: [
    "Minimal Analog Watch",
    "Leather Wallet",
    "Classic Sunglasses",
    "Everyday Backpack",
    "Crossbody Bag",
    "Leather Belt",
    "Travel Duffel Bag",
    "Metal Keychain",
    "Minimal Pendant",
    "Silver Bracelet",
    "Canvas Tote Bag",
    "Card Holder",
    "Laptop Sleeve",
    "Travel Organizer",
    "Classic Baseball Cap",
    "Beanie Cap",
    "Leather Handbag",
    "Sports Water Bottle",
    "Passport Holder",
    "Compact Umbrella",
    "Fashion Scarf",
    "Wrist Band",
    "Travel Pouch",
    "Minimal Chain Necklace"
  ],

  "Home & Living": [
    "Minimal Desk Lamp",
    "Ceramic Coffee Mug",
    "Cotton Bedsheet Set",
    "Decorative Wall Clock",
    "Modern Table Lamp",
    "Wooden Photo Frame",
    "Indoor Planter",
    "Storage Basket",
    "Scented Candle",
    "Throw Pillow",
    "Kitchen Storage Jars",
    "Wooden Serving Tray",
    "Ceramic Vase",
    "Desk Organizer",
    "Floor Cushion",
    "Cotton Bath Towel",
    "Wall Art Print",
    "Laundry Basket",
    "Bedside Organizer",
    "Glass Water Bottle",
    "Reading Light",
    "Decorative Mirror",
    "Table Runner",
    "Wooden Shelf"
  ],

  Footwear: [
    "Classic White Sneakers",
    "Running Shoes",
    "Casual Canvas Shoes",
    "Leather Loafers",
    "Everyday Walking Shoes",
    "Sports Training Shoes",
    "High Top Sneakers",
    "Minimal Slip-On Shoes",
    "Casual Sandals",
    "Leather Formal Shoes",
    "Lightweight Trainers",
    "Retro Sneakers",
    "Hiking Shoes",
    "Everyday Flip Flops",
    "Classic Chelsea Boots",
    "Running Shoes Pro",
    "Casual Slip-On Sneakers",
    "Comfort Slides",
    "High Performance Trainers",
    "Canvas High Tops",
    "Minimalist Flats",
    "Trail Running Shoes",
    "Leather Derby Shoes",
    "Urban Street Sneakers"
  ]
};

export const priceRanges = {
  Electronics: [499, 24999],
  Fashion: [399, 4999],
  Accessories: [199, 5999],
  "Home & Living": [149, 7999],
  Footwear: [599, 8999]
};

export function getDescription(name, category) {
  const descriptions = {
    Electronics: `${name} designed for everyday use. A practical addition to your personal tech setup.`,
    Fashion: `${name} made for everyday styling. Designed with comfort and versatility in mind.`,
    Accessories: `${name} with a clean, practical design. Suitable for everyday use and travel.`,
    "Home & Living": `${name} designed to add functionality and style to your living space.`,
    Footwear: `${name} designed for everyday comfort and a versatile casual look.`
  };

  return descriptions[category];
}

const prefixes = { Electronics: "ELE", Fashion: "FSH", Accessories: "ACC", "Home & Living": "HOM", Footwear: "FTW" };

export const STORE_PRODUCTS = Object.entries(catalogue).flatMap(([category, names]) => {
  const [minPrice, maxPrice] = priceRanges[category];
  const photos = images[category];
  return names.map((name, index) => {
    const sku = prefixes[category] + "-" + String(index + 1).padStart(3, "0");
    const seed = createHash("sha256").update(sku).digest();
    const photo = photos[index % photos.length];
    return {
      sku, name, category,
      description: getDescription(name, category),
      price: minPrice + seed.readUInt32BE(0) % (maxPrice - minPrice + 1),
      stock: sku === "ELE-001" ? 14 : seed[4] % 51,
      image: "https://images.unsplash.com/" + photo + "?auto=format&fit=crop&w=900&q=85",
    };
  });
});
