import { useEffect, useMemo, useState } from "react";
import { ShoppingBag, Plus, Minus, X, Menu, Heart, Clock3, MapPin, Instagram, Facebook, ChevronRight } from "lucide-react";

type Product = { id: number; name: string; category: string; description: string; price: number; emoji: string; image?: string; tag?: string; stock?: number; isAvailable?: number };
type DonutTier = { pieces: number; price: number };
type CartLine = { product: Product; quantity: number; pieces?: number; unitPrice?: number };

const starterProducts: Product[] = [
  { id: 1, name: "Classic Hotdog Waffle", category: "Waffle Hotdogs", description: "A juicy hotdog wrapped in a golden, fluffy waffle.", price: 35, emoji: "🌭", image: "/products/hotdog-waffle.jpg", tag: "Best seller" },
  { id: 2, name: "Cheesy Waffle", category: "Cheese Waffles", description: "Warm waffle with a gooey, savory cheese center.", price: 30, emoji: "🧀", image: "/products/cheese-waffle.jpg" },
  { id: 3, name: "Hotdog & Cheese Waffle", category: "Waffle Hotdogs", description: "The best of both worlds: hotdog and melted cheese.", price: 45, emoji: "🧇", image: "/products/hotdog-cheese-waffle.jpg", tag: "Customer fave" },
  { id: 4, name: "Choco Mini Donuts", category: "Mini Donuts", description: "Bite-sized donuts finished with a chocolate glaze.", price: 50, emoji: "🍩", image: "/products/mini-donuts.jpg", tag: "Sweet pick" },
  { id: 5, name: "Sugar Mini Donuts", category: "Mini Donuts", description: "Soft little donuts dusted with sweet sugar.", price: 45, emoji: "🍩", image: "/products/mini-donuts.jpg" },
  { id: 6, name: "Assorted Mini Donuts", category: "Mini Donuts", description: "A colorful mix of our favorite mini donut toppings.", price: 65, emoji: "🍩", image: "/products/mini-donuts.jpg" },
  { id: 7, name: "Waffle Snack Box", category: "Combo Meals", description: "Two waffle bites and a mini donut treat to share.", price: 85, emoji: "🎁", tag: "Combo" },
  { id: 8, name: "Iced Choco", category: "Drinks", description: "A chilled chocolate drink to pair with your snacks.", price: 40, emoji: "🥤", image: "/products/drinks.jpg" }
];

const money = (amount: number) => `₱${amount.toFixed(2)}`;

// GCash payment details shown to customers at checkout.
// The QR image and number below were supplied by the business owner.
const GCASH = {
  accountName: "Waffly Bites",
  accountNumber: "09648725442",
  qrImage: "/gcash-qr.png",
};

// Piece-count pricing for Mini Donuts. Keep in sync with server/src/routes/public.ts.
const DONUT_TIERS: DonutTier[] = [
  { pieces: 100, price: 980 },
  { pieces: 75, price: 730 },
  { pieces: 50, price: 480 },
  { pieces: 25, price: 250 },
  { pieces: 12, price: 120 },
  { pieces: 8, price: 85 },
  { pieces: 6, price: 50 },
  { pieces: 3, price: 25 },
];

function isMiniDonut(product: Product) {
  return product.category === "Mini Donuts";
}

function cartLineKey(line: CartLine) {
  return `${line.product.id}-${line.pieces ?? 0}`;
}

function unitPrice(line: CartLine) {
  return line.unitPrice ?? line.product.price;
}

function gcashQrPayload(amount: number) {
  const digits = GCASH.accountNumber.replace(/\D/g, "");
  return `GCash payment to ${GCASH.accountName} | Account: ${digits} | Amount: PHP ${amount.toFixed(2)}`;
}

function GcashQr({ amount }: { amount: number }) {
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    if (GCASH.qrImage) return;
    const factory = (window as any).qrcode;
    if (!factory) return;
    try {
      const qr = factory(0, "M");
      qr.addData(gcashQrPayload(amount), "Byte");
      qr.make();
      setQrUrl(qr.createDataURL(4, 2));
    } catch {
      setQrUrl("");
    }
  }, [amount]);

  if (GCASH.qrImage) {
    return <img src={GCASH.qrImage} alt="GCash QR code" className="h-32 w-32 bg-white object-contain sm:h-40 sm:w-40" />;
  }
  if (!qrUrl) {
    return <div className="grid h-36 w-36 place-items-center bg-white text-center text-[10px] text-[#927c6b]">QR unavailable</div>;
  }
  return <img src={qrUrl} alt="GCash QR code" className="h-36 w-36 bg-white" />;
}

