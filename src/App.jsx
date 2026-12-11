import { Routes, Route, Link, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { useEffect, useState } from "react";
import { getProducts, addProduct, deleteProduct } from "./services/productService";
import ProtectedRoute from "./components/ProtectedRoute";
import AIChat from "./components/AIChat";

function Home() {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    getProducts().then(setProducts).catch(console.error);
  }, []);

  return (
    <main className="page">
      <h1>Everyday essentials.</h1>
      <p>Thoughtfully selected products for everyday life.</p>

      <div className="product-grid">
        {products.map(product => (
          <article className="product" key={product.id}>
            <img src={product.image} alt={product.name} />
            <p>{product.category}</p>
            <h3>{product.name}</h3>
            <strong>₹{product.price}</strong>
            <p>{product.stock > 0 ? "In stock" : "Out of stock"}</p>
          </article>
        ))}
      </div>
    </main>
  );
}

function Admin() {
  const [products, setProducts] = useState([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [image, setImage] = useState("");
  const [stock, setStock] = useState("10");
  const [description, setDescription] = useState("");

  const refresh = async () => {
    setProducts(await getProducts());
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();

    await addProduct({
      name,
      price: Number(price),
      category,
      image,
      stock: Number(stock),
      description,
      featured: false
    });

    setName("");
    setPrice("");
    setImage("");
    setDescription("");
    await refresh();
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this product?")) return;
    await deleteProduct(id);
    await refresh();
  };

  return (
    <main className="page admin-page">
      <h1>Product management</h1>

      <form onSubmit={handleAdd} className="product-form">
        <input
          placeholder="Product name"
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />

        <input
          type="number"
          min="0.01"
          placeholder="Price"
          value={price}
          onChange={e => setPrice(e.target.value)}
          required
        />

        <select
          value={category}
          onChange={e => setCategory(e.target.value)}
        >
          {["Electronics", "Fashion", "Accessories", "Home & Living", "Footwear"].map(c =>
            <option key={c}>{c}</option>
          )}
        </select>

        <input
          placeholder="Image URL"
          value={image}
          onChange={e => setImage(e.target.value)}
          required
        />

        <input
          type="number"
          min="0"
          placeholder="Stock"
          value={stock}
          onChange={e => setStock(e.target.value)}
          required
        />

        <textarea
          placeholder="Product description"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />

        <button type="submit">Add product</button>
      </form>

      <h2>Existing products</h2>

      {products.map(product => (
        <div className="admin-product" key={product.id}>
          <span>{product.name} — ₹{product.price}</span>
          <button onClick={() => handleDelete(product.id)}>
            Remove
          </button>
        </div>
      ))}
    </main>
  );
}

function Login() {
  const { login, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (user) return <Navigate to="/" replace />;

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      await login(email, password);
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <main className="auth-page">
      <form onSubmit={handleLogin}>
        <h1>Sign in</h1>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <button type="submit">Continue</button>
      </form>
    </main>
  );
}

function Register() {
  const { register, user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (user) return <Navigate to="/" replace />;

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      await register(name, email, password);
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <main className="auth-page">
      <form onSubmit={handleRegister}>
        <h1>Create account</h1>
        <input placeholder="Name" value={name}
          onChange={e => setName(e.target.value)} required />
        <input type="email" placeholder="Email" value={email}
          onChange={e => setEmail(e.target.value)} required />
        <input type="password" placeholder="Password" value={password}
          onChange={e => setPassword(e.target.value)}
          minLength={6} required />
        <button type="submit">Create account</button>
      </form>
    </main>
  );
}

function Layout() {
  const { user, logout } = useAuth();

  return (
    <>
      <header className="navbar">
        <Link to="/" className="brand">FORME.</Link>

        <nav>
          <Link to="/">Shop</Link>
          {user && <Link to="/cart">Cart</Link>}
          {user?.role === "admin" && <Link to="/admin">Admin</Link>}
          {!user && <Link to="/login">Sign in</Link>}
          {!user && <Link to="/register">Register</Link>}
          {user && (
            <button onClick={logout}>Sign out</button>
          )}
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/cart" element={<main className="page"><h1>Your cart</h1><p>Cart implementation is the next module.</p></main>} />
        </Route>

        <Route element={<ProtectedRoute adminOnly />}>
          <Route path="/admin" element={<Admin />} />
        </Route>

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>

      <AIChat />
    </>
  );
}

export default function App() {
  return <Layout />;
}