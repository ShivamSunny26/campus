import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, Compass,
  Laptop, LoaderCircle, LogIn, LogOut, MapPin, Menu, PackagePlus, Search,
  ShieldCheck, ShoppingBag, SlidersHorizontal, Sparkles, Tag, UserRound, X
} from "lucide-react";
import { api, clearSession, hasSession } from "./api";
import type { Listing, ListingPayload, User } from "./types";
import AdminDashboard from "./features/admin/AdminDashboard";

const CATEGORIES = ["All", "Books", "Electronics", "Clothing", "Services", "Essentials", "Other"];

function money(value: string | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value));
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "C";
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [listingOpen, setListingOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  async function loadListings(selectedCategory = category) {
    setLoading(true);
    setLoadError("");
    try {
      const data = await api.listings(selectedCategory);
      setListings(data);
      setApiOnline(true);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load listings.");
      setApiOnline(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const online = await api.health();
      if (active) setApiOnline(online);
      if (hasSession()) {
        try {
          const current = await api.me();
          if (active) setUser(current);
        } catch {
          clearSession();
        }
      }
      if (active) await loadListings("All");
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const visibleListings = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return listings.filter(item => {
      const matchesQuery = !normalized || [item.title, item.description, item.category, item.pickup_location]
        .some(value => value.toLowerCase().includes(normalized));
      const matchesMine = !mineOnly || item.seller_id === user?.id;
      return matchesQuery && matchesMine;
    });
  }, [listings, query, mineOnly, user]);

  async function chooseCategory(value: string) {
    setCategory(value);
    setMineOnly(false);
    await loadListings(value);
  }

  async function handleAuth(email: string, password: string, fullName?: string, campus?: string) {
    if (authMode === "register") {
      await api.register({
        email: email.trim().toLowerCase(),
        password,
        full_name: fullName!.trim(),
        campus_name: campus!.trim()
      });
    }
    const current = await api.login(email.trim().toLowerCase(), password);
    setUser(current);
    setAuthOpen(false);
    setToast(authMode === "register" ? "Your account is ready. Welcome to Campus Hustle!" : "Welcome back!");
  }

  async function handleLogout() {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setProfileOpen(false);
      setMineOnly(false);
      setToast("You have been signed out.");
    }
  }

  async function handleCreateListing(payload: ListingPayload) {
    const created = await api.createListing(payload);
    setListings(current => [created, ...current]);
    setListingOpen(false);
    setCategory("All");
    setMineOnly(false);
    setToast("Your listing is now live.");
  }

  async function handleDeleteListing(item: Listing) {
    if (!window.confirm(`Delete "${item.title}"? This will remove it from active listings.`)) return;
    setBusyId(item.id);
    try {
      await api.deleteListing(item.id);
      setListings(current => current.filter(entry => entry.id !== item.id));
      setToast("Listing removed.");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not delete listing.");
    } finally {
      setBusyId(null);
    }
  }

  function openAuth(mode: "login" | "register" = "login") {
    setAuthMode(mode);
    setAuthOpen(true);
    setProfileOpen(false);
  }

  if (window.location.pathname.startsWith("/admin")) {
    if (user?.role === "admin") return <AdminDashboard user={user} onLogout={handleLogout} onBack={() => window.location.assign("/")} />;
    return <div className="admin-gate"><div><span className="brand-mark"><ShieldCheck size={21} /></span><h1>Admin access</h1><p>{user ? "This account does not have administrator permissions." : "Sign in with your administrator account to continue."}</p>{!user && <button className="button button-primary" onClick={() => openAuth("login")}>Administrator sign in</button>}<a href="/">Return to marketplace</a>{authOpen && <AuthDialog mode={authMode} onModeChange={setAuthMode} onClose={() => setAuthOpen(false)} onSubmit={handleAuth} />}</div></div>;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={() => { setMineOnly(false); setCategory("All"); }}>
          <span className="brand-mark"><ShoppingBag size={21} strokeWidth={2.5} /></span>
          <span className="brand-copy">campus<span>hustle</span><small>THE STUDENT MARKETPLACE</small></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <a className={!mineOnly ? "nav-link active" : "nav-link"} href="#marketplace" onClick={() => setMineOnly(false)}>Explore</a>
          <button className="nav-link" onClick={() => user ? setMineOnly(true) : openAuth()}>My listings</button>
          <a className="nav-link" href="#how-it-works">How it works</a>
          {user?.role === "admin" && <a className="nav-link" href="/admin">Admin console</a>}
        </nav>
        <div className="top-actions">
          <span className={`api-status ${apiOnline === false ? "offline" : ""}`} title={apiOnline === null ? "Checking API" : apiOnline ? "API connected" : "API unavailable"}>
            <i />{apiOnline === null ? "Connecting" : apiOnline ? "Live API" : "API offline"}
          </span>
          {user ? (
            <div className="profile-wrap">
              <button className="profile-button" onClick={() => setProfileOpen(value => !value)} aria-expanded={profileOpen}>
                <span className="avatar">{initials(user.full_name)}</span><span className="profile-name">{user.full_name.split(" ")[0]}</span><ChevronDown size={15} />
              </button>
              {profileOpen && <div className="profile-menu">
                <div className="profile-menu-user"><strong>{user.full_name}</strong><span>{user.email}</span><small>{user.campus_name}</small></div>
                <button onClick={() => { setMineOnly(true); setProfileOpen(false); }}><PackagePlus size={16} /> My listings</button>
                <button onClick={handleLogout}><LogOut size={16} /> Sign out</button>
              </div>}
            </div>
          ) : (
            <>
              <button className="button button-ghost sign-in" onClick={() => openAuth("login")}>Sign in</button>
              <button className="button button-primary sign-up" onClick={() => openAuth("register")}>Join Campus Hustle <ArrowRight size={16} /></button>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR CAMPUS. YOUR COMMUNITY.</div>
            <h1>Good finds.<br /><em>Great campus</em> energy.</h1>
            <p>Buy, sell, and pass things on with people around your campus. A simpler way to make student life work.</p>
            <div className="hero-actions">
              <button className="button button-primary button-large" onClick={() => document.getElementById("marketplace")?.scrollIntoView({ behavior: "smooth" })}>Explore marketplace <ArrowDownRight size={17} /></button>
              <button className="button button-soft button-large" onClick={() => user ? setListingOpen(true) : openAuth("register")}><PackagePlus size={17} /> Post an item</button>
            </div>
            <div className="hero-note"><ShieldCheck size={16} /><span>Built around your campus community</span><span className="note-separator">·</span><span>Student-to-student</span></div>
          </div>
          <div className="hero-art" aria-label="Campus marketplace illustration">
            <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
            <div className="art-sticker sticker-top"><Sparkles size={17} /> Good things circulate</div>
            <div className="art-card art-card-main">
              <div className="art-card-top"><span>THE CAMPUS EDIT</span><span className="art-live"><i /> COMMUNITY</span></div>
              <div className="art-object-grid">
                <div className="art-object book-object"><BookOpen size={42} /><span>KNOWLEDGE</span></div>
                <div className="art-object tech-object"><Laptop size={42} /><span>TECH FINDS</span></div>
                <div className="art-object style-object"><Tag size={39} /><span>GOOD STYLE</span></div>
              </div>
              <div className="art-card-footer"><span>Pass it on. Find your next.</span><span className="footer-arrow"><ArrowDownRight size={18} /></span></div>
            </div>
            <div className="art-sticker sticker-bottom"><span className="sticker-check"><Check size={13} /></span> Made for campus life</div>
            <div className="art-sparkle sparkle-a">✳</div><div className="art-sparkle sparkle-b">✦</div>
          </div>
          <div className="hero-bottom"><span>FIND WHAT YOU NEED</span><span className="hero-bottom-line" /><span>GIVE WHAT YOU DON'T</span></div>
        </section>

        <section className="market-section" id="marketplace">
          <div className="section-heading">
            <div><div className="eyebrow section-eyebrow">THE MARKETPLACE</div><h2>{mineOnly ? "Your listings" : "Find your next good thing."}</h2><p>{mineOnly ? "Manage the items you've shared with your campus." : "Useful things, fair prices, and a little campus serendipity."}</p></div>
            <button className="button button-primary post-button" onClick={() => user ? setListingOpen(true) : openAuth("register")}><PackagePlus size={17} /> Post a listing</button>
          </div>

          <div className="market-toolbar">
            <div className="search-box"><Search size={18} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search books, tech, essentials..." aria-label="Search listings" /><kbd>⌘ K</kbd></div>
            <button className={mineOnly ? "filter-toggle selected" : "filter-toggle"} onClick={() => user ? setMineOnly(value => !value) : openAuth()}><SlidersHorizontal size={16} /> {mineOnly ? "Show all" : "My listings"}</button>
          </div>

          <div className="category-row" aria-label="Filter by category">
            {CATEGORIES.map(item => <button key={item} className={category === item && !mineOnly ? "category-chip active" : "category-chip"} onClick={() => void chooseCategory(item)}>{item}</button>)}
          </div>

          {loadError && <div className="inline-alert"><CircleHelp size={18} /><span>{loadError}</span><button onClick={() => void loadListings()}>Try again</button></div>}
          {loading ? (
            <div className="loading-state"><LoaderCircle className="spin" size={28} /><span>Finding good things...</span></div>
          ) : visibleListings.length ? (
            <div className="listing-grid">
              {visibleListings.map(item => <ListingCard key={item.id} item={item} own={item.seller_id === user?.id} deleting={busyId === item.id} onDelete={() => void handleDeleteListing(item)} />)}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon"><Compass size={27} /></div>
              <h3>{mineOnly ? "No listings from you yet" : query ? "No matches just yet" : "A little quiet around here"}</h3>
              <p>{mineOnly ? "When you publish something, it will show up here." : query ? "Try another search or clear your filters." : "Be the first to share something useful with your campus."}</p>
              {mineOnly ? <button className="button button-primary" onClick={() => setListingOpen(true)}>Post your first listing <ArrowRight size={16} /></button> : <button className="button button-soft" onClick={() => { setQuery(""); void chooseCategory("All"); }}>Clear filters</button>}
            </div>
          )}
          <div className="results-foot"><span>{visibleListings.length} {visibleListings.length === 1 ? "listing" : "listings"} shown</span><span>Fresh finds from your campus community <Sparkles size={14} /></span></div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="how-intro"><div className="eyebrow section-eyebrow">CAMPUS LIFE, SIMPLIFIED</div><h2>Good things<br /><em>keep moving.</em></h2><p>Make space, find value, and keep useful things in your campus circle.</p></div>
          <div className="how-steps">
            <div className="how-step"><span className="step-number">01</span><div className="step-icon"><Search size={21} /></div><h3>Find your thing</h3><p>Browse what students are sharing. Search by name or explore a category.</p></div>
            <div className="how-step"><span className="step-number">02</span><div className="step-icon green"><ShoppingBag size={21} /></div><h3>Make it yours</h3><p>Reach out to the listing owner using the pickup details they provide.</p></div>
            <div className="how-step"><span className="step-number">03</span><div className="step-icon lavender"><Sparkles size={21} /></div><h3>Pass it forward</h3><p>When you're done, list it again and keep the campus cycle going.</p></div>
          </div>
        </section>
      </main>

      <footer className="footer"><a className="brand footer-brand" href="#"><span className="brand-mark"><ShoppingBag size={18} /></span><span className="brand-copy">campus<span>hustle</span></span></a><span>Made for campus life. Built for community.</span><a href="#marketplace">Back to marketplace ↑</a></footer>

      <div className="mobile-nav">
        <button className={!mineOnly ? "mobile-nav-item active" : "mobile-nav-item"} onClick={() => { setMineOnly(false); document.getElementById("marketplace")?.scrollIntoView({ behavior: "smooth" }); }}><Compass size={19} /><span>Explore</span></button>
        <button className="mobile-nav-item" onClick={() => user ? setListingOpen(true) : openAuth("register")}><PackagePlus size={19} /><span>Post</span></button>
        <button className={mineOnly ? "mobile-nav-item active" : "mobile-nav-item"} onClick={() => user ? setMineOnly(true) : openAuth()}><UserRound size={19} /><span>My items</span></button>
      </div>

      {authOpen && <AuthDialog mode={authMode} onModeChange={setAuthMode} onClose={() => setAuthOpen(false)} onSubmit={handleAuth} />}
      {listingOpen && <ListingDialog onClose={() => setListingOpen(false)} onSubmit={handleCreateListing} />}
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  );
}

function ListingCard({ item, own, deleting, onDelete }: { item: Listing; own: boolean; deleting: boolean; onDelete: () => void }) {
  const categoryIcon = item.category.toLowerCase().includes("book") ? <BookOpen /> : item.category.toLowerCase().includes("elect") ? <Laptop /> : <ShoppingBag />;
  return (
    <article className="listing-card">
      <div className={`listing-visual visual-${item.category.toLowerCase().replace(/[^a-z]/g, "") || "other"}`}>
        <span className="visual-category">{item.category}</span><span className="visual-icon">{categoryIcon}</span>
        {own && <span className="own-pill">YOUR LISTING</span>}
      </div>
      <div className="listing-content">
        <div className="listing-title-row"><h3>{item.title}</h3><strong>{money(item.price)}</strong></div>
        <p className="listing-description">{item.description}</p>
        <div className="listing-meta"><span><MapPin size={14} />{item.pickup_location}</span><span>{item.quantity} available</span></div>
        <div className="listing-card-footer"><span className="seller-label"><span className="seller-dot" />{own ? "Listed by you" : "Campus member"}</span>{own ? <button className="delete-listing" disabled={deleting} onClick={onDelete}>{deleting ? <LoaderCircle className="spin" size={14} /> : <X size={14} />} Remove</button> : <span className="price-unit">{item.price_unit || "per item"}</span>}</div>
      </div>
    </article>
  );
}

function AuthDialog({ mode, onModeChange, onClose, onSubmit }: {
  mode: "login" | "register";
  onModeChange: (mode: "login" | "register") => void;
  onClose: () => void;
  onSubmit: (email: string, password: string, fullName?: string, campus?: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [campus, setCampus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit(email, password, fullName, campus);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="dialog auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="dialog-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="dialog-brand"><span className="brand-mark"><ShoppingBag size={20} /></span><span className="brand-copy">campus<span>hustle</span></span></div>
      <div className="dialog-eyebrow">{mode === "login" ? "GOOD TO HAVE YOU BACK" : "JOIN YOUR CAMPUS COMMUNITY"}</div>
      <h2 id="auth-title">{mode === "login" ? "Welcome back." : "Let's get you started."}</h2>
      <p className="dialog-subtitle">{mode === "login" ? "Sign in to manage your listings and find your next good thing." : "Create your account and start sharing with your campus."}</p>
      <form onSubmit={event => void submit(event)} className="dialog-form">
        {mode === "register" && <>
          <label>Full name<input value={fullName} onChange={event => setFullName(event.target.value)} minLength={2} maxLength={100} required placeholder="Your name" /></label>
          <label>Campus / university<input value={campus} onChange={event => setCampus(event.target.value)} minLength={2} maxLength={150} required placeholder="Your campus name" /></label>
        </>}
        <label>Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} required placeholder="you@example.com" autoComplete="email" /></label>
        <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={mode === "register" ? 12 : 1} maxLength={128} required placeholder={mode === "register" ? "At least 12 characters" : "Your password"} autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="button button-primary dialog-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : mode === "login" ? <LogIn size={17} /> : <ArrowRight size={17} />}{mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      <div className="auth-switch">{mode === "login" ? "New to Campus Hustle?" : "Already have an account?"}<button onClick={() => { onModeChange(mode === "login" ? "register" : "login"); }}> {mode === "login" ? "Create an account" : "Sign in"}</button></div>
      <div className="dialog-security"><ShieldCheck size={15} /> Your account is protected by secure sign-in.</div>
    </section>
  </div>;
}

function ListingDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (payload: ListingPayload) => Promise<void> }) {
  const [form, setForm] = useState({ title: "", description: "", category: "Books", price: "", priceUnit: "per item", location: "", quantity: "1" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm(current => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        price: Number(form.price),
        price_unit: form.priceUnit,
        pickup_location: form.location.trim(),
        quantity: Number(form.quantity)
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish this listing.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="dialog listing-dialog" role="dialog" aria-modal="true" aria-labelledby="listing-title">
      <button className="dialog-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="dialog-eyebrow">GIVE IT A NEW HOME</div><h2 id="listing-title">Post a listing.</h2><p className="dialog-subtitle">Share the details so someone nearby can find what they need.</p>
      <form className="dialog-form" onSubmit={event => void submit(event)}>
        <label>Listing title<input value={form.title} onChange={event => update("title", event.target.value)} minLength={3} maxLength={140} required placeholder="e.g. Engineering Mathematics textbook" /></label>
        <label>Description<textarea value={form.description} onChange={event => update("description", event.target.value)} minLength={5} maxLength={5000} required rows={3} placeholder="Tell buyers a little more about it..." /></label>
        <div className="form-grid">
          <label>Category<select value={form.category} onChange={event => update("category", event.target.value)}>{CATEGORIES.filter(value => value !== "All").map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Quantity<input type="number" value={form.quantity} onChange={event => update("quantity", event.target.value)} min={1} max={100000} required /></label>
        </div>
        <div className="form-grid price-grid">
          <label>Price (₹)<input type="number" value={form.price} onChange={event => update("price", event.target.value)} min="0.01" step="0.01" required placeholder="0.00" /></label>
          <label>Price unit<select value={form.priceUnit} onChange={event => update("priceUnit", event.target.value)}><option value="per item">Per item</option><option value="per set">Per set</option><option value="per hour">Per hour</option><option value="negotiable">Negotiable</option></select></label>
        </div>
        <label>Pickup location<input value={form.location} onChange={event => update("location", event.target.value)} minLength={2} maxLength={180} required placeholder="e.g. Main library entrance" /></label>
        <p className="form-note"><ShieldCheck size={15} /> Keep exchanges in public campus spaces and verify details before paying.</p>
        {error && <div className="form-error">{error}</div>}
        <button className="button button-primary dialog-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <PackagePlus size={17} />} Publish listing</button>
      </form>
    </section>
  </div>;
}

export default App;