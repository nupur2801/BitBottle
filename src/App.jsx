import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  X,
  ChevronDown,
  Heart,
  Lock,
  MapPin,
  Mail,
  Phone,
  Search,
  Camera,
  ShoppingCart,
  Star,
  Trash2,
  Eye,
  UserCircle
} from 'lucide-react';
import { loadStripe } from '@stripe/stripe-js';
import { apiGet, apiSend, apiSendForm, formatMoney } from './api.js';
import { StripePaymentSection } from './StripePaymentStep.jsx';

const fallbackCategories = {
  Wine: [{ name: 'Red Wine' }, { name: 'White Wine' }, { name: 'Sparkling' }],
  Spirits: [{ name: 'Vodka' }, { name: 'Whiskey' }, { name: 'Tequila' }],
  Beer: [{ name: 'Lager' }, { name: 'IPA' }, { name: 'Craft Beer' }]
};

function Logo({ compact = false }) {
  return (
    <div className={`logoMark ${compact ? 'compact' : ''}`}>
      <img src="/logo.png" alt="Bit & Bottle Liquors" />
    </div>
  );
}

function BottleArt({ product }) {
  const category = (product.category || '').toLowerCase();
  const label = (product.brand || product.subcategory || product.name || 'B').slice(0, 10).toUpperCase();
  const className = category.includes('wine')
    ? 'wineBottle'
    : category.includes('beer')
      ? 'beerCan'
      : category.includes('access')
        ? 'boxItem'
        : 'spiritBottle';

  return (
    <div className={`bottleArt ${className}`}>
      <span>{label}</span>
      <small>{product.size || product.subcategory}</small>
    </div>
  );
}

function ProductPhoto({ product }) {
  const [failed, setFailed] = useState(false);

  if (product.imageUrl && !failed) {
    return <img src={product.imageUrl} alt={product.name} loading="lazy" onError={() => setFailed(true)} />;
  }

  return <BottleArt product={product} />;
}

function AgeGate() {
  const [verified, setVerified] = useState(() => localStorage.getItem('ageVerified') === 'yes');
  const [blocked, setBlocked] = useState(false);

  if (verified) return null;

  return (
    <div className="ageOverlay">
      <div className="ageCard">
        <Logo />
        <h2>ARE YOU AT LEAST 21 YEARS OF AGE?</h2>
        {blocked && <p className="blocked">You must be 21 or older to enter this website.</p>}
        <div className="ageActions">
          <button type="button" className="outlineBtn" onClick={() => setBlocked(true)}>
            NO
          </button>
          <button
            type="button"
            onClick={() => {
              localStorage.setItem('ageVerified', 'yes');
              setVerified(true);
            }}
          >
            YES
          </button>
        </div>
      </div>
    </div>
  );
}

const HEADER_TOP_SNAP_PX = 48;
const HEADER_MIN_SCROLL_BEFORE_COMPACT = 64;
const HEADER_DEEP_SCROLL_PX = 160;
const HEADER_SCROLL_DOWN_PX = 6;
const HEADER_SCROLL_UP_PX = -6;
const HEADER_LAYOUT_SETTLE_MS = 260;