function Storefront() {
  const [products, setProducts] = useState<Product[]>(starterProducts);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [category, setCategory] = useState("All");
  const [cartOpen, setCartOpen] = useState(false);
  const [openTiersFor, setOpenTiersFor] = useState<number | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [orderConfirmation, setOrderConfirmation] = useState("");
  const [checkoutForm, setCheckoutForm] = useState({ customerName: "", phone: "", email: "", fulfillmentType: "pickup", deliveryType: "own", address: "", landmark: "", paymentMethod: "cod", gcashReference: "", notes: "" });
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch("/api/products").then(response => { if (!response.ok) throw new Error("Could not load menu"); return response.json(); })
      .then((rows: any[]) => setProducts(rows.map(p => ({ ...p, emoji: p.category === "Mini Donuts" ? "🍩" : p.category === "Drinks" ? "🥤" : p.category === "Cheese Waffles" ? "🧀" : "🧇" }))))
      .catch(() => setNotice("Showing the saved sample menu because the live menu could not be reached."));
  }, []);

  const filtered = useMemo(() => category === "All" ? products : products.filter(p => p.category === category), [category, products]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(products.map(p => p.category)))], [products]);
  const totalItems = cart.reduce((sum, line) => sum + line.quantity, 0);
  const total = cart.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0);

  function addToCart(product: Product, tier?: DonutTier) {
    const key = `${product.id}-${tier?.pieces ?? 0}`;
    setCart(current => {
      const found = current.find(line => cartLineKey(line) === key);
      return found
        ? current.map(line => cartLineKey(line) === key ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current, { product, quantity: 1, pieces: tier?.pieces, unitPrice: tier?.price }];
    });
    setNotice(`${tier ? `${tier.pieces} pcs of ` : ""}${product.name} added to your bag!`);
    if (tier) setOpenTiersFor(null);
    window.setTimeout(() => setNotice(""), 2200);
  }
  function changeQuantity(id: number, amount: number, pieces?: number) {
    const key = `${id}-${pieces ?? 0}`;
    setCart(current => current
      .map(line => cartLineKey(line) === key ? { ...line, quantity: line.quantity + amount } : line)
      .filter(line => line.quantity > 0));
  }
  async function copyGcashNumber() {
    const number = GCASH.accountNumber.replace(/\D/g, "");
    try {
      await navigator.clipboard.writeText(number);
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      setCopiedNumber(false);
    }
  }
  async function placeOrder(e: React.FormEvent) {
    e.preventDefault(); setSubmittingOrder(true); setCheckoutError(""); setOrderConfirmation("");
    const paymentMethod = checkoutForm.paymentMethod;
    try {
      const response = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        ...checkoutForm,
        email: checkoutForm.email || "",
        deliveryType: checkoutForm.fulfillmentType === "delivery" ? checkoutForm.deliveryType : null,
        items: cart.map(line => ({
          productId: line.product.id,
          quantity: line.quantity,
          pieces: line.pieces ?? null,
          unitPrice: unitPrice(line)
        }))
      }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Unable to place your order.");
      const gcashNote = paymentMethod === "gcash"
        ? ` Please pay ${money(Number(data.total))} to ${GCASH.accountName} (${GCASH.accountNumber}) using the QR code and enter your GCash reference number so we can verify it.`
        : "";
      setOrderConfirmation(`Your order ${data.orderNumber} has been received. Total: ${money(Number(data.total))}. Please keep your order number for reference.${gcashNote}`);
      setCart([]); setCheckoutOpen(false); setCheckoutForm({ customerName: "", phone: "", email: "", fulfillmentType: "pickup", deliveryType: "own", address: "", landmark: "", paymentMethod: "cod", gcashReference: "", notes: "" });
    } catch (error) { setCheckoutError(error instanceof Error ? error.message : "Unable to place your order."); }
    finally { setSubmittingOrder(false); }
  }

  return (
    <div className="min-h-screen bg-[#fffaf2] text-[#39291f]">
      <div className="bg-[#4a2e20] px-4 py-2 text-center text-xs font-semibold tracking-[.16em] text-[#ffe6c4]">FRESHLY MADE • LITTLE BITES, BIG SMILES</div>
      <header className="sticky top-0 z-30 border-b border-[#f0e4d5] bg-[#fffaf2]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <a href="#home" className="flex items-center gap-2.5">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f8c47e] text-2xl shadow-sm">🧇</span>
            <span><span className="block text-xl font-black leading-none tracking-tight">waffly <span className="text-[#d97732]">bites</span></span><span className="mt-1 block text-[9px] font-bold uppercase tracking-[.25em] text-[#967967]">snack happy</span></span>
          </a>
          <nav className="hidden items-center gap-8 text-sm font-semibold text-[#72594a] md:flex">
            <a className="hover:text-[#d97732]" href="#home">Home</a><a className="hover:text-[#d97732]" href="#menu">Our Menu</a><a className="hover:text-[#d97732]" href="#about">About Us</a><a className="hover:text-[#d97732]" href="#contact">Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            <a href="/admin/login" className="hidden rounded-full border border-[#e8d8c7] px-4 py-2 text-xs font-bold text-[#795d4b] hover:bg-[#fff0dd] sm:block">Admin Login</a>
            <button onClick={() => setCartOpen(true)} className="relative flex items-center gap-2 rounded-full bg-[#e9873e] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-[#d97732]"><ShoppingBag size={17}/> <span className="hidden sm:inline">My Bag</span><span className="grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[10px] font-black text-[#bd6428]">{totalItems}</span></button>
            <button className="ml-1 rounded-lg p-2 md:hidden" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu"><Menu/></button>
          </div>
        </div>
        {mobileMenu && <div className="grid gap-3 border-t border-[#f0e4d5] px-6 py-4 text-sm font-semibold md:hidden"><a href="#home" onClick={() => setMobileMenu(false)}>Home</a><a href="#menu" onClick={() => setMobileMenu(false)}>Our Menu</a><a href="#about" onClick={() => setMobileMenu(false)}>About Us</a><a href="#contact" onClick={() => setMobileMenu(false)}>Contact</a><button onClick={() => { setMobileMenu(false); setCartOpen(true); }} className="text-left text-[#d97732]">🛍️ My Bag ({totalItems})</button><a className="text-left text-[#d97732]" href="/admin/login">Admin Login</a></div>}
      </header>

      <main>
        <section id="home" className="relative overflow-hidden">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full bg-[#fce3bf] blur-3xl"/>
          <div className="absolute -bottom-28 left-0 h-72 w-72 rounded-full bg-[#f9ead5] blur-3xl"/>
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-5 py-14 md:grid-cols-[1.05fr_.95fr] md:py-20 lg:px-8">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#f0d8b8] bg-white/80 px-4 py-2 text-xs font-bold uppercase tracking-[.15em] text-[#b66b35]"><Heart size={13} fill="currentColor"/> Made to make you smile</span>
              <h1 className="mt-6 text-4xl font-black leading-[1.04] tracking-tight sm:text-5xl lg:text-7xl">A little bite of <span className="text-[#df813a]">happiness.</span></h1>
              <p className="mt-5 max-w-md text-base leading-7 text-[#826b5a]">Golden waffle hotdogs, cheesy bites, and mini donuts made for your happiest snack breaks.</p>
              <div className="mt-8 flex flex-wrap gap-3"><a href="#menu" className="rounded-full bg-[#e9873e] px-7 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-200 transition hover:-translate-y-1">Explore the menu <ChevronRight className="ml-1 inline" size={17}/></a><a href="#about" className="rounded-full border border-[#e7d5c2] bg-white px-7 py-3.5 text-sm font-bold text-[#72594a] hover:bg-[#fff1df]">Our story</a></div>
              <div className="mt-9 flex flex-wrap gap-5 text-xs font-semibold text-[#8e7664]"><span className="flex items-center gap-2"><Clock3 size={15} className="text-[#d97732]"/> Freshly prepared</span><span className="flex items-center gap-2"><Heart size={15} className="text-[#d97732]"/> Made with love</span></div>
            </div>
            <div className="relative mx-auto w-full max-w-lg">
              <div className="absolute inset-8 rotate-3 rounded-[3rem] bg-[#f5c98f]"/>
              <div className="relative grid grid-cols-2 gap-3 rounded-[2.5rem] border border-white/80 bg-[#f8e5ca] p-4 shadow-2xl shadow-[#8d5b2c]/15">
                <div className="col-span-2 flex min-h-48 flex-col justify-between rounded-[2rem] bg-[#f2bd76] p-5 sm:min-h-56"><span className="text-xs font-black uppercase tracking-[.2em] text-[#75472b]">Our signature snack</span><span className="self-end text-8xl drop-shadow-lg sm:text-9xl">🌭</span><span className="text-lg font-black text-[#563722]">Hotdog Waffle</span></div>
                <div className="rounded-[1.7rem] bg-[#fff8ed] p-4"><span className="text-5xl">🧀</span><p className="mt-3 text-sm font-extrabold">Cheesy goodness</p></div>
                <div className="rounded-[1.7rem] bg-[#f9d7d0] p-4"><span className="text-5xl">🍩</span><p className="mt-3 text-sm font-extrabold">Mini donut joy</p></div>
              </div>
              <span className="absolute -right-2 top-5 grid h-20 w-20 rotate-12 place-items-center rounded-full border-4 border-[#fffaf2] bg-[#e9873e] text-center text-xs font-black leading-tight text-white shadow-lg">YUMMY<br/>ALL DAY!</span>
            </div>
          </div>
        </section>

        <section id="menu" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div><span className="text-xs font-black uppercase tracking-[.22em] text-[#d97732]">Something yummy</span><h2 className="mt-2 text-4xl font-black tracking-tight">The snack menu<span className="text-[#e9873e]">.</span></h2><p className="mt-2 text-sm text-[#8a7462]">Find your new favorite little treat.</p></div>
            <span className="rounded-full bg-[#fff0dd] px-4 py-2 text-xs font-bold text-[#a96835]">Freshly made, just for you</span>
          </div>
          <div className="mt-8 flex gap-2 overflow-x-auto pb-2">{categories.map(c => <button key={c} onClick={() => setCategory(c)} className={`shrink-0 rounded-full px-5 py-2.5 text-xs font-extrabold transition ${category === c ? "bg-[#4a2e20] text-white shadow-md" : "border border-[#eadbc9] bg-white text-[#806957] hover:border-[#e9873e] hover:text-[#bd6428]"}`}>{c}</button>)}</div>
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map(p => <article key={p.id} className="group overflow-hidden rounded-[1.7rem] border border-[#f0e4d5] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl hover:shadow-[#9c6b3c]/10">
              <div className="relative grid h-44 place-items-center overflow-hidden bg-gradient-to-br from-[#fff0d9] to-[#f8d6aa]">{p.image ? <img src={p.image} alt={p.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105"/> : <span className="text-8xl transition duration-300 group-hover:scale-110">{p.emoji}</span>}{p.tag && <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#bd6428]">{p.tag}</span>}<span className="absolute bottom-3 right-3 rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold text-[#98765d]">{p.category}</span></div>
              <div className="p-5"><div className="flex items-start justify-between gap-2"><h3 className="font-extrabold leading-snug">{p.name}</h3><span className="shrink-0 text-sm font-black text-[#d97732]">{isMiniDonut(p) ? `From ${money(Math.min(...DONUT_TIERS.map(t => t.price)))}` : money(p.price)}</span></div><p className="mt-2 min-h-10 text-xs leading-5 text-[#927c6b]">{p.description}</p>{isMiniDonut(p) ? <div className="mt-4">
                <button onClick={() => setOpenTiersFor(openTiersFor === p.id ? null : p.id)} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#fff0dd] py-3 text-xs font-extrabold text-[#ad622d] transition hover:bg-[#e9873e] hover:text-white"><Plus size={15}/> Choose pieces</button>
                {openTiersFor === p.id && <div className="mt-3 rounded-2xl border border-[#f0d8b8] bg-[#fff7ed] p-3">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-[#b66b35]">Pick your pack</p>
                  <div className="grid grid-cols-2 gap-2">{DONUT_TIERS.map(t => <button key={t.pieces} onClick={() => addToCart(p, t)} className="flex items-center justify-between rounded-xl border border-[#eadbc9] bg-white px-2.5 py-2 text-[11px] font-bold text-[#795d4b] transition hover:border-[#e9873e] hover:bg-[#fff0dd]"><span>{t.pieces} pcs</span><span className="font-black text-[#d97732]">{money(t.price)}</span></button>)}</div>
                </div>}
              </div> : <button onClick={() => addToCart(p)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#fff0dd] py-3 text-xs font-extrabold text-[#ad622d] transition hover:bg-[#e9873e] hover:text-white"><Plus size={15}/> Add to bag</button>}</div>
            </article>)}
          </div>
          {filtered.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-sm text-[#927c6b]">No products are currently available in this category.</p>}
        </section>

        <section id="about" className="scroll-mt-24 bg-[#f7ead8]">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-14 md:grid-cols-2 lg:px-8">
            <div><span className="text-xs font-black uppercase tracking-[.22em] text-[#bd6b35]">The Waffly promise</span><h2 className="mt-3 text-4xl font-black leading-tight">Small snacks.<br/><span className="text-[#d97732]">Big happy moments.</span></h2><p className="mt-4 max-w-lg text-sm leading-7 text-[#806957]">Waffly Bites is all about turning ordinary snack breaks into something special. From savory waffle hotdogs to sweet mini donuts, every bite brings a little joy.</p><div className="mt-6 flex flex-wrap gap-3"><span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#806957]">♡ Made fresh</span><span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#806957]">♡ Snack-sized joy</span><span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#806957]">♡ For sharing</span></div></div>
            <div className="grid grid-cols-2 gap-3"><div className="grid min-h-44 place-items-center rounded-[2rem] bg-[#f4c98f] text-7xl">🧇</div><div className="mt-8 grid min-h-44 place-items-center rounded-[2rem] bg-[#f5d5cc] text-7xl">🍩</div><div className="-mt-8 grid min-h-44 place-items-center rounded-[2rem] bg-[#fffaf2] text-7xl">🌭</div><div className="grid min-h-44 place-items-center rounded-[2rem] bg-[#e8c8a6] text-7xl">🥤</div></div>
          </div>
        </section>
      </main>

      <footer id="contact" className="bg-[#4a2e20] text-[#fff1df]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-3 lg:px-8">
          <div><div className="flex items-center gap-2 text-xl font-black">🧇 waffly bites</div><p className="mt-3 max-w-xs text-sm leading-6 text-[#d7bda6]">Little bites, big smiles. Thanks for making us part of your snack time!</p></div>
          <div><h3 className="font-extrabold">Get in touch</h3><p className="mt-3 flex items-center gap-2 text-sm text-[#d7bda6]"><MapPin size={15}/> Add your store address here</p><p className="mt-2 text-sm text-[#d7bda6]">Add your contact number here</p><p className="mt-2 text-sm text-[#d7bda6]">Add your business hours here</p></div>
          <div><h3 className="font-extrabold">Follow our snack journey</h3><div className="mt-4 flex gap-3"><a href="#" aria-label="Instagram" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"><Instagram size={18}/></a><a href="#" aria-label="Facebook" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"><Facebook size={18}/></a></div><p className="mt-4 text-xs text-[#d7bda6]">Replace these with your business social links.</p></div>
        </div>
        <div className="border-t border-white/10 px-5 py-4 text-center text-[11px] text-[#c6a990]">© {new Date().getFullYear()} Waffly Bites. Made with love and a little extra sweetness.</div>
      </footer>

      {notice && <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#4a2e20] px-5 py-3 text-sm font-bold text-white shadow-xl">{notice}</div>}

      {cartOpen && <div className="fixed inset-0 z-50 flex justify-end bg-black/35" onClick={() => setCartOpen(false)}><aside onClick={e => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col bg-[#fffaf2] shadow-2xl"><div className="flex items-center justify-between border-b border-[#eadbc9] p-5"><div><h2 className="text-xl font-black">Your snack bag</h2><p className="text-xs text-[#927c6b]">{totalItems} item(s)</p></div><button onClick={() => setCartOpen(false)} className="rounded-full p-2 hover:bg-[#f5eadc]"><X/></button></div><div className="flex-1 space-y-4 overflow-y-auto p-5">{cart.length === 0 ? <div className="grid h-full place-content-center text-center"><span className="text-6xl">🛍️</span><p className="mt-4 font-extrabold">Your bag is waiting</p><p className="mt-1 text-sm text-[#927c6b]">Add a yummy snack from our menu.</p></div> : cart.map(line => <div key={cartLineKey(line)} className="flex items-center gap-3 rounded-2xl border border-[#f0e4d5] bg-white p-3"><span className="grid h-14 w-14 place-items-center rounded-xl bg-[#fff0dd] text-3xl">{line.product.emoji}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold">{line.product.name}</p>{line.pieces && <span className="mt-1 inline-block rounded-full bg-[#fff0dd] px-2 py-0.5 text-[10px] font-black text-[#a35d2e]">{line.pieces} pcs per pack</span>}<p className="mt-1 text-xs font-bold text-[#d97732]">{money(unitPrice(line))}{line.pieces ? " per pack" : " each"}</p><div className="mt-2 flex items-center gap-3"><button onClick={() => changeQuantity(line.product.id, -1, line.pieces)} className="rounded-full bg-[#fff0dd] p-1"><Minus size={13}/></button><span className="text-xs font-black">{line.quantity}</span><button onClick={() => changeQuantity(line.product.id, 1, line.pieces)} className="rounded-full bg-[#fff0dd] p-1"><Plus size={13}/></button></div></div><p className="text-sm font-black">{money(unitPrice(line) * line.quantity)}</p></div>)}</div><div className="border-t border-[#eadbc9] p-5"><div className="flex justify-between text-sm"><span className="text-[#806957]">Subtotal</span><strong>{money(total)}</strong></div>{orderConfirmation && <p className="mt-3 rounded-xl bg-green-50 p-3 text-xs leading-5 text-green-800">{orderConfirmation}</p>}{checkoutError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{checkoutError}</p>}{checkoutOpen && <form onSubmit={placeOrder} className="mt-4 max-h-[52vh] space-y-3 overflow-y-auto pr-1"><h3 className="font-black">Customer details</h3><input required minLength={2} value={checkoutForm.customerName} onChange={e => setCheckoutForm({...checkoutForm, customerName:e.target.value})} placeholder="Full name" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/><input required value={checkoutForm.phone} onChange={e => setCheckoutForm({...checkoutForm, phone:e.target.value})} placeholder="Contact number" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/><input type="email" value={checkoutForm.email} onChange={e => setCheckoutForm({...checkoutForm, email:e.target.value})} placeholder="Email address (optional)" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/><label className="block text-xs font-bold text-[#806957]">Order type<select value={checkoutForm.fulfillmentType} onChange={e => setCheckoutForm({...checkoutForm, fulfillmentType:e.target.value})} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"><option value="pickup">Store pickup</option><option value="delivery">Delivery</option></select></label>{checkoutForm.fulfillmentType === "delivery" && <><label className="block text-xs font-bold text-[#806957]">Delivery arrangement<select value={checkoutForm.deliveryType} onChange={e => setCheckoutForm({...checkoutForm, deliveryType:e.target.value})} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"><option value="own">Waffly Bites rider</option><option value="third_party">Third-party service</option></select></label><input required value={checkoutForm.address} onChange={e => setCheckoutForm({...checkoutForm, address:e.target.value})} placeholder="Complete delivery address" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/><input value={checkoutForm.landmark} onChange={e => setCheckoutForm({...checkoutForm, landmark:e.target.value})} placeholder="Landmark (optional)" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/></>}<label className="block text-xs font-bold text-[#806957]">Payment method<select value={checkoutForm.paymentMethod} onChange={e => setCheckoutForm({...checkoutForm, paymentMethod:e.target.value})} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"><option value="cod">Cash {checkoutForm.fulfillmentType === "delivery" ? "on delivery" : "on pickup"}</option><option value="gcash">GCash</option></select></label>{checkoutForm.paymentMethod === "gcash" && <div className="space-y-3 rounded-2xl border border-[#f0d8b8] bg-[#fff7ed] p-4">
  <div className="flex items-start gap-3">
    <div className="shrink-0 overflow-hidden rounded-xl border border-[#eadbc9] bg-white p-1 shadow-sm"><GcashQr amount={total} /></div>
    <div className="min-w-0">
      <p className="text-[10px] font-black uppercase tracking-widest text-[#b66b35]">Pay with GCash</p>
      <p className="mt-1 text-sm font-extrabold">{GCASH.accountName}</p>
      <p className="text-sm font-bold text-[#4a2e20]">{GCASH.accountNumber}</p>
      <button type="button" onClick={copyGcashNumber} className="mt-2 rounded-full border border-[#e8d8c7] bg-white px-3 py-1.5 text-[11px] font-bold text-[#795d4b] hover:bg-[#fff0dd]">{copiedNumber ? "Copied!" : "Copy number"}</button>
    </div>
  </div>
  <p className="text-xs font-bold text-[#7a5b45]">Amount to send: <span className="text-[#d97732]">{money(total)}</span></p>
  <ol className="list-decimal space-y-1 pl-5 text-[11px] leading-4 text-[#806957]">
    <li>Open GCash and scan the QR code, or send money to the number above.</li>
    <li>Send exactly {money(total)} to {GCASH.accountName}.</li>
    <li>Enter the GCash reference number below so we can verify your payment.</li>
  </ol>
  <label className="block text-xs font-bold text-[#806957]">GCash reference number
    <input required value={checkoutForm.gcashReference} onChange={e => setCheckoutForm({...checkoutForm, gcashReference:e.target.value})} placeholder="e.g. 1234 5678 9012" className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/>
  </label>
</div>}<textarea value={checkoutForm.notes} onChange={e => setCheckoutForm({...checkoutForm, notes:e.target.value})} placeholder="Order notes (optional)" className="w-full rounded-xl border border-[#eadbc9] bg-white px-3 py-3 text-sm"/><p className="text-[10px] leading-4 text-[#927c6b]">GCash payments are verified manually by our team. This checkout does not charge your GCash account automatically.</p><button disabled={submittingOrder} className="w-full rounded-full bg-[#4a2e20] py-3.5 text-sm font-extrabold text-white disabled:opacity-50">{submittingOrder ? "Submitting order…" : `Place order · ${money(total)}`}</button></form>}{!checkoutOpen && <button disabled={!cart.length} onClick={() => { setCheckoutOpen(true); setCheckoutError(""); }} className="mt-4 w-full rounded-full bg-[#e9873e] py-3.5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-40">Continue to checkout · {money(total)}</button>}</div></aside></div>}

    </div>
  );
}

type AdminCategory = { id: number; name: string; slug: string };
type AdminProduct = {
  id: number; name: string; description?: string | null; price: number;
  imageUrl?: string | null; stock: number; isAvailable: number | boolean;
  isActive: number | boolean; badge?: string | null; categoryId: number; category: string;
};
type ProductForm = {
  name: string; categoryId: string; description: string; price: string;
  stock: string; imageUrl: string; badge: string; isAvailable: boolean; isActive: boolean;
};
const emptyProductForm = (categoryId = ""): ProductForm => ({
  name: "", categoryId, description: "", price: "", stock: "0",
  imageUrl: "", badge: "", isAvailable: true, isActive: true
});

type AdminOrder = {
  id: number; orderNumber: string; customerName: string; phone: string; email?: string | null;
  fulfillmentType: string; deliveryType?: string | null; paymentMethod: string; paymentStatus: string;
  orderStatus: string; total: number; createdAt: string;
};
type OrderDetail = AdminOrder & {
  deliveryAddress?: string | null; landmark?: string | null; paymentReference?: string | null;
  subtotal: number; deliveryFee: number; customerNotes?: string | null;
  items: { productName: string; unitPrice: number; quantity: number; lineTotal: number }[];
};
const adminMoney = (n: number) => `₱${Number(n || 0).toFixed(2)}`;
const statusLabel = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());

function AdminPortal() {
  const [token, setToken] = useState(() => localStorage.getItem("waffly-admin-token") || "");
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<"dashboard" | "products" | "profile">(() => {
    const path = window.location.pathname;
    return path === "/admin/profile" ? "profile" : path === "/admin/products" ? "products" : "dashboard";
  });
  const [adminMenu, setAdminMenu] = useState(false);
  const [profile, setProfile] = useState<{ id: number; email: string; createdAt?: string } | null>(null);
  const [profileForm, setProfileForm] = useState({ email: "", currentPassword: "", newPassword: "", confirmPassword: "" });
  const [profileSaving, setProfileSaving] = useState(false);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [dashboard, setDashboard] = useState({ totalOrders: 0, todaySales: 0, pendingOrders: 0, activeProducts: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("all");
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState<ProductForm>(emptyProductForm());
  const [productSaving, setProductSaving] = useState(false);

  async function api(path: string, options: RequestInit = {}) {
    const response = await fetch(`/api/admin${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) logout();
      throw new Error(data.message || "Unable to complete the request.");
    }
    return data;
  }
  function logout() {
    localStorage.removeItem("waffly-admin-token");
    setToken(""); setOrders([]); setSelected(null); setProfile(null);
    setProducts([]); setEditingProduct(null); setShowProductForm(false); setAdminMenu(false);
    window.history.replaceState({}, "", "/admin/login");
  }
  function goTo(next: "dashboard" | "products" | "profile") {
    setView(next); setError(""); setSuccess(""); setSelected(null); setAdminMenu(false);
    window.history.pushState({}, "", next === "profile" ? "/admin/profile" : next === "products" ? "/admin/products" : "/admin/dashboard");
  }
  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      setView(path === "/admin/profile" ? "profile" : path === "/admin/products" ? "products" : "dashboard");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  async function loadProfile() {
    setLoading(true); setError("");
    try {
      const data = await api("/profile");
      setProfile(data);
      setEmail(data.email);
      setProfileForm(current => ({ ...current, email: data.email }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your profile.");
    } finally { setLoading(false); }
  }
  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); setError(""); setSuccess("");
    if (profileForm.newPassword !== profileForm.confirmPassword) {
      setError("New passwords do not match."); return;
    }
    const payload: { currentPassword: string; email?: string; newPassword?: string } = {
      currentPassword: profileForm.currentPassword
    };
    if (profileForm.email.trim() && profileForm.email.trim() !== profile?.email) {
      payload.email = profileForm.email.trim();
    }
    if (profileForm.newPassword) payload.newPassword = profileForm.newPassword;
    if (!payload.email && !payload.newPassword) {
      setError("Enter a new email or a new password."); return;
    }
    setProfileSaving(true);
    try {
      const data = await api("/profile", { method: "PATCH", body: JSON.stringify(payload) });
      setSuccess(data.message || "Profile updated.");
      setEmail(data.email || profileForm.email);
      setProfile(current => current ? { ...current, email: data.email } : current);
      setProfileForm(current => ({ ...current, currentPassword: "", newPassword: "", confirmPassword: "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your profile.");
    } finally { setProfileSaving(false); }
  }
  useEffect(() => { if (token && view === "profile") loadProfile(); }, [token, view]);

  async function loadProducts() {
    setLoading(true); setError("");
    try {
      const [list, cats] = await Promise.all([api("/products"), api("/categories")]);
      setProducts(list); setCategories(cats);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load products."); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (token && view === "products") loadProducts(); }, [token, view]);

  function startAddProduct() {
    setEditingProduct(null);
    setProductForm(emptyProductForm(categories[0] ? String(categories[0].id) : ""));
    setShowProductForm(true); setError(""); setSuccess("");
  }
  function startEditProduct(product: AdminProduct) {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      categoryId: String(product.categoryId),
      description: product.description || "",
      price: String(product.price),
      stock: String(product.stock),
      imageUrl: product.imageUrl || "",
      badge: product.badge || "",
      isAvailable: Boolean(product.isAvailable),
      isActive: Boolean(product.isActive)
    });
    setShowProductForm(true); setError(""); setSuccess("");
  }
  async function saveProduct(e: React.FormEvent) {
    e.preventDefault(); setError(""); setSuccess("");
    if (!productForm.name.trim() || !productForm.categoryId || Number(productForm.price) <= 0 || Number(productForm.stock) < 0) {
      setError("Name, category, a positive price and a valid stock count are required."); return;
    }
    setProductSaving(true);
    try {
      const imageUrl = productForm.imageUrl.trim();
      const badge = productForm.badge.trim();
      const payload = {
        name: productForm.name.trim(),
        categoryId: Number(productForm.categoryId),
        description: productForm.description.trim(),
        price: Number(productForm.price),
        stock: Number(productForm.stock),
        imageUrl: editingProduct ? (imageUrl || null) : imageUrl,
        badge: editingProduct ? (badge || null) : badge,
        isAvailable: productForm.isAvailable,
        isActive: productForm.isActive
      };
      if (editingProduct) {
        await api(`/products/${editingProduct.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setSuccess(`${payload.name} updated.`);
      } else {
        await api("/products", { method: "POST", body: JSON.stringify(payload) });
        setSuccess(`${payload.name} added to the menu.`);
      }
      setShowProductForm(false); setEditingProduct(null);
      await loadProducts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the product.");
    } finally { setProductSaving(false); }
  }
  async function toggleProductActive(product: AdminProduct) {
    setError(""); setSuccess("");
    try {
      await api(`/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !product.isActive }) });
      setSuccess(`${product.name} ${product.isActive ? "archived" : "restored"}.`);
      await loadProducts();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update the product."); }
  }
  async function restockProduct(product: AdminProduct) {
    const raw = window.prompt(`How many pieces to add to ${product.name}?`, "10");
    if (raw === null) return;
    const amount = Number(raw);
    if (!Number.isInteger(amount) || amount <= 0) {
      setError("Enter a positive whole number to restock."); return;
    }
    setError(""); setSuccess("");
    try {
      await api(`/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ stock: Number(product.stock) + amount }) });
      setSuccess(`Added ${amount} to ${product.name}. New stock: ${Number(product.stock) + amount}.`);
      await loadProducts();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not restock the product."); }
  }

  async function loadDashboard() {
    setLoading(true); setError("");
    try {
      const [summary, list] = await Promise.all([api("/dashboard"), api("/orders")]);
      setDashboard(summary); setOrders(list);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load admin data."); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (token) loadDashboard(); }, [token]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || (response.status === 429
          ? "Too many login attempts. Please wait a few minutes and try again."
          : "Login failed. Please try again."));
      }
      localStorage.setItem("waffly-admin-token", data.token);
      setToken(data.token); setPassword(""); setView("dashboard");
      if (data.admin?.email) setEmail(data.admin.email);
      window.history.pushState({}, "", "/admin/dashboard");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to sign in."); }
    finally { setLoading(false); }
  }
  async function openOrder(order: AdminOrder) {
    setError(""); setSelected(null); setLoading(true);
    try { setSelected(await api(`/orders/${order.id}`)); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load order details."); }
    finally { setLoading(false); }
  }
  async function updateStatus(order: OrderDetail, orderStatus: string) {
    setError(""); setSuccess("");
    try {
      await api(`/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ orderStatus }) });
      setSuccess(`Order ${order.orderNumber} updated.`);
      const fresh = await api(`/orders/${order.id}`); setSelected(fresh); await loadDashboard();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update order."); }
  }
  async function updatePayment(order: OrderDetail, paymentStatus: string) {
    setError(""); setSuccess("");
    try {
      await api(`/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ orderStatus: order.orderStatus, paymentStatus }) });
      setSuccess(`Payment status for ${order.orderNumber} updated.`);
      const fresh = await api(`/orders/${order.id}`); setSelected(fresh); await loadDashboard();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update payment status."); }
  }

  function renderProducts() {
    const inputClass = "mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-3 py-2.5 text-sm outline-none focus:border-[#e9873e]";
    const emojiFor = (category: string) => category === "Mini Donuts" ? "🍩" : category === "Drinks" ? "🥤" : category === "Cheese Waffles" ? "🧀" : "🧇";
    return <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-[.2em] text-[#bd6b35]">Catalog</p><h1 className="mt-1 text-3xl font-black">Products</h1><p className="mt-1 text-sm text-[#927c6b]">Add new items, edit prices and stock, or archive and restore products.</p></div>
        <div className="flex gap-2">
          <button onClick={loadProducts} className="rounded-full border border-[#eadbc9] bg-white px-4 py-2 text-xs font-bold">↻ Refresh</button>
          <button onClick={startAddProduct} className="rounded-full bg-[#e9873e] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#d97732]">+ Add product</button>
        </div>
      </div>
      {error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{success && <p className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-800">{success}</p>}

      {showProductForm && <form onSubmit={saveProduct} className="mt-5 grid gap-4 rounded-2xl border border-[#eadbc9] bg-white p-5 sm:grid-cols-2">
        <h2 className="text-lg font-black sm:col-span-2">{editingProduct ? `Edit ${editingProduct.name}` : "Add a new product"}</h2>
        <label className="block text-xs font-bold text-[#806957]">Product name
          <input required value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} className={inputClass} placeholder="e.g. Choco Mini Donuts" />
        </label>
        <label className="block text-xs font-bold text-[#806957]">Category
          <select required value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value })} className={inputClass}>
            <option value="">Select a category</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-bold text-[#806957]">Price (₱)
          <input required type="number" min="0.01" step="0.01" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} className={inputClass} placeholder="49.00" />
        </label>
        <label className="block text-xs font-bold text-[#806957]">Stock quantity
          <input required type="number" min="0" step="1" value={productForm.stock} onChange={e => setProductForm({ ...productForm, stock: e.target.value })} className={inputClass} />
        </label>
        <label className="block text-xs font-bold text-[#806957] sm:col-span-2">Description
          <textarea rows={2} value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} className={inputClass} placeholder="A short description for the menu" />
        </label>
        <label className="block text-xs font-bold text-[#806957]">Image URL
          <input type="url" value={productForm.imageUrl} onChange={e => setProductForm({ ...productForm, imageUrl: e.target.value })} className={inputClass} placeholder="/products/hotdog-waffle.jpg" />
        </label>
        <label className="block text-xs font-bold text-[#806957]">Badge
          <input value={productForm.badge} onChange={e => setProductForm({ ...productForm, badge: e.target.value })} className={inputClass} placeholder="Best seller" />
        </label>
        <label className="flex items-center gap-2 text-xs font-bold text-[#806957]"><input type="checkbox" checked={productForm.isAvailable} onChange={e => setProductForm({ ...productForm, isAvailable: e.target.checked })} className="h-4 w-4 accent-[#e9873e]" /> Available to order</label>
        <label className="flex items-center gap-2 text-xs font-bold text-[#806957]"><input type="checkbox" checked={productForm.isActive} onChange={e => setProductForm({ ...productForm, isActive: e.target.checked })} className="h-4 w-4 accent-[#e9873e]" /> Active (visible in catalog)</label>
        <div className="flex gap-2 sm:col-span-2">
          <button disabled={productSaving} className="rounded-xl bg-[#4a2e20] px-5 py-3 text-sm font-extrabold text-white disabled:opacity-60">{productSaving ? "Saving…" : editingProduct ? "Save changes" : "Add product"}</button>
          <button type="button" onClick={() => { setShowProductForm(false); setEditingProduct(null); }} className="rounded-xl border border-[#eadbc9] px-5 py-3 text-sm font-bold">Cancel</button>
        </div>
      </form>}

      <div className="mt-5 overflow-hidden rounded-2xl border border-[#efdfcc] bg-white">
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#fff3e3] text-xs text-[#806957]"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody>{products.map(p => <tr key={p.id} className="border-t border-[#f3e9dd]">
            <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#fff0dd] text-xl">{p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-cover" /> : emojiFor(p.category)}</span><div><p className="font-bold">{p.name}</p>{p.badge && <span className="text-[10px] font-bold text-[#b66b35]">{p.badge}</span>}</div></div></td>
            <td className="px-4 py-3">{p.category}</td>
            <td className="px-4 py-3 font-bold">{adminMoney(Number(p.price))}</td>
            <td className="px-4 py-3">{p.stock}</td>
            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${p.isActive ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"}`}>{p.isActive ? "Active" : "Archived"}</span> <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${p.isAvailable ? "bg-blue-100 text-blue-800" : "bg-red-100 text-red-700"}`}>{p.isAvailable ? "Available" : "Unavailable"}</span></td>
            <td className="px-4 py-3 text-right"><div className="flex justify-end gap-2"><button onClick={() => startEditProduct(p)} className="rounded-full border border-[#eadbc9] px-3 py-1.5 text-xs font-bold hover:bg-[#fff0dd]">Edit</button><button onClick={() => restockProduct(p)} className="rounded-full bg-[#fff0dd] px-3 py-1.5 text-xs font-bold text-[#a35d2e] hover:bg-[#ffe0b8]">Restock</button><button onClick={() => toggleProductActive(p)} className="rounded-full border border-[#eadbc9] px-3 py-1.5 text-xs font-bold hover:bg-[#fff0dd]">{p.isActive ? "Archive" : "Restore"}</button></div></td>
          </tr>)}</tbody>
        </table></div>
        {!products.length && <div className="p-10 text-center text-sm text-[#927c6b]">{loading ? "Loading products…" : "No products found."}</div>}
      </div>
    </div>;
  }

  function renderProfile() {
    return <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-black uppercase tracking-[.2em] text-[#bd6b35]">Your account</p><h1 className="mt-1 text-3xl font-black">Admin profile</h1><p className="mt-1 text-sm text-[#927c6b]">View your account details and change your login email or password.</p></div>
        <button onClick={loadProfile} className="rounded-full border border-[#eadbc9] bg-white px-4 py-2 text-xs font-bold">↻ Refresh</button>
      </div>
      {error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{success && <p className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-800">{success}</p>}
      <div className="mt-7 rounded-2xl border border-[#efdfcc] bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#f8c47e] text-2xl">🧇</div>
          <div className="min-w-0"><p className="text-[11px] font-black uppercase tracking-widest text-[#bd6b35]">Signed in as</p><p className="truncate text-lg font-black">{profile?.email || email}</p><p className="mt-0.5 text-xs text-[#927c6b]">Administrator · {profile?.createdAt ? `Joined ${new Date(profile.createdAt).toLocaleDateString()}` : `Account #${profile?.id ?? "—"}`}</p></div>
        </div>
      </div>
      <form onSubmit={saveProfile} className="mt-5 space-y-4 rounded-2xl border border-[#efdfcc] bg-white p-6">
        <h2 className="text-lg font-black">Change login details</h2>
        <label className="block text-xs font-bold text-[#806957]">New email
          <input type="email" value={profileForm.email} onChange={e => setProfileForm({ ...profileForm, email: e.target.value })} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="you@example.com" />
        </label>
        <label className="block text-xs font-bold text-[#806957]">Current password <span className="text-red-600">*</span>
          <input required type="password" value={profileForm.currentPassword} onChange={e => setProfileForm({ ...profileForm, currentPassword: e.target.value })} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="Required to save any change" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-bold text-[#806957]">New password
            <input type="password" minLength={12} value={profileForm.newPassword} onChange={e => setProfileForm({ ...profileForm, newPassword: e.target.value })} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="At least 12 characters" />
          </label>
          <label className="block text-xs font-bold text-[#806957]">Confirm new password
            <input type="password" minLength={12} value={profileForm.confirmPassword} onChange={e => setProfileForm({ ...profileForm, confirmPassword: e.target.value })} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="Repeat new password" />
          </label>
        </div>
        <p className="text-[11px] leading-4 text-[#927c6b]">Your current password is required for every change. Leave the new password fields blank to keep your password.</p>
        <button disabled={profileSaving || loading} className="w-full rounded-xl bg-[#4a2e20] px-4 py-3.5 text-sm font-extrabold text-white hover:bg-[#65432e] disabled:opacity-60">{profileSaving ? "Saving…" : "Save changes"}</button>
      </form>
    </div>;
  }

  if (!token) return <div className="min-h-screen bg-[#fffaf2] px-4 py-10 text-[#39291f]">
    <div className="mx-auto max-w-md rounded-[2rem] border border-[#f0e4d5] bg-white p-7 shadow-xl sm:p-9">
      <a href="/" className="text-sm font-bold text-[#b66b35]">← Back to Waffly Bites</a>
      <div className="mt-7 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#f8c47e] text-4xl">🧇</div><h1 className="mt-4 text-3xl font-black">waffly <span className="text-[#d97732]">bites</span></h1><p className="mt-1 text-xs font-bold uppercase tracking-[.2em] text-[#967967]">Admin Portal</p></div>
      <h2 className="mt-8 text-xl font-black">Welcome back!</h2><p className="mt-1 text-sm text-[#927c6b]">Sign in to manage your store and customer orders.</p>
      <form onSubmit={login} className="mt-6 space-y-4">
        <label className="block text-xs font-bold text-[#806957]">Email address<input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="admin@example.com" /></label>
        <label className="block text-xs font-bold text-[#806957]">Password<input type="password" required value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-4 py-3 text-sm outline-none focus:border-[#e9873e]" placeholder="Enter your password" /></label>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={loading} className="w-full rounded-xl bg-[#4a2e20] px-4 py-3.5 text-sm font-extrabold text-white hover:bg-[#65432e] disabled:opacity-60">{loading ? "Signing in…" : "Sign in to Admin"}</button>
      </form>
      <p className="mt-5 text-center text-xs text-[#a18b7a]">Authorized store administrators only.</p>
    </div>
  </div>;

  const visibleOrders = filter === "all"
    ? orders.filter(o => o.orderStatus !== "cancelled")
    : orders.filter(o => o.orderStatus === filter);
  return <div className="min-h-screen bg-[#fffaf2] text-[#39291f]">
    <header className="sticky top-0 z-20 border-b border-[#efdfcc] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <a href="/" className="text-lg font-black sm:text-xl">🧇 waffly <span className="text-[#d97732]">bites</span> <span className="ml-1 text-[10px] font-bold uppercase tracking-widest text-[#9a806c] sm:text-xs">Admin</span></a>
        <div className="hidden items-center gap-2 sm:flex">
          <button onClick={() => goTo("dashboard")} className={`rounded-full px-3 py-2 text-xs font-bold ${view === "dashboard" ? "bg-[#4a2e20] text-white" : "border border-[#eadbc9] bg-white text-[#806957] hover:bg-[#fff0dd]"}`}>Dashboard</button>
          <button onClick={() => goTo("products")} className={`rounded-full px-3 py-2 text-xs font-bold ${view === "products" ? "bg-[#4a2e20] text-white" : "border border-[#eadbc9] bg-white text-[#806957] hover:bg-[#fff0dd]"}`}>Products</button>
          <button onClick={() => goTo("profile")} className={`rounded-full px-3 py-2 text-xs font-bold ${view === "profile" ? "bg-[#4a2e20] text-white" : "border border-[#eadbc9] bg-white text-[#806957] hover:bg-[#fff0dd]"}`}>Profile</button>
          <span className="hidden text-xs font-semibold text-[#806957] lg:block">{email}</span>
          <button onClick={logout} className="rounded-full border border-[#eadbc9] px-4 py-2 text-xs font-bold hover:bg-[#fff0dd]">Log out</button>
        </div>
        <button onClick={() => setAdminMenu(!adminMenu)} className="rounded-lg p-2 sm:hidden" aria-label="Toggle admin menu" aria-expanded={adminMenu}><Menu/></button>
      </div>
      {adminMenu && <div className="border-t border-[#efdfcc] bg-white px-4 py-3 sm:hidden">
        <p className="truncate text-[11px] font-bold text-[#927c6b]">{email}</p>
        <div className="mt-2 grid gap-1.5">
          {([["dashboard","📊 Dashboard"],["products","🧇 Products"],["profile","👤 Profile"]] as const).map(([key, label]) => <button key={key} onClick={() => { goTo(key); setAdminMenu(false); }} className={`rounded-xl px-4 py-3 text-left text-sm font-bold ${view === key ? "bg-[#4a2e20] text-white" : "bg-[#fff7ed] text-[#795d4b]"}`}>{label}</button>)}
          <button onClick={() => { logout(); setAdminMenu(false); }} className="rounded-xl border border-[#eadbc9] px-4 py-3 text-left text-sm font-bold text-[#795d4b]">🚪 Log out</button>
        </div>
      </div>}
    </header>
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {view === "profile" ? renderProfile() : view === "products" ? renderProducts() : <>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.2em] text-[#bd6b35]">Store management</p><h1 className="mt-1 text-3xl font-black">Dashboard</h1><p className="mt-1 text-sm text-[#927c6b]">View sales activity and manage customer orders.</p></div><button onClick={loadDashboard} className="rounded-full border border-[#eadbc9] bg-white px-4 py-2 text-xs font-bold">↻ Refresh</button></div>
      {error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{success && <p className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-800">{success}</p>}
      <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[{label:"Total orders",value:dashboard.totalOrders},{label:"Today's sales",value:adminMoney(Number(dashboard.todaySales))},{label:"Pending orders",value:dashboard.pendingOrders},{label:"Active products",value:dashboard.activeProducts}].map(item => <div key={item.label} className="rounded-2xl border border-[#efdfcc] bg-white p-5"><p className="text-xs font-bold text-[#927c6b]">{item.label}</p><p className="mt-2 text-2xl font-black">{item.value}</p>{item.label === "Total orders" && <p className="mt-1 text-[10px] text-[#927c6b]">excludes cancelled</p>}</div>)}</div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black">Customer Orders</h2><p className="mt-1 text-xs text-[#927c6b]">Showing {visibleOrders.length} order(s). Cancelled orders are hidden unless you filter for them.</p></div><select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border border-[#eadbc9] bg-white px-3 py-2 text-sm"><option value="all">All active orders</option>{["pending","confirmed","preparing","ready","out_for_delivery","completed","cancelled"].map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select></div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-[#efdfcc] bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#fff3e3] text-xs text-[#806957]"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Total</th></tr></thead><tbody>{visibleOrders.map(order => <tr key={order.id} onClick={() => openOrder(order)} className="cursor-pointer border-t border-[#f3e9dd] hover:bg-[#fffaf2]"><td className="px-4 py-4 font-bold text-[#b66b35]">{order.orderNumber}</td><td className="px-4 py-4 font-semibold">{order.customerName}</td><td className="px-4 py-4">{order.phone}</td><td className="px-4 py-4">{statusLabel(order.fulfillmentType)}</td><td className="px-4 py-4">{order.paymentMethod.toUpperCase()}<span className="block text-[10px] text-[#927c6b]">{statusLabel(order.paymentStatus)}</span></td><td className="px-4 py-4"><span className="rounded-full bg-[#fff0dd] px-3 py-1 text-[11px] font-bold text-[#a35d2e]">{statusLabel(order.orderStatus)}</span></td><td className="px-4 py-4 text-right font-black">{adminMoney(Number(order.total))}</td></tr>)}</tbody></table></div>{!visibleOrders.length && <div className="p-10 text-center"><div className="text-4xl">🧾</div><p className="mt-3 font-bold">{loading ? "Loading orders…" : "No orders found yet"}</p><p className="mt-1 text-xs text-[#927c6b]">New customer orders will appear here after checkout is connected.</p></div>}</div>
      </>}
    </main>
    {selected && <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={() => setSelected(null)}><section onClick={e => e.stopPropagation()} className="h-full w-full max-w-xl overflow-y-auto bg-[#fffaf2] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between"><div><p className="text-xs font-black uppercase tracking-widest text-[#bd6b35]">Order details</p><h2 className="mt-1 text-2xl font-black">{selected.orderNumber}</h2><p className="mt-1 text-xs text-[#927c6b]">{new Date(selected.createdAt).toLocaleString()}</p></div><button onClick={() => setSelected(null)} className="rounded-full bg-white px-3 py-2 text-sm font-bold">✕</button></div>
      <div className="mt-6 rounded-2xl border border-[#efdfcc] bg-white p-5"><h3 className="font-black">Customer information</h3><dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 text-sm"><div><dt className="text-[11px] text-[#927c6b]">Full name</dt><dd className="mt-1 font-bold">{selected.customerName}</dd></div><div><dt className="text-[11px] text-[#927c6b]">Phone number</dt><dd className="mt-1 font-bold">{selected.phone}</dd></div><div className="col-span-2"><dt className="text-[11px] text-[#927c6b]">Email</dt><dd className="mt-1 font-semibold">{selected.email || "Not provided"}</dd></div><div className="col-span-2"><dt className="text-[11px] text-[#927c6b]">Fulfillment</dt><dd className="mt-1 font-semibold">{statusLabel(selected.fulfillmentType)}{selected.deliveryType ? ` · ${statusLabel(selected.deliveryType)} rider` : ""}</dd></div><div className="col-span-2"><dt className="text-[11px] text-[#927c6b]">Delivery address</dt><dd className="mt-1 font-semibold">{selected.deliveryAddress || "Store pickup"}</dd></div>{selected.landmark && <div className="col-span-2"><dt className="text-[11px] text-[#927c6b]">Landmark</dt><dd className="mt-1 font-semibold">{selected.landmark}</dd></div>}</dl></div>
      <div className="mt-4 rounded-2xl border border-[#efdfcc] bg-white p-5"><h3 className="font-black">Items ordered</h3><div className="mt-3 space-y-3">{selected.items.map((item, i) => <div key={i} className="flex justify-between gap-3 text-sm"><div><p className="font-bold">{item.productName}</p><p className="text-xs text-[#927c6b]">{item.quantity} × {adminMoney(Number(item.unitPrice))}</p></div><p className="font-bold">{adminMoney(Number(item.lineTotal))}</p></div>)}</div><div className="mt-4 space-y-2 border-t border-dashed border-[#eadbc9] pt-3 text-sm"><div className="flex justify-between"><span>Subtotal</span><b>{adminMoney(Number(selected.subtotal))}</b></div><div className="flex justify-between"><span>Delivery fee</span><b>{adminMoney(Number(selected.deliveryFee))}</b></div><div className="flex justify-between text-base"><span className="font-black">Total</span><b className="text-[#d97732]">{adminMoney(Number(selected.total))}</b></div></div></div>
      <div className="mt-4 rounded-2xl border border-[#efdfcc] bg-white p-5"><h3 className="font-black">Payment details</h3><p className="mt-2 text-sm">Method: <b>{selected.paymentMethod.toUpperCase()}</b></p><p className="mt-1 text-sm">Payment status: <b>{statusLabel(selected.paymentStatus)}</b></p><select value={selected.paymentStatus} onChange={e => updatePayment(selected, e.target.value)} className="mt-3 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-3 py-3 text-sm">{["pending","pending_verification","paid","failed","refunded"].map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>{selected.paymentReference && <p className="mt-2 text-sm">GCash reference: <b>{selected.paymentReference}</b></p>}{selected.customerNotes && <p className="mt-3 rounded-xl bg-[#fff7ed] p-3 text-sm">Customer note: {selected.customerNotes}</p>}</div>
      <div className="mt-4 rounded-2xl border border-[#efdfcc] bg-white p-5"><h3 className="font-black">Update order status</h3><select value={selected.orderStatus} onChange={e => updateStatus(selected, e.target.value)} className="mt-3 w-full rounded-xl border border-[#eadbc9] bg-[#fffaf2] px-3 py-3 text-sm">{["pending","confirmed","preparing","ready","out_for_delivery","completed","cancelled"].map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><p className="mt-2 text-[11px] text-[#927c6b]">Changes are saved to the order in the database.</p></div>
    </section></div>}
  </div>;
}

export default function App() {
  return window.location.pathname.startsWith("/admin") ? <AdminPortal /> : <Storefront />;
}
