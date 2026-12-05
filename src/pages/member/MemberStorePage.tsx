import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Loader2,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '../../context/AuthContext';
import type { MemberOutletContext } from './MemberLayout';
import type { StoreItem, StoreOrder, StoreOrderPaymentMethod } from '../../types/schema';
import { formatCurrency } from '../../utils/tenant';
import { resolveStoreItemImage } from '../../utils/storeImages';
import { calculateCartSubtotal } from '../../utils/storeNutrition';
import {
  Badge,
  Dialog,
  Drawer,
  GlassCard,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

export function MemberStorePage() {
  const { tenant } = useAuth();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    storeCategories,
    storeItems,
    storeOrders,
    cart,
    addToCart,
    setCartQty,
    clearCart,
    placeStoreOrder,
    cancelStoreOrder,
  } = useOutletContext<MemberOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const gymHasUpi = Boolean(tenant?.gymUpiVpa && tenant.gymUpiVpa.includes('@'));

  const [activeTab, setActiveTab] = useState<'shop' | 'orders'>('shop');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailItem, setDetailItem] = useState<StoreItem | null>(null);

  // Cart & Checkout Drawer
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<StoreOrderPaymentMethod>(
    gymHasUpi ? 'direct_upi' : 'pay_at_desk',
  );
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [upiDeepLinks, setUpiDeepLinks] = useState<{ gpay: string; phonepe: string } | null>(null);
  const [utrReference, setUtrReference] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<StoreOrder | null>(null);

  const activeCategories = useMemo(
    () =>
      [...storeCategories]
        .filter((c) => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [storeCategories],
  );

  // Deep-link category filter from Nutrition Supplement Stack (?category=whey-protein)
  useEffect(() => {
    const slug = searchParams.get('category');
    if (!slug) return;
    const match = activeCategories.find(
      (c) => c.slug === slug || c.id === slug || c.name.toLowerCase().includes(slug.toLowerCase()),
    );
    if (match) {
      setSelectedCategory(match.id);
      setActiveTab('shop');
      searchParams.delete('category');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, activeCategories]);

  const activeItems = useMemo(
    () => storeItems.filter((item) => item.isActive),
    [storeItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return `${item.name} ${item.brand ?? ''} ${item.categoryName} ${item.variantLabel ?? ''} ${item.description ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeItems, selectedCategory, searchQuery]);

  const featuredItem = useMemo(
    () => activeItems.find((i) => i.isFeatured && i.stockQty > 0) ?? activeItems[0] ?? null,
    [activeItems],
  );

  const resolvedCartLines = useMemo(() => {
    return cart
      .map((entry) => {
        const item = storeItems.find((i) => i.id === entry.itemId);
        if (!item) return null;
        return {
          item,
          quantity: entry.quantity,
          subtotal: item.priceInr * entry.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, storeItems]);

  const cartItemCount = useMemo(
    () => resolvedCartLines.reduce((sum, l) => sum + l.quantity, 0),
    [resolvedCartLines],
  );

  const cartTotal = useMemo(
    () =>
      calculateCartSubtotal(
        resolvedCartLines.map((l) => ({
          itemId: l.item.id,
          name: l.item.name,
          unitPriceInr: l.item.priceInr,
          qty: l.quantity,
        })),
      ),
    [resolvedCartLines],
  );

  // Generate Club Direct UPI QR dynamically when cart drawer opens & direct_upi selected
  useEffect(() => {
    if (!cartOpen || paymentMethod !== 'direct_upi' || !gymHasUpi || cartTotal <= 0 || !tenant?.gymUpiVpa) {
      setUpiQrUrl(null);
      setUpiDeepLinks(null);
      return;
    }
    const payeeName = (tenant.gymPayeeName || tenant.name || 'Fixia Gym Store').slice(0, 60);
    const params = new URLSearchParams({
      pa: tenant.gymUpiVpa,
      pn: payeeName,
      am: cartTotal.toFixed(2),
      cu: 'INR',
      tn: `Gym Store Order (${cartItemCount} items)`,
    });
    const qs = params.toString();
    const upiLink = `upi://pay?${qs}`;
    setUpiDeepLinks({
      gpay: `tez://upi/pay?${qs}`,
      phonepe: `phonepe://pay?${qs}`,
    });
    let cancelled = false;
    void QRCode.toDataURL(upiLink, { width: 240, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setUpiQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [cartOpen, paymentMethod, gymHasUpi, cartTotal, cartItemCount, tenant?.gymUpiVpa, tenant?.gymPayeeName, tenant?.name]);

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (paymentMethod === 'direct_upi' && !/^\d{12}$/.test(utrReference.trim())) {
      setCheckoutError('Please enter your exact 12-digit numeric UPI UTR reference.');
      return;
    }
    setPlacingOrder(true);
    try {
      const order = await placeStoreOrder({
        paymentMethod,
        utrReference: paymentMethod === 'direct_upi' ? utrReference.trim() : undefined,
        notes: orderNotes.trim() || undefined,
      });
      setPlacedOrder(order);
      setUtrReference('');
      setOrderNotes('');
      pushToast({
        tone: 'success',
        title: `Order ${order.orderCode} placed`,
        detail:
          paymentMethod === 'direct_upi'
            ? 'Direct UPI UTR sent to front desk for verification & pickup.'
            : 'Reserved! Show your order code and pay at the front desk.',
      });
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to place store order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const sortedOrders = useMemo(
    () =>
      [...storeOrders].sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
    [storeOrders],
  );

  const getQtyInCart = (itemId: string) =>
    cart.find((c) => c.itemId === itemId)?.quantity ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tenant?.name ? `${tenant.name} Market` : 'Club Store'}
        title="Gym Store & Supplements"
        description="Authentic whey protein, creatine, hydration, lifting gear & club apparel — pay via Direct UPI or at the front desk."
        actions={
          <button
            type="button"
            onClick={() => {
              setPlacedOrder(null);
              setCheckoutError(null);
              setCartOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm shadow-[#82CB15]/25 whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Bag ({cartItemCount})</span>
            {cartTotal > 0 && (
              <span className="font-mono tabular-nums">· {formatCurrency(cartTotal, currency)}</span>
            )}
          </button>
        }
      />

      {/* Shop vs My Orders Switcher */}
      <div
        role="tablist"
        aria-label="Gym Store views"
        className="grid grid-cols-2 gap-1 glass-chrome rounded-2xl p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'shop'}
          onClick={() => setActiveTab('shop')}
          className={[
            'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all',
            activeTab === 'shop'
              ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
              : 'text-[#525E56] dark:text-[#9AA39C]',
          ].join(' ')}
        >
          <Store className="h-3.5 w-3.5" aria-hidden="true" />
          Browse Store ({activeItems.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          onClick={() => setActiveTab('orders')}
          className={[
            'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all',
            activeTab === 'orders'
              ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
              : 'text-[#525E56] dark:text-[#9AA39C]',
          ].join(' ')}
        >
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          My Orders ({sortedOrders.length})
        </button>
      </div>

      {activeTab === 'shop' && (
        <div className="space-y-4">
          {/* Featured Club Drop Banner */}
          {featuredItem && selectedCategory === 'all' && !searchQuery && (
            <GlassCard strong glow padding="none" className="overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-center">
                <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto sm:h-full bg-[#080B0A] overflow-hidden">
                  <img
                    src={resolveStoreItemImage(featuredItem.imageUrl, featuredItem.imagePreset)}
                    alt={featuredItem.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[#82CB15]" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                      Featured Club Pick · {featuredItem.categoryName}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold tracking-tight">
                    {featuredItem.name}
                  </h2>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] line-clamp-2">
                    {featuredItem.description}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                        {formatCurrency(featuredItem.priceInr, currency)}
                      </span>
                      {featuredItem.mrpInr && featuredItem.mrpInr > featuredItem.priceInr && (
                        <span className="text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                          {formatCurrency(featuredItem.mrpInr, currency)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(featuredItem.id, 1);
                        pushToast({ tone: 'success', title: `Added ${featuredItem.name} to bag` });
                      }}
                      className="h-9 px-4 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add to Bag
                    </button>
                  </div>
                </div>
              </div>
            </GlassCard>
          )}

          {/* Category Filter Chips + Search */}
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search whey, creatine, shaker, grips, apparel..."
                aria-label="Search store items"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl solid-surface text-sm placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={[
                  'h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors',
                  selectedCategory === 'all'
                    ? 'bg-[#82CB15] text-[#0A0C10]'
                    : 'solid-surface text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                All Items ({activeItems.length})
              </button>
              {activeCategories.map((cat) => {
                const count = activeItems.filter((i) => i.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={[
                      'h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors',
                      selectedCategory === cat.id
                        ? 'bg-[#82CB15] text-[#0A0C10]'
                        : 'solid-surface text-[#525E56] dark:text-[#9AA39C]',
                    ].join(' ')}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid — Uniform 4:3 Dark-Studio Cards */}
          {filteredItems.length === 0 ? (
            <SolidPanel padding="lg" className="text-center space-y-2 py-10">
              <Store className="h-8 w-8 text-[#82CB15] mx-auto" />
              <p className="text-sm font-bold">
                {activeItems.length === 0 ? 'Gym Store coming soon' : 'No matching items found'}
              </p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-md mx-auto">
                {activeItems.length === 0
                  ? 'Your gym owner has not published store items yet. Check back soon for proteins, supplements, and gear.'
                  : 'Try selecting another category or clearing your search query.'}
              </p>
            </SolidPanel>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => {
                const inCart = getQtyInCart(item.id);
                const outOfStock = item.stockQty <= 0;
                const lowStock = item.stockQty > 0 && item.stockQty <= item.lowStockThreshold;
                const savingsPct =
                  item.mrpInr && item.mrpInr > item.priceInr
                    ? Math.round(((item.mrpInr - item.priceInr) / item.mrpInr) * 100)
                    : 0;

                return (
                  <SolidPanel
                    key={item.id}
                    padding="none"
                    className="overflow-hidden flex flex-col justify-between group"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="block w-full text-left cursor-pointer"
                      >
                        <div className="aspect-[4/3] bg-[#080B0A] overflow-hidden relative">
                          <img
                            src={resolveStoreItemImage(item.imageUrl, item.imagePreset)}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <span className="rounded-lg bg-[#080B0A]/85 backdrop-blur-md border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-[#F5F7F5]">
                              {item.categoryName}
                            </span>
                            {savingsPct > 0 && (
                              <span className="rounded-lg bg-[#82CB15] px-2 py-0.5 text-[10px] font-bold text-[#0A0C10]">
                                {savingsPct}% OFF
                              </span>
                            )}
                          </div>
                          {outOfStock && (
                            <div className="absolute inset-0 bg-[#080B0A]/70 flex items-center justify-center">
                              <span className="rounded-lg bg-rose-500/90 px-3 py-1 text-xs font-bold text-white">
                                Out of Stock
                              </span>
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {item.brand && (
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                                {item.brand}
                              </p>
                            )}
                            <h3 className="text-sm font-bold leading-snug line-clamp-2">
                              {item.name}
                            </h3>
                          </div>
                        </div>

                        {item.variantLabel && (
                          <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                            {item.variantLabel}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                            <span className="text-base font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                              {formatCurrency(item.priceInr, currency)}
                            </span>
                            {item.mrpInr && item.mrpInr > item.priceInr && (
                              <span className="text-[11px] line-through text-[#525E56] dark:text-[#9AA39C]">
                                {formatCurrency(item.mrpInr, currency)}
                              </span>
                            )}
                          </div>
                          {lowStock && (
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              Only {item.stockQty} left
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 pt-1">
                      {inCart > 0 ? (
                        <div className="h-10 rounded-xl bg-[#82CB15]/15 border border-[#82CB15]/40 flex items-center justify-between px-2">
                          <button
                            type="button"
                            onClick={() => addToCart(item.id, -1)}
                            aria-label="Decrease quantity"
                            className="h-7 w-7 rounded-lg bg-[#0A0C10]/10 dark:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-mono font-bold tabular-nums">
                            {inCart} in Bag
                          </span>
                          <button
                            type="button"
                            disabled={inCart >= item.stockQty}
                            onClick={() => addToCart(item.id, 1)}
                            aria-label="Increase quantity"
                            className="h-7 w-7 rounded-lg bg-[#82CB15] text-[#0A0C10] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => {
                            addToCart(item.id, 1);
                            pushToast({ tone: 'success', title: `Added ${item.name}` });
                          }}
                          className="w-full h-10 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] hover:opacity-90 disabled:opacity-40 text-white dark:text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                          {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                        </button>
                      )}
                    </div>
                  </SolidPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Orders Tab */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          {sortedOrders.length === 0 ? (
            <SolidPanel padding="lg" className="text-center space-y-2 py-10">
              <Package className="h-8 w-8 text-[#82CB15] mx-auto" />
              <p className="text-sm font-bold">No store orders yet</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Browse whey protein, creatine, shakes, and gear to place your first club pickup order.
              </p>
            </SolidPanel>
          ) : (
            sortedOrders.map((order) => (
              <SolidPanel key={order.id} padding="md" className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                        {order.orderCode}
                      </span>
                      <Badge
                        tone={
                          order.fulfillmentStatus === 'completed'
                            ? 'lime'
                            : order.fulfillmentStatus === 'cancelled'
                              ? 'danger'
                              : order.fulfillmentStatus === 'ready_for_pickup'
                                ? 'lime'
                                : 'warning'
                        }
                      >
                        {order.fulfillmentStatus.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      {order.paymentMethod === 'direct_upi' ? 'Direct UPI' : 'Pay at Front Desk'} ·{' '}
                      Payment: {order.paymentStatus.replace(/_/g, ' ')}
                      {order.utrReference ? ` · UTR ${order.utrReference}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-base font-extrabold tabular-nums">
                    {formatCurrency(order.subtotalInr, currency)}
                  </span>
                </div>

                <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-3 space-y-1.5 text-xs">
                  {order.items.map((line, idx) => (
                    <div key={`${line.itemId}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate">
                        {line.qty}× {line.name}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatCurrency(line.unitPriceInr * line.qty, currency)}
                      </span>
                    </div>
                  ))}
                </div>

                {order.fulfillmentStatus === 'placed' && order.paymentStatus !== 'paid' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        void cancelStoreOrder(order.id);
                        pushToast({ tone: 'info', title: `Cancelled ${order.orderCode}` });
                      }}
                      className="h-8 px-3 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  </div>
                )}
              </SolidPanel>
            ))
          )}
        </div>
      )}

      {/* Product Detail Dialog */}
      <Dialog
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.name || 'Product Details'}
        subtitle={detailItem ? `${detailItem.brand || ''} · ${detailItem.categoryName}` : undefined}
      >
        {detailItem && (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#080B0A]">
              <img
                src={resolveStoreItemImage(detailItem.imageUrl, detailItem.imagePreset)}
                alt={detailItem.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-xl font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                  {formatCurrency(detailItem.priceInr, currency)}
                </span>
                {detailItem.mrpInr && detailItem.mrpInr > detailItem.priceInr && (
                  <span className="text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                    {formatCurrency(detailItem.mrpInr, currency)}
                  </span>
                )}
              </div>
              <Badge tone={detailItem.stockQty > 0 ? 'lime' : 'danger'}>
                {detailItem.stockQty > 0 ? `${detailItem.stockQty} in stock` : 'Out of Stock'}
              </Badge>
            </div>
            {detailItem.variantLabel && (
              <p className="text-xs font-semibold">Variant: {detailItem.variantLabel}</p>
            )}
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
              {detailItem.description}
            </p>
            {detailItem.nutritionHighlight && (
              <div className="rounded-xl bg-[#82CB15]/10 border border-[#82CB15]/25 px-3 py-2 text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
                {detailItem.nutritionHighlight}
              </div>
            )}
            <button
              type="button"
              disabled={detailItem.stockQty <= 0}
              onClick={() => {
                addToCart(detailItem.id, 1);
                setDetailItem(null);
                setCartOpen(true);
              }}
              className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-40 text-[#0A0C10] text-sm font-bold cursor-pointer"
            >
              Add to Bag &amp; View Cart
            </button>
          </div>
        )}
      </Dialog>

      {/* Slide-Over In-App Cart & Dual Checkout Drawer */}
      <Drawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title="Gym Store Bag"
        subtitle={
          placedOrder
            ? `Order ${placedOrder.orderCode} Confirmed`
            : `${cartItemCount} item${cartItemCount === 1 ? '' : 's'} · Pickup at club front desk`
        }
      >
        {placedOrder ? (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-[#82CB15] mx-auto" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                Pickup Code
              </p>
              <p className="font-mono text-2xl font-extrabold mt-1">{placedOrder.orderCode}</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-2 leading-relaxed">
                {placedOrder.paymentMethod === 'direct_upi'
                  ? 'Your Direct UPI UTR has been submitted. Front desk will verify and hand over your items.'
                  : 'Items reserved! Show this order code at the gym front desk to pay and collect.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                setActiveTab('orders');
              }}
              className="w-full h-11 rounded-xl bg-[#82CB15] text-[#0A0C10] text-sm font-bold cursor-pointer"
            >
              Track in My Orders
            </button>
          </div>
        ) : resolvedCartLines.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <ShoppingBag className="h-8 w-8 text-[#82CB15] mx-auto" />
            <p className="text-sm font-bold">Your bag is empty</p>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Add whey protein, creatine, or training accessories to check out.
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCheckoutSubmit(e)} className="space-y-4">
            <div className="space-y-2.5">
              {resolvedCartLines.map(({ item, quantity, subtotal }) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-black/8 dark:border-white/10 p-2.5 flex items-center gap-3"
                >
                  <img
                    src={resolveStoreItemImage(item.imageUrl, item.imagePreset)}
                    alt={item.name}
                    className="h-12 w-14 rounded-lg object-cover bg-[#080B0A] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{item.name}</p>
                    <p className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                      {formatCurrency(subtotal, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCartQty(item.id, quantity - 1)}
                      className="h-7 w-7 rounded-lg border border-black/10 dark:border-white/12 inline-flex items-center justify-center cursor-pointer"
                    >
                      {quantity === 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                    </button>
                    <span className="w-6 text-center text-xs font-mono font-bold">{quantity}</span>
                    <button
                      type="button"
                      disabled={quantity >= item.stockQty}
                      onClick={() => setCartQty(item.id, quantity + 1)}
                      className="h-7 w-7 rounded-lg bg-[#82CB15] text-[#0A0C10] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.05] p-3 flex items-center justify-between">
              <span className="text-xs font-bold">Total Payable</span>
              <span className="text-lg font-mono font-extrabold text-[#4D7C0F] dark:text-[#82CB15] tabular-nums">
                {formatCurrency(cartTotal, currency)}
              </span>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <p className="text-xs font-bold">Choose Payment Method</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!gymHasUpi}
                  onClick={() => setPaymentMethod('direct_upi')}
                  className={[
                    'h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40',
                    paymentMethod === 'direct_upi'
                      ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                      : 'border-black/10 dark:border-white/12',
                  ].join(' ')}
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  Direct UPI
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('pay_at_desk')}
                  className={[
                    'h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer',
                    paymentMethod === 'pay_at_desk'
                      ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                      : 'border-black/10 dark:border-white/12',
                  ].join(' ')}
                >
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                  Pay at Desk
                </button>
              </div>
              {!gymHasUpi && (
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                  Club UPI ID is not configured yet — reserve now and pay at the front desk.
                </p>
              )}
            </div>

            {paymentMethod === 'direct_upi' && gymHasUpi && (
              <div className="rounded-2xl border border-black/10 dark:border-white/12 p-3 space-y-3">
                {upiQrUrl && (
                  <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3">
                    <img src={upiQrUrl} alt="Club Store UPI QR" className="h-32 w-32" />
                    <div className="flex items-center gap-2 text-xs font-mono text-zinc-900">
                      <span>{tenant?.gymUpiVpa}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (tenant?.gymUpiVpa) {
                            void navigator.clipboard.writeText(tenant.gymUpiVpa);
                            pushToast({ tone: 'info', title: 'Club UPI copied' });
                          }
                        }}
                        className="text-[#4D7C0F] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                    </div>
                  </div>
                )}
                {upiDeepLinks && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <a
                      href={upiDeepLinks.gpay}
                      className="h-9 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
                    >
                      Google Pay
                    </a>
                    <a
                      href={upiDeepLinks.phonepe}
                      className="h-9 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
                    >
                      PhonePe
                    </a>
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold">12-Digit UTR Number</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    required
                    value={utrReference}
                    onChange={(e) => setUtrReference(e.target.value.replace(/\D/g, ''))}
                    placeholder="432198765432"
                    className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Pickup Note (Optional)</label>
              <input
                type="text"
                maxLength={140}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="e.g. Will collect after evening workout"
                className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
              />
            </div>

            {checkoutError && (
              <p className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {checkoutError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={clearCart}
                className="h-11 px-3 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold cursor-pointer"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={placingOrder}
                className="flex-1 h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {placingOrder ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : paymentMethod === 'direct_upi' ? (
                  'Submit UPI Order'
                ) : (
                  'Reserve & Pay at Desk'
                )}
              </button>
            </div>
          </form>
        )}
      </Drawer>
    </div>
  );
}