function Header({ store, categories, cartCount, onCart, onSearch, setView, setFilter, customer, onCustomerLogout, currentView }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const lastYRef = useRef(0);
  const lockUntilRef = useRef(0);

  useEffect(() => {
    if (currentView === 'checkout' || currentView === 'customerAuth' || currentView === 'admin') {
      setIsScrolled(false);
      lockUntilRef.current = 0;
      return undefined;
    }

    let raf = 0;
    const readScrollY = () => window.scrollY || document.documentElement.scrollTop || 0;

    const applyScrollState = () => {
      raf = 0;
      const now = performance.now();
      if (now < lockUntilRef.current) return;

      const y = readScrollY();
      const lastY = lastYRef.current;
      let delta = y - lastY;
      lastYRef.current = y;

      if (Math.abs(delta) > 120) {
        delta = 0;
      }

      setIsScrolled((compact) => {
        if (y <= HEADER_TOP_SNAP_PX) {
          if (compact) lockUntilRef.current = 0;
          return false;
        }

        const deep = y > HEADER_DEEP_SCROLL_PX;
        const scrollingUp = delta < HEADER_SCROLL_UP_PX;
        const scrollingDown =
          delta > HEADER_SCROLL_DOWN_PX || (deep && delta > 0);

        let next = compact;
        if (scrollingUp) {
          next = false;
        } else if (scrollingDown && y > HEADER_MIN_SCROLL_BEFORE_COMPACT) {
          next = true;
        }

        if (next !== compact) {
          lockUntilRef.current = now + HEADER_LAYOUT_SETTLE_MS;
        }
        return next;
      });
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(applyScrollState);
    };

    const y0 = readScrollY();
    lastYRef.current = y0;
    lockUntilRef.current = 0;
    setIsScrolled(y0 > HEADER_MIN_SCROLL_BEFORE_COMPACT * 2);

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [currentView]);

  const navCategory = (category) => {
    setFilter({ category, subcategory: '', sale: false, deal: false, staff: false });
    setView('shop');
  };

  return (
    <div className={`siteChrome ${isScrolled ? 'scrolled' : ''}`}>
      <div className="topBar">
        <div className="topBarInner">
          <span>
            <Phone size={14} /> {store.phone}
          </span>
          <span>
            <Mail size={14} /> {store.email}
          </span>
          <span>
            <MapPin size={14} /> {store.address}
          </span>
          <button className="adminTopLink" type="button" onClick={() => setView('admin')}>
            ADMIN LOGIN
          </button>
        </div>
      </div>
      <header className="siteHeader">
        <div className="headerSide" />
        <button className="logoButton" type="button" onClick={() => setView('home')}>
          <Logo />
        </button>
        <div className="headerTools">
          <div className="accountTools">
            {customer ? (
              <button className="customerName" type="button" onClick={() => setView('profile')}>Hi, {customer.name.split(' ')[0]}</button>
            ) : (
              <button className="customerAuthLink" type="button" onClick={() => setView('customerAuth')}>
                Login/Sign Up
              </button>
            )}
            <button className="userIconBtn" type="button" onClick={() => setView(customer ? 'profile' : 'customerAuth')} aria-label="Customer account">
              <UserCircle size={28} />
            </button>
            <button className="cartIcon" type="button" onClick={onCart} aria-label="Open cart">
              <ShoppingCart size={28} />
              {cartCount > 0 && <span>{cartCount}</span>}
            </button>
          </div>
          <label className="searchBox">
            <Search size={17} />
            <input placeholder="Search..." onChange={(event) => onSearch(event.target.value)} />
          </label>
        </div>
      </header>
      <nav className="navBar">
        <button type="button" onClick={() => setView('home')}>
          Home
        </button>
        <button type="button" onClick={() => navCategory('')}>
          Shop All <ChevronDown size={14} />
        </button>
        {['Wine', 'Spirits', 'Beer'].map((category) => (
          <div className="navDropdown" key={category}>
            <button type="button" onClick={() => navCategory(category)}>
              {category} <ChevronDown size={14} />
            </button>
            <div>
              {(categories[category] || fallbackCategories[category] || []).slice(0, 10).map((sub) => (
                <button
                  type="button"
                  key={sub.name}
                  onClick={() => {
                    setFilter({ category, subcategory: sub.name, sale: false, deal: false, staff: false });
                    setView('shop');
                  }}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setView('aiPairing')}>
          AI Tools
        </button>
        <button
          type="button"
          onClick={() => {
            setFilter({ category: '', subcategory: '', sale: true, deal: false, staff: false });
            setView('shop');
          }}
        >
          On Sale
        </button>
        <button type="button" onClick={() => setView('request')}>
          Request New Item
        </button>
      </nav>
    </div>
  );
}

function ProductCard({ product, onAdd }) {
  const isOutOfStock = Number(product.stockQty) <= 0;
  const isLowStock = Number(product.stockQty) > 0 && Number(product.stockQty) <= 10;

  return (
    <article className="productCard">
      <div className="cardIcons">
        <span>
          <Star size={18} /> {(4 + (product.price % 1)).toFixed(1)}
        </span>
        <Heart size={23} />
      </div>
      <div className="productImage">
        <ProductPhoto product={product} />
      </div>
      <strong className="price">{formatMoney(product.price)}</strong>
      <p className="meta">
        {product.size || '750 ml'} <span>|</span> {product.brand || product.subcategory}
      </p>
      <h3>{product.name}</h3>
      <p className="detail">
        {product.origin || product.category}
        {product.abv ? `, ${product.abv}% ABV` : ''}
      </p>
      <p className={`storeStock ${isOutOfStock ? 'out' : isLowStock ? 'low' : 'in'}`}>
        {isOutOfStock ? 'Out of Stock' : isLowStock ? 'Low in Stock' : 'In Stock'}
      </p>
      <button type="button" className="addBtn" disabled={isOutOfStock} onClick={() => onAdd(product)}>
        <ShoppingCart size={19} /> {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
      </button>
    </article>
  );
}

function Home({ products, store, setFilter, setView, onAdd }) {
  const staff = products.filter((p) => p.isStaffPick).slice(0, 8);
  const sale = products.filter((p) => p.isOnSale).slice(0, 8);
  const deals = products.filter((p) => p.isDeal || p.isOnSale).slice(0, 8);
  const arrivals = products.slice(-8).reverse();
  const [featureSlide, setFeatureSlide] = useState(0);
  const featureAds = [
    {
      eyebrow: 'Need something special?',
      title: 'Send New Item Request',
      text: 'Ask us for a bottle, pack, or brand you want. Admin will review your request and update the status.',
      action: 'Request Item',
      className: 'requestAd',
      view: 'request'
    },
    {
      eyebrow: 'Pickup made easy',
      title: 'Place an Order for Pickup',
      text: 'Build your cart online, submit your pickup order, and pay when your order is ready.',
      action: 'Shop Pickup',
      className: 'pickupAd',
      view: 'shop'
    },
    {
      eyebrow: 'Smart pairing',
      title: 'Ask AI to Pair Your Drink',
      text: 'Tell us what you are eating and get drink suggestions from our store inventory.',
      action: 'Try AI Pairing',
      className: 'aiPairingAd',
      view: 'aiPairing'
    },
    {
      eyebrow: 'Visual search',
      title: 'Upload Image & Find Item',
      text: 'Snap a bottle or can and let AI match it against our live inventory—or send a pickup request instantly.',
      action: 'Open photo finder',
      className: 'imageFinderAd',
      view: 'aiPairing',
      launchAiTab: 'photo'
    }
  ];
  const activeAd = featureAds[featureSlide];

  useEffect(() => {
    const interval = window.setInterval(() => {
      setFeatureSlide((current) => (current + 1) % featureAds.length);
    }, 7000);

    return () => window.clearInterval(interval);
  }, [featureAds.length]);

  return (
    <main className="homePage">
      <section className={`featureAdBanner ${activeAd.className}`}>
        <div>
          <span>{activeAd.eyebrow}</span>
          <strong>{activeAd.title}</strong>
          <p>{activeAd.text}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (activeAd.launchAiTab) {
              sessionStorage.setItem('bbAiTab', activeAd.launchAiTab);
            }
            if (activeAd.view === 'shop') {
              setFilter({ category: '', subcategory: '', deal: false, sale: false, staff: false });
            }
            setView(activeAd.view || 'home');
          }}
        >
          {activeAd.action}
        </button>
        <div className="featureDots">
          {featureAds.map((ad, index) => (
            <button
              aria-label={`Show ${ad.title}`}
              className={index === featureSlide ? 'active' : ''}
              key={ad.title}
              type="button"
              onClick={() => setFeatureSlide(index)}
            />
          ))}
        </div>
      </section>
      <ProductSection title="Current Specials" subtitle="Featured deals and sale products from our shelves." products={deals} onAdd={onAdd} />
      <ProductSection title="New Arrivals" subtitle="Fresh additions and newly listed bottles." products={arrivals} onAdd={onAdd} />
      <ProductSection title="Staff Picks" subtitle="Here are a few favorites on our shelves right now." products={staff} onAdd={onAdd} />
      <ProductSection title="On Sale" subtitle="Admin-selected discounts and weekly specials." products={sale} onAdd={onAdd} />
    </main>
  );
}

function Footer({ store }) {
  return (
    <footer className="siteFooter">
      <section className="subscribeStrip">
        <button type="button">Subscribe</button>
        <p>
          * Must be 21+ to opt in. By opting in, you agree to receive marketing text messages from us and accept our
          terms & conditions and privacy policy. Message & data rates may apply.
        </p>
      </section>
      <section className="footerMain">
        <div className="footerCol">
          <h2>Contact Us</h2>
          <p><Phone size={16} /> {store.phone}</p>
          <p><Mail size={16} /> {store.email}</p>
          <p><MapPin size={16} /> {store.address}</p>
          <div className="paymentBadges">
            <span>Pay</span>
            <span>G Pay</span>
            <span>MC</span>
            <span>VISA</span>
            <span>AMEX</span>
            <span>DISCOVER</span>
          </div>
        </div>
        <div className="footerCol hoursCol">
          <h2>Hours</h2>
          <h3>Business Hours</h3>
          <p><strong>Mon - Wed</strong><span>9:00 AM - 9:00 PM</span></p>
          <p><strong>Thu - Sat</strong><span>9:00 AM - 10:00 PM</span></p>
          <p><strong>Sun</strong><span>10:00 AM - 8:00 PM</span></p>
          <h3>Delivery Hours</h3>
          <p><strong>Coming Soon</strong><span>Pickup orders available now</span></p>
        </div>
      </section>
    </footer>
  );
}

function ProductSection({ title, subtitle, products, onAdd }) {
  if (!products.length) return null;
  return (
    <section className="productSection">
      <div className="sectionTitle">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div className="productGrid">
        {products.map((product) => (
          <ProductCard key={product._id} product={product} onAdd={onAdd} />
        ))}
      </div>
    </section>
  );
}

function Shop({ products, filter, setFilter, categories, onAdd }) {
  return (
    <main className="shopPage">
      <aside className="filters">
        <h2>Shop</h2>
        <button type="button" onClick={() => setFilter({ category: '', subcategory: '', sale: false, deal: false, staff: false })}>
          All Products
        </button>
        {Object.entries(categories).map(([category, subs]) => (
          <div key={category}>
            <strong>{category}</strong>
            <button type="button" onClick={() => setFilter({ category, subcategory: '', sale: false, deal: false, staff: false })}>
              All {category}
            </button>
            {subs.slice(0, 12).map((sub) => (
              <button
                type="button"
                key={sub.name}
                onClick={() => setFilter({ category, subcategory: sub.name, sale: false, deal: false, staff: false })}
              >
                {sub.name}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <section className="shopResults">
        <div className="shopHeader">
          <h1>{filter.subcategory || filter.category || (filter.sale ? 'On Sale' : filter.deal ? 'Our Deals' : 'Shop All')}</h1>
          <p>{products.length} products</p>
        </div>
        <div className="productGrid">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} onAdd={onAdd} />
          ))}
        </div>
      </section>
    </main>
  );
}

function CartDrawer({ open, cart, setCart, onClose, setView }) {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const updateQty = (id, delta) => {
    setCart((items) =>
      items
        .map((item) => (item._id === id ? { ...item, quantity: Math.max(item.quantity + delta, 1) } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  return (
    <div className={`drawer ${open ? 'open' : ''}`}>
      <div className="drawerHeader">
        <button type="button" onClick={onClose}>
          <ArrowLeft />
        </button>
        <div>
          <h2>Cart</h2>
          <p>Total {cart.reduce((sum, item) => sum + item.quantity, 0)} items</p>
        </div>
        <button className="drawerClose" type="button" onClick={onClose} aria-label="Close cart">
          <X />
        </button>
      </div>
      <div className="cartItems">
        {cart.map((item) => (
          <div className="cartItem" key={item._id}>
            <div className="thumb">{(item.category || 'B').slice(0, 2)}</div>
            <div>
              <strong>{item.name}</strong>
              <p>{item.size}</p>
              <div className="qty">
                <button type="button" onClick={() => updateQty(item._id, -1)}>
                  -
                </button>
                <span>{item.quantity}</span>
                <button type="button" onClick={() => updateQty(item._id, 1)}>
                  +
                </button>
              </div>
              <button type="button" className="saveLater">
                <Heart size={16} /> Save for later
              </button>
            </div>
            <div className="cartPrice">
              <button type="button" onClick={() => setCart((items) => items.filter((row) => row._id !== item._id))}>
                <Trash2 size={18} />
              </button>
              {item.compareAtPrice && <del>{formatMoney(item.compareAtPrice)}</del>}
              <strong>{formatMoney(item.price * item.quantity)}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="cartFooter">
        <div className="subtotal">
          <strong>Subtotal</strong>
          <span>{formatMoney(subtotal)}</span>
        </div>
        <p>* Final prices and discount will be applied upon checkout.</p>
        <div className="promo">
          <input placeholder="Add promo code" />
          <button type="button">Add</button>
        </div>
        <div className="cartActions">
          <button type="button" className="closeCartBtn" onClick={onClose}>
            Close Cart
          </button>
          <button type="button" className="outlineDark" onClick={() => setView('shop')}>
            View Cart
          </button>
          <button
            type="button"
            onClick={() => {
              setView('checkout');
              onClose();
            }}
          >
            Checkout
          </button>
        </div>
      </div>
    </div>
  );
}

function RequestItem({ customer, setView }) {
  const [form, setForm] = useState({
    customerName: customer?.name || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    itemName: '',
    brand: '',
    size: '',
    category: '',
    notes: ''
  });
  const [message, setMessage] = useState('');

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('bbRequestPrefill');
      if (!raw) return;
      const pre = JSON.parse(raw);
      sessionStorage.removeItem('bbRequestPrefill');
      setForm((prev) => ({
        ...prev,
        customerName: customer?.name ?? prev.customerName,
        email: customer?.email ?? prev.email,
        phone: customer?.phone ?? prev.phone,
        itemName: pre.itemName || prev.itemName,
        brand: pre.brand || prev.brand,
        size: pre.size || prev.size,
        category: pre.category || prev.category,
        notes: pre.notes || prev.notes
      }));
    } catch {
      sessionStorage.removeItem('bbRequestPrefill');
    }
  }, [customer]);

  if (!customer) {
    return (
      <main className="formPage checkoutPage">
        <section className="loginRequiredPanel">
          <h1>Login Required</h1>
          <p>Please login or create an account before requesting a new item.</p>
          <button type="button" onClick={() => setView('customerAuth')}>Login / Sign Up</button>
        </section>
      </main>
    );
  }

  async function submit(event) {
    event.preventDefault();
    await apiSend('/api/requests', 'POST', form, localStorage.getItem('customerToken'));
    setMessage('Request sent. Admin will review it and contact you if it becomes available.');
    setForm({ ...form, itemName: '', brand: '', size: '', category: '', notes: '' });
  }

  return (
    <main className="formPage checkoutPage">
      <form onSubmit={submit} className="panelForm checkoutForm">
        <span className="eyebrow">Can&apos;t find something?</span>
        <h1>Request New Item</h1>
        <p>Tell us what bottle, pack, or brand you want. Admin will process the request from the dashboard.</p>
        <FormGrid form={form} setForm={setForm} fields={['customerName', 'email', 'phone', 'itemName', 'brand', 'size', 'category']} />
        <textarea placeholder="Notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        <button type="submit">Submit Request</button>
        {message && <strong className="success">{message}</strong>}
      </form>
    </main>
  );
}

function Checkout({ cart, setCart, customer, setView }) {
  const [form, setForm] = useState({
    customerName: customer?.name || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    pickupDate: '',
    pickupTime: '',
    notes: ''
  });
  const [message, setMessage] = useState('');
  const [step, setStep] = useState('details');
  const [stripePromise, setStripePromise] = useState(null);
  const [stripeReady, setStripeReady] = useState(false);
  const [clientSecret, setClientSecret] = useState(null);
  const [amountCents, setAmountCents] = useState(null);
  const [payError, setPayError] = useState('');
  const [loadingIntent, setLoadingIntent] = useState(false);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0),
    [cart]
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/stripe/config')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (!cancelled && data.publishableKey) {
          setStripePromise(loadStripe(data.publishableKey));
          setStripeReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStripePromise(null);
          setStripeReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (customer) {
      setForm((prev) => ({
        ...prev,
        customerName: customer.name || prev.customerName,
        email: customer.email || prev.email,
        phone: customer.phone || prev.phone
      }));
    }
  }, [customer]);

  if (!customer) {
    return (
      <main className="formPage checkoutPage">
        <section className="loginRequiredPanel">
          <h1>Login Required</h1>
          <p>Please login or create an account before placing a pickup order.</p>
          <button type="button" onClick={() => setView('customerAuth')}>Login / Sign Up</button>
        </section>
      </main>
    );
  }

  if (step === 'done') {
    return (
      <main className="formPage checkoutPage">
        <section className="panelForm checkoutForm checkoutDoneCard">
          <span className="eyebrow">Thank you</span>
          <h1>Your order is in</h1>
          <p>{message}</p>
          <button type="button" className="authSubmitBtn" onClick={() => setView('shop')}>
            Continue shopping
          </button>
        </section>
      </main>
    );
  }

  async function submitPayAtPickup(event) {
    event.preventDefault();
    const formEl = document.getElementById('checkout-details-form');
    if (formEl && !formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }

    try {
      setPayError('');
      await apiSend(
        '/api/orders',
        'POST',
        {
          ...form,
          items: cart.map((item) => ({ productId: item._id, quantity: item.quantity }))
        },
        localStorage.getItem('customerToken')
      );
      setCart([]);
      setMessage('Pickup order submitted. Pay when you pick up after we confirm it.');
      setStep('done');
    } catch (err) {
      setPayError(err.message);
    }
  }

  async function startCardPayment() {
    const formEl = document.getElementById('checkout-details-form');
    if (formEl && !formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }
    if (!cart.length) return;

    setPayError('');
    setLoadingIntent(true);
    try {
      const data = await apiSend(
        '/api/stripe/create-payment-intent',
        'POST',
        { items: cart.map((item) => ({ productId: item._id, quantity: item.quantity })) },
        localStorage.getItem('customerToken')
      );
      setClientSecret(data.clientSecret);
      setAmountCents(data.amount);
      setStep('payment');
    } catch (err) {
      setPayError(err.message);
    } finally {
      setLoadingIntent(false);
    }
  }

  async function finalizePaidOrder(paymentIntentId) {
    try {
      setPayError('');
      await apiSend(
        '/api/stripe/confirm-order',
        'POST',
        {
          paymentIntentId,
          ...form,
          items: cart.map((item) => ({ productId: item._id, quantity: item.quantity }))
        },
        localStorage.getItem('customerToken')
      );
      setCart([]);
      setClientSecret(null);
      setAmountCents(null);
      setMessage('Payment received. Your order is confirmed for pickup.');
      setStep('done');
    } catch (err) {
      const msg = err.message || 'Could not save your order after payment.';
      setPayError(msg);
      throw err;
    }
  }

  if (step === 'payment' && clientSecret && stripePromise && amountCents != null) {
    return (
      <main className="formPage checkoutPage">
        <section className="panelForm checkoutForm">
          <span className="eyebrow">Secure payment · Stripe</span>
          <h1>Pay for your pickup order</h1>
          <p className="checkoutTotalLine">
            Total due: <strong>{formatMoney(amountCents / 100)}</strong> (includes items in cart)
          </p>
          {payError && <strong className="formError">{payError}</strong>}
          <StripePaymentSection
            clientSecret={clientSecret}
            stripePromise={stripePromise}
            totalLabel={formatMoney(amountCents / 100)}
            onPaid={finalizePaidOrder}
            onError={setPayError}
            onBack={() => {
              setStep('details');
              setClientSecret(null);
              setAmountCents(null);
              setPayError('');
            }}
          />
        </section>
      </main>
    );
  }

  return (
    <main className="formPage checkoutPage">
      <form id="checkout-details-form" className="panelForm checkoutForm" onSubmit={submitPayAtPickup}>
        <span className="eyebrow">Pickup only</span>
        <h1>Checkout</h1>
        <p>
          Pay securely with a card, or choose pay at pickup and we will confirm your order first.
        </p>
        {cart.length > 0 && (
          <p className="checkoutTotalLine">
            Cart subtotal: <strong>{formatMoney(subtotal)}</strong>
          </p>
        )}
        <FormGrid form={form} setForm={setForm} fields={['customerName', 'email', 'phone', 'pickupDate', 'pickupTime']} />
        <textarea placeholder="Pickup notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        <div className="checkoutActions">
          {stripeReady && stripePromise && (
            <button
              type="button"
              className="authSubmitBtn stripePrimaryBtn"
              disabled={!cart.length || loadingIntent}
              onClick={startCardPayment}
            >
              {loadingIntent ? 'Preparing checkout…' : `Pay ${formatMoney(subtotal)} with card`}
            </button>
          )}
          <button type="submit" className={`ghostCheckoutBtn ${stripeReady ? '' : 'authSubmitBtn singleCheckoutBtn'}`} disabled={!cart.length}>
            Place order · pay at pickup
          </button>
        </div>
        {!stripeReady && (
          <p className="checkoutStripeNote mutedNote">
            Card checkout is unavailable (add Stripe keys to the server environment). You can still place an order and pay at pickup.
          </p>
        )}
        {payError && <strong className="formError">{payError}</strong>}
      </form>
    </main>
  );
}

const AI_PHOTO_INPUT_ID = 'ai-photo-file-input';

function AIVisualSearchTab({ setView, onAdd }) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function pickFile(next) {
    if (!next) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(next.type)) {
      setMessage('Please choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (next.size > 5 * 1024 * 1024) {
      setMessage('Photo must be 5 MB or smaller.');
      return;
    }
    setMessage('');
    setResult(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(next);
    });
    setFile(next);
  }

  function clearPhoto() {
    setMessage('');
    setResult(null);
    setFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function analyzePhoto(event) {
    event?.preventDefault();
    if (!file) {
      setMessage('Choose a photo of a bottle, can, or label first.');
      return;
    }

    setLoading(true);
    setMessage('');
    setResult(null);

    try {
      const fd = new FormData();
      fd.append('image', file);
      const token = localStorage.getItem('customerToken');
      const data = await apiSendForm('/api/ai/find-by-image', fd, token);
      setResult(data);
      if (!data.matches?.length) {
        setMessage(
          data?.suggestedRequest?.itemName
            ? 'We didn’t stock an exact SKU match yet — fill a staff request below with our best guess from the photo.'
            : ''
        );
      }
    } catch (err) {
      setMessage(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  function goRequestFromPhoto() {
    const detected = String(result?.detectedNotes || '');
    const sug = result?.suggestedRequest;
    const payload = sug
      ? {
          itemName: sug.itemName || 'Requested from photo upload',
          brand: sug.brand || '',
          size: sug.size || '',
          category: sug.category || 'Spirits',
          notes: `AI photo lookup. Notes: ${detected}`.slice(0, 2000)
        }
      : {
          itemName: 'Requested beverage from uploaded photo',
          brand: '',
          size: '',
          category: '',
          notes: detected ? `AI photo summary (no catalog match yet): ${detected}` : ''
        };
    sessionStorage.setItem('bbRequestPrefill', JSON.stringify(payload));
    setView('request');
  }

  return (
    <section className="aiVisualSection">
      <div className="aiVisualLead">
        <h2>Bottle · can · box photo finder</h2>
        <p>Snap what you poured or photographed on a shelf—we match it against in-stock listings with Gemini Vision.</p>
      </div>

      <div className="photoUploadCard">
        <input
          ref={fileInputRef}
          id={AI_PHOTO_INPUT_ID}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
          className="photoFileInput"
          onChange={(event) => pickFile(event.target.files?.[0])}
        />

        {!previewUrl ? (
          <label
            htmlFor={AI_PHOTO_INPUT_ID}
            className="photoDropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pickFile(e.dataTransfer.files?.[0]);
            }}
          >
            <span className="photoDropzoneIconWrap" aria-hidden>
              <Camera size={26} strokeWidth={1.75} />
            </span>
            <span className="photoDropzoneTitle">Upload a label photo</span>
            <span className="photoDropzoneHint">
              Tap to choose a file, or drag and drop a sharp, well-lit picture of the bottle, can, or box.
            </span>
            <span className="photoDropzoneMeta">JPG · PNG · WebP · GIF · max 5 MB</span>
          </label>
        ) : (
          <div className="photoPreviewStage">
            <div className="photoPreviewFrame">
              <img src={previewUrl} alt="Selected photo preview" className="photoPreviewImg" />
            </div>
            <div className="photoPreviewActions">
              <button
                type="button"
                className="photoAnalyzeBtn"
                disabled={loading}
                onClick={analyzePhoto}
              >
                {loading ? 'Analyzing shelf match…' : 'Analyze with AI'}
              </button>
              <div className="photoPreviewSecondary">
                <button type="button" className="photoReplaceBtn" onClick={() => fileInputRef.current?.click()}>
                  Choose different photo
                </button>
                <button type="button" className="photoClearBtn" onClick={clearPhoto}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {message && <strong className="aiPhotoMessage">{message}</strong>}

      {result?.detectedNotes && (
        <div className="aiDetectedCard">
          <span className="eyebrow">What we spotted</span>
          <p>{result.detectedNotes}</p>
        </div>
      )}

      {!!result?.matches?.length && (
        <div className="aiPairingResults">
          <div className="sectionTitle">
            <h2>Closest matches from our shelves</h2>
            <p>Add the right SKU to cart or keep browsing.</p>
          </div>
          <div className="aiPairingGrid">
            {result.matches.map((item) => (
              <article className="aiPairingCard" key={item.product._id}>
                <ProductCard product={item.product} onAdd={onAdd} />
                <div className="aiReason">
                  <strong>{item.confidence} match</strong>
                  <p>{item.reason}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {result && (
          <div className="aiRequestBanner">
            <div>
              <strong>{result.matches?.length ? 'Need something else?' : 'Nothing pulled from shelves yet?'}</strong>
              <p>Staff can chase down what the camera saw—reuse the AI notes captured above automatically.</p>
            </div>
            <button type="button" className="outlineDark" onClick={goRequestFromPhoto}>
              Request this item for our store
            </button>
          </div>
      )}
    </section>
  );
}

function AIPairing({ customer, setView, onAdd }) {
  const [tab, setTab] = useState(() =>
    typeof sessionStorage !== 'undefined' && sessionStorage.getItem('bbAiTab') === 'photo' ? 'photo' : 'pairing');

  useEffect(() => {
    sessionStorage.removeItem('bbAiTab');
  }, []);

  const [food, setFood] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [pairingMessage, setPairingMessage] = useState('');
  const [pairingLoading, setPairingLoading] = useState(false);

  if (!customer) {
    return (
      <main className="formPage checkoutPage">
        <section className="loginRequiredPanel">
          <h1>Login Required</h1>
          <p>Please login or create an account before using AI drink pairing.</p>
          <button type="button" onClick={() => setView('customerAuth')}>Login / Sign Up</button>
        </section>
      </main>
    );
  }

  async function submitPairing(event) {
    event.preventDefault();
    const trimmedFood = food.trim();

    if (trimmedFood.length < 2) {
      setPairingMessage('Tell us what food you are eating first.');
      return;
    }

    setPairingLoading(true);
    setPairingMessage('');
    setRecommendations([]);

    try {
      const data = await apiSend('/api/ai/pairing', 'POST', { food: trimmedFood }, localStorage.getItem('customerToken'));
      setRecommendations(data.recommendations || []);
      if (!data.recommendations?.length) {
        setPairingMessage(data.message || 'No exact pairing found from our current inventory. Try another food item or request a new item.');
      }
    } catch (err) {
      setPairingMessage(err.message);
    } finally {
      setPairingLoading(false);
    }
  }

  return (
    <main className="aiPairingPage">
      <nav className="aiToolsTabs" aria-label="AI tools sections">
        <button
          type="button"
          className={`aiToolsTab ${tab === 'pairing' ? 'active' : ''}`}
          aria-selected={tab === 'pairing'}
          onClick={() => setTab('pairing')}
        >
          FOOD PAIRING
        </button>
        <button
          type="button"
          className={`aiToolsTab ${tab === 'photo' ? 'active' : ''}`}
          aria-selected={tab === 'photo'}
          onClick={() => setTab('photo')}
        >
          <Camera size={18} aria-hidden /> PHOTO FIND
        </button>
      </nav>

      {tab === 'pairing' && (
        <>
          <section className="aiPairingHero">
            <span className="eyebrow">Food pairing · Gemini</span>
            <h1>Suggest drinks by meal</h1>
            <p>List what your table is enjoying and Gemini will steer you to stocked bottles pulled from POS data alone.</p>
            <form onSubmit={submitPairing} className="aiPairingForm">
              <input
                placeholder="Examples: Cajun tacos, aged cheddar board, salted caramel dessert."
                value={food}
                onChange={(event) => setFood(event.target.value)}
              />
              <button type="submit" disabled={pairingLoading}>
                {pairingLoading ? 'Pairing suggestions…' : 'Find pairing'}
              </button>
            </form>
            {pairingMessage && <strong className="aiPairingMessage">{pairingMessage}</strong>}
          </section>

          {!!recommendations.length && (
            <section className="aiPairingResults">
              <div className="sectionTitle">
                <h2>In-stock pours we suggest</h2>
                <p>Gemini constrained every SKU to shelves that already show inventory counts.</p>
              </div>
              <div className="aiPairingGrid">
                {recommendations.map((item) => (
                  <article className="aiPairingCard" key={item.product._id}>
                    <ProductCard product={item.product} onAdd={onAdd} />
                    <div className="aiReason">
                      <strong>{item.confidence} match</strong>
                      <p>{item.reason}</p>
                      {item.flavorNote && <small>{item.flavorNote}</small>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'photo' && <AIVisualSearchTab setView={setView} onAdd={onAdd} />}
    </main>
  );
}

function CustomerAuth({ setCustomer, setView }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');

    try {
      const endpoint = mode === 'signup' ? '/api/customers/signup' : '/api/customers/login';
      const body = mode === 'signup' ? form : { email: form.email, password: form.password };
      const data = await apiSend(endpoint, 'POST', body);
      localStorage.setItem('customerToken', data.token);
      localStorage.setItem('customer', JSON.stringify(data.customer));
      setCustomer(data.customer);
      setView('profile');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="customerAuthPage">
      <form onSubmit={submit} className="customerAuthCard">
        <h1>{mode === 'signup' ? 'Create Account' : 'Welcome Back!'}</h1>
        <p>{mode === 'signup' ? 'Sign up for your customer account' : 'Login to your account'}</p>
        {mode === 'signup' && (
          <>
            <label className="authField">
              <span>Full Name</span>
              <div>
                <UserCircle size={20} />
                <input
                  required
                  placeholder="Enter your name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>
            </label>
            <label className="authField">
              <span>Phone Number</span>
              <div>
                <Phone size={19} />
                <input
                  placeholder="Enter your phone"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>
            </label>
          </>
        )}
        <label className="authField">
          <span>Email Address</span>
          <div>
            <UserCircle size={20} />
            <input
              required
              type="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </div>
        </label>
        <label className="authField">
          <span>Password</span>
          <div>
            <Lock size={19} />
            <input
              required
              minLength={6}
              type="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
            <Eye size={19} />
          </div>
        </label>
        {mode === 'login' && (
          <div className="authOptions">
            <label>
              <input type="checkbox" /> Remember me
            </label>
            <button type="button">Forgot Password?</button>
          </div>
        )}
        {error && <strong className="formError">{error}</strong>}
        <button className="authSubmitBtn" type="submit">{mode === 'signup' ? 'Sign Up' : 'Login'}</button>
        <p className="authToggleText">
          {mode === 'signup' ? 'Already have an account?' : "Don't have an account?"}
          {' '}
          <button
            type="button"
            onClick={() => {
              setError('');
              setMode(mode === 'signup' ? 'login' : 'signup');
            }}
          >
            {mode === 'signup' ? 'Login' : 'Sign Up'}
          </button>
        </p>
      </form>
    </main>
  );
}

function FormGrid({ form, setForm, fields }) {
  return (
    <div className="formGrid">
      {fields.map((field) => (
        <input
          key={field}
          required={['customerName', 'email', 'phone', 'itemName', 'pickupDate', 'pickupTime'].includes(field)}
          placeholder={field.replace(/([A-Z])/g, ' $1').replace(/^./, (char) => char.toUpperCase())}
          type={field === 'email' ? 'email' : field.includes('Date') ? 'date' : field.includes('Time') ? 'time' : 'text'}
          value={form[field]}
          onChange={(event) => setForm({ ...form, [field]: event.target.value })}
        />
      ))}
    </div>
  );
}

function CustomerProfile({ customer, setView, onCustomerLogout }) {
  const [profile, setProfile] = useState({ orders: [], requests: [] });
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('customerToken');
    if (!customer || !token) return;

    apiSend('/api/customers/profile', 'GET', undefined, token)
      .then(setProfile)
      .catch((err) => setError(err.message));
  }, [customer]);

  if (!customer) {
    return (
      <main className="formPage checkoutPage">
        <section className="loginRequiredPanel">
          <h1>Login Required</h1>
          <p>Please login to view your profile, orders, and item requests.</p>
          <button type="button" onClick={() => setView('customerAuth')}>Login / Sign Up</button>
        </section>
      </main>
    );
  }

  return (
    <main className="profilePage">
      <section className="profileHero">
        <div>
          <span className="eyebrow">Customer Profile</span>
          <h1>{customer.name}</h1>
          <p>{customer.email}{customer.phone ? ` · ${customer.phone}` : ''}</p>
        </div>
        <div className="profileHeroActions">
          <button type="button" onClick={() => setView('shop')}>Continue Shopping</button>
          <button type="button" className="profileLogoutBtn" onClick={onCustomerLogout}>Logout</button>
        </div>
      </section>
      {error && <strong className="formError">{error}</strong>}
      <section className="profileGrid">
        <div className="profilePanel">
          <h2>Order History</h2>
          {!profile.orders.length && <p>No pickup orders yet.</p>}
          {profile.orders.map((order) => (
            <article className="historyCard" key={order._id}>
              <div>
                <strong>Pickup Order</strong>
                <span className={`statusPill ${order.status}`}>{order.status}</span>
              </div>
              <p>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}</p>
              <p>{order.pickupDate} at {order.pickupTime} · {formatMoney(order.subtotal)}</p>
            </article>
          ))}
        </div>
        <div className="profilePanel">
          <h2>New Item Requests</h2>
          {!profile.requests.length && <p>No item requests yet.</p>}
          {profile.requests.map((request) => (
            <article className="historyCard" key={request._id}>
              <div>
                <strong>{request.itemName}</strong>
                <span className={`statusPill ${request.status}`}>{request.status}</span>
              </div>
              <p>{request.brand} {request.size} {request.category}</p>
              {request.adminNote && <p>Admin note: {request.adminNote}</p>}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

const ADMIN_NAV = [
  { id: 'orders', label: 'Orders' },
  { id: 'requests', label: 'Item requests' },
  { id: 'products', label: 'Inventory' }
];

function Admin({ token, setToken }) {
  const [login, setLogin] = useState({ email: 'admin@bitandbottle.com', password: 'admin12345' });
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [products, setProducts] = useState([]);
  const [loadError, setLoadError] = useState('');

  async function doLogin(event) {
    event.preventDefault();
    const data = await apiSend('/api/auth/login', 'POST', login);
    localStorage.setItem('adminToken', data.token);
    setToken(data.token);
  }

  useEffect(() => {
    if (!token) return;
    setLoadError('');
    Promise.all([
      apiSend('/api/orders', 'GET', undefined, token),
      apiSend('/api/requests', 'GET', undefined, token),
      apiSend('/api/products/admin/all', 'GET', undefined, token)
    ])
      .then(([orderData, requestData, productData]) => {
        setOrders(orderData);
        setRequests(requestData);
        setProducts(Array.isArray(productData) ? productData : []);
      })
      .catch((err) => {
        setLoadError(err.message || 'Could not load admin data. Try logging in again.');
        setOrders([]);
        setRequests([]);
        setProducts([]);
      });
  }, [token]);

  if (!token) {
    return (
      <main className="formPage">
        <form className="panelForm small" onSubmit={doLogin}>
          <Logo compact />
          <h1>Admin Login</h1>
          <input value={login.email} onChange={(event) => setLogin({ ...login, email: event.target.value })} />
          <input type="password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value })} />
          <button type="submit">Login</button>
          <p>Run seed first to create this admin account.</p>
        </form>
      </main>
    );
  }

  return (
    <main className="adminPage">
      <aside className="adminSide">
        <Logo compact />
        {ADMIN_NAV.map(({ id, label }) => (
          <button className={tab === id ? 'active' : ''} type="button" key={id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem('adminToken');
            setToken('');
          }}
        >
          Logout
        </button>
      </aside>
      <section className="adminContent">
        <h1>Admin Dashboard</h1>
        {loadError && <p className="adminLoadError">{loadError}</p>}
        {tab === 'orders' && <AdminOrders orders={orders} token={token} setOrders={setOrders} />}
        {tab === 'requests' && <AdminRequests requests={requests} token={token} setRequests={setRequests} />}
        {tab === 'products' && <AdminProducts products={products} token={token} setProducts={setProducts} />}
      </section>
    </main>
  );
}

function AdminOrders({ orders, token, setOrders }) {
  async function update(order, status) {
    const updated = await apiSend(`/api/orders/${order._id}/status`, 'PUT', { status }, token);
    setOrders((rows) => rows.map((row) => (row._id === updated._id ? updated : row)));
  }

  function nextOrderAction(order) {
    const actions = {
      pending: { status: 'confirmed', label: 'Confirm' },
      confirmed: { status: 'found', label: 'Found Item' },
      found: { status: 'ready', label: 'Ready for Pickup' },
      ready: { status: 'completed', label: 'Complete Order' }
    };

    return actions[order.status];
  }

  return (
    <div className="adminGrid">
      {orders.map((order) => {
        const action = nextOrderAction(order);
        return (
          <article className="adminCard" key={order._id}>
            <strong>{order.customerName}</strong>
            <p>{order.phone} · {order.email}</p>
            <p>{order.pickupDate} at {order.pickupTime}</p>
            <p>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}</p>
            <b>{formatMoney(order.subtotal)} · <span className={`statusPill ${order.status}`}>{order.status}</span></b>
            <div className="adminActionButtons">
              {action ? (
                <button type="button" onClick={() => update(order, action.status)}>
                  {action.label}
                </button>
              ) : (
                <span className="adminDoneText">{order.status === 'cancelled' ? 'Order cancelled' : 'Order completed'}</span>
              )}
              {!['completed', 'cancelled'].includes(order.status) && (
                <button type="button" className="dangerAdminBtn" onClick={() => update(order, 'cancelled')}>
                  Cancel
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function AdminRequests({ requests, token, setRequests }) {
  async function update(request, status) {
    const updated = await apiSend(`/api/requests/${request._id}`, 'PUT', { status }, token);
    setRequests((rows) => rows.map((row) => (row._id === updated._id ? updated : row)));
  }

  function requestActions(request) {
    if (request.status === 'new') {
      return [
        { status: 'reviewing', label: 'Accept' },
        { status: 'declined', label: 'Decline', danger: true }
      ];
    }
    if (request.status === 'reviewing') return [{ status: 'ordered', label: 'Order Placed' }];
    if (request.status === 'ordered') return [{ status: 'available', label: 'Arrived' }];
    return [];
  }

  return (
    <div className="adminGrid">
      {requests.map((request) => {
        const actions = requestActions(request);
        return (
          <article className="adminCard" key={request._id}>
            <strong>{request.itemName}</strong>
            <p>{request.brand} {request.size} · {request.category}</p>
            <p>{request.customerName} · {request.email}</p>
            <b><span className={`statusPill ${request.status}`}>{request.status}</span></b>
            <div className="adminActionButtons">
              {actions.length ? (
                actions.map((action) => (
                  <button
                    className={action.danger ? 'dangerAdminBtn' : ''}
                    key={action.status}
                    type="button"
                    onClick={() => update(request, action.status)}
                  >
                    {action.label}
                  </button>
                ))
              ) : (
                <span className="adminDoneText">{request.status === 'declined' ? 'Request declined' : 'Item arrived'}</span>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function AdminProducts({ products, token, setProducts }) {
  const emptyProduct = {
    name: '',
    brand: '',
    category: 'Spirits',
    subcategory: '',
    size: '750 ml',
    container: 'Bottle',
    abv: '',
    origin: '',
    price: '',
    stockQty: '',
    imageUrl: ''
  };
  const [draft, setDraft] = useState(emptyProduct);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');

  function stockStatus(product) {
    if (!product.isActive) return { label: 'Hidden', className: 'hidden' };
    if (Number(product.stockQty) <= 0) return { label: 'Out of Stock', className: 'out' };
    if (Number(product.stockQty) <= 10) return { label: 'Low Stock', className: 'low' };
    return { label: 'In Stock', className: 'in' };
  }

  function normalizeProduct(product) {
    return {
      ...product,
      price: Number(product.price) || 0,
      stockQty: Number(product.stockQty) || 0,
      abv: product.abv === '' ? undefined : Number(product.abv) || 0,
      isActive: product.isActive !== false
    };
  }

  async function createProduct(event) {
    event.preventDefault();
    const created = await apiSend('/api/products', 'POST', normalizeProduct(draft), token);
    setProducts((rows) => [created, ...rows]);
    setDraft(emptyProduct);
    setMessage('Product added to inventory.');
  }

  async function saveProduct(event) {
    event.preventDefault();
    const updated = await apiSend(`/api/products/${editing._id}`, 'PUT', normalizeProduct(editing), token);
    setProducts((rows) => rows.map((row) => (row._id === updated._id ? updated : row)));
    setEditing(null);
    setMessage('Product updated.');
  }

  async function deleteProduct(product) {
    if (!confirm(`Delete ${product.name} from the storefront?`)) return;
    await apiSend(`/api/products/${product._id}`, 'DELETE', undefined, token);
    setProducts((rows) => rows.filter((row) => row._id !== product._id));
    setMessage('Product removed from storefront.');
  }

  async function updateStockStatus(product, nextStatus) {
    const stockQty =
      nextStatus === 'out'
        ? 0
        : nextStatus === 'low'
          ? Math.min(Math.max(Number(product.stockQty) || 5, 1), 10)
          : Math.max(Number(product.stockQty) || 25, 25);

    const updated = await apiSend(`/api/products/${product._id}`, 'PUT', { stockQty, isActive: true }, token);
    setProducts((rows) => rows.map((row) => (row._id === updated._id ? updated : row)));
    setMessage(`${updated.name} is now ${stockStatus(updated).label}.`);
  }

  return (
    <div className="inventoryManager">
      <header className="inventoryListHeader">
        <h2>Product inventory</h2>
        <p>
          {products.length} SKU{products.length === 1 ? '' : 's'} in the catalog. Adjust stock, edit details, or remove items from the storefront.
        </p>
      </header>

      <div className="inventoryTable" id="admin-inventory-list">
        <div className="inventoryHead">
          <span>Product</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {products.length === 0 ? (
          <p className="inventoryEmpty">
            No products in this list yet. If you expected data, confirm the API is running and you ran <code>npm run seed</code>.
          </p>
        ) : (
          products.slice(0, 250).map((product) => {
            const status = stockStatus(product);
            return (
              <div className="inventoryRow" key={product._id}>
                <span>
                  <strong>{product.name}</strong>
                  <small>{product.brand} · {product.size}</small>
                </span>
                <span>{product.category} / {product.subcategory}</span>
                <span>{formatMoney(product.price)}</span>
                <span>{product.stockQty}</span>
                <select
                  className={`inventoryStatusSelect ${status.className}`}
                  value={status.className === 'hidden' ? 'out' : status.className}
                  onChange={(event) => updateStockStatus(product, event.target.value)}
                >
                  <option value="in">In Stock</option>
                  <option value="low">Low in Stock</option>
                  <option value="out">Out of Stock</option>
                </select>
                <span className="inventoryRowActions">
                  <button type="button" onClick={() => setEditing(product)}>Edit</button>
                  <button type="button" className="dangerAdminBtn" onClick={() => deleteProduct(product)}>Delete</button>
                </span>
              </div>
            );
          })
        )}
      </div>

      <form className="inventoryForm" onSubmit={editing ? saveProduct : createProduct}>
        <h2>{editing ? 'Update Product' : 'Add New Product'}</h2>
        <p className="inventoryFormHint">Use this form after reviewing the table above.</p>
        <InventoryFields product={editing || draft} setProduct={editing ? setEditing : setDraft} />
        <div className="inventoryActions">
          <button type="submit">{editing ? 'Save Product' : 'Add Product'}</button>
          {editing && (
            <button type="button" className="secondaryAdminBtn" onClick={() => setEditing(null)}>
              Cancel
            </button>
          )}
        </div>
        {message && <strong className="success">{message}</strong>}
      </form>
    </div>
  );
}

function InventoryFields({ product, setProduct }) {
  const fields = [
    ['name', 'Product name', 'text'],
    ['brand', 'Brand', 'text'],
    ['category', 'Category', 'text'],
    ['subcategory', 'Subcategory', 'text'],
    ['size', 'Size / Pack', 'text'],
    ['container', 'Container', 'text'],
    ['abv', 'ABV %', 'number'],
    ['origin', 'Country / Region', 'text'],
    ['price', 'Price USD', 'number'],
    ['stockQty', 'Stock Qty', 'number'],
    ['imageUrl', 'Image URL', 'url']
  ];

  return (
    <div className="inventoryFields">
      {fields.map(([key, label, type]) => (
        <label key={key}>
          <span>{label}</span>
          <input
            required={['name', 'category', 'subcategory', 'price', 'stockQty'].includes(key)}
            min={type === 'number' ? '0' : undefined}
            step={key === 'price' || key === 'abv' ? '0.01' : undefined}
            type={type}
            value={product[key] ?? ''}
            onChange={(event) => setProduct({ ...product, [key]: event.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

export default function App() {
  const [store, setStore] = useState({});
  const [categories, setCategories] = useState(fallbackCategories);
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState({ category: '', subcategory: '', sale: false, deal: false, staff: false });
  const [view, setView] = useState('home');
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('cart') || '[]'));
  const [token, setToken] = useState(() => localStorage.getItem('adminToken') || '');
  const [customer, setCustomer] = useState(() => JSON.parse(localStorage.getItem('customer') || 'null'));

  useEffect(() => {
    apiGet('/api/settings/store').then(setStore).catch(() => {});
    apiGet('/api/products/categories').then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (filter.category) params.set('category', filter.category);
    if (filter.subcategory) params.set('subcategory', filter.subcategory);
    if (filter.sale) params.set('sale', 'true');
    if (filter.deal) params.set('deal', 'true');
    if (filter.staff) params.set('staff', 'true');
    params.set('limit', '100');
    apiGet(`/api/products?${params}`).then((data) => setProducts(data.items || [])).catch(() => setProducts([]));
  }, [filter]);

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  function addToCart(product) {
    if (!customer) {
      alert('Please login or create an account before adding items to your cart.');
      setView('customerAuth');
      return;
    }

    setCart((items) => {
      const existing = items.find((item) => item._id === product._id);
      if (existing) {
        return items.map((item) => (item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [...items, { ...product, quantity: 1 }];
    });
    setCartOpen(true);
  }

  function search(q) {
    if (!q) {
      setFilter({ category: '', subcategory: '', sale: false, deal: false, staff: false });
      return;
    }
    apiGet(`/api/products?q=${encodeURIComponent(q)}&limit=100`).then((data) => {
      setProducts(data.items || []);
      setView('shop');
    });
  }

  return (
    <>
      <AgeGate />
      <Header
        store={store}
        categories={categories}
        cartCount={cartCount}
        onCart={() => setCartOpen(true)}
        onSearch={search}
        setView={setView}
        setFilter={setFilter}
        customer={customer}
        currentView={view}
        onCustomerLogout={() => {
          localStorage.removeItem('customerToken');
          localStorage.removeItem('customer');
          setCustomer(null);
        }}
      />
      {view === 'home' && <Home products={products} store={store} setFilter={setFilter} setView={setView} onAdd={addToCart} />}
      {view === 'shop' && <Shop products={products} filter={filter} setFilter={setFilter} categories={categories} onAdd={addToCart} />}
      {view === 'request' && <RequestItem customer={customer} setView={setView} />}
      {view === 'checkout' && <Checkout cart={cart} setCart={setCart} customer={customer} setView={setView} />}
      {view === 'aiPairing' && <AIPairing customer={customer} setView={setView} onAdd={addToCart} />}
      {view === 'customerAuth' && <CustomerAuth setCustomer={setCustomer} setView={setView} />}
      {view === 'profile' && (
        <CustomerProfile
          customer={customer}
          setView={setView}
          onCustomerLogout={() => {
            localStorage.removeItem('customerToken');
            localStorage.removeItem('customer');
            setCustomer(null);
            setView('home');
          }}
        />
      )}
      {view === 'admin' && <Admin token={token} setToken={setToken} />}
      <Footer store={store} />
      <CartDrawer open={cartOpen} cart={cart} setCart={setCart} onClose={() => setCartOpen(false)} setView={setView} />
    </>
  );
}
