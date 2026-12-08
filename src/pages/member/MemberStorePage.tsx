import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Loader2,
  Minus,
  Package,
  Plus,
  QrCode,
  RefreshCw,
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
import { formatCurrency, hasProFeatureAccess, resolveRolePermissions } from '../../utils/tenant';
import { resolveStoreItemImage } from '../../utils/storeImages';
import {
  buildSupplementRefillReminders,
  calculateCartSubtotal,
} from '../../utils/storeNutrition';
import {
  Badge,
  Dialog,
  Drawer,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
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
    rolePermissions: contextPermissions,
    addToCart,
    setCartQty,
    clearCart,
    placeStoreOrder,
    cancelStoreOrder,
  } = useOutletContext<MemberOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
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
  useEffect(() => {
    if (gymHasUpi) {
      setPaymentMethod('direct_upi');
    }
  }, [gymHasUpi]);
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

  const refillReminders = useMemo(
    () => buildSupplementRefillReminders(storeOrders, storeItems, new Date()),
    [storeOrders, storeItems],
  );

  const handleQuickReorder = (item: StoreItem) => {
    addToCart(item.id, 1);
    setPlacedOrder(null);
    setCheckoutError(null);
    setCartOpen(true);
    pushToast({
      tone: 'success',
      title: `Refill ready: ${item.name}`,
      detail: 'Added to bag for 1-tap UPI or Pay at Desk checkout.',
    });
  };

  const getQtyInCart = (itemId: string) =>
    cart.find((c) => c.itemId === itemId)?.quantity ?? 0;

  if (!rolePermissions.member.canBrowseStore) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={tenant?.name ? `${tenant.name} Pro Shop` : 'Club Store'}
          title="Gym Store"
          description="Club supplement and apparel browsing is managed by your gym owner."
        />
        <SolidPanel padding="lg" className="text-center space-y-2">
          <p className="text-sm font-bold">Store Browsing Disabled by Club</p>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
            Ask your gym reception desk to purchase supplements, shakes, or merchandise directly.
          </p>
        </SolidPanel>
      </div>
    );
  }

  if (!hasProFeatureAccess(tenant, 'posStore')) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={tenant?.name ? `${tenant.name} Pro Shop` : 'Club Store'}
          title="Gym Store"
          description="Authentic club-stocked protein, creatine, hydration, lifting gear & apparel."
        />
        <ProFeatureGateCard
          feature="posStore"
          canUpgrade={false}
          currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Apple-Inspired Liquid Glass Storefront Header */}
      <PageHeader
        eyebrow={tenant?.name ? `${tenant.name} Pro Shop` : 'Club Store'}
        title="Gym Store"
        description="Authentic club-stocked protein, creatine, hydration, lifting gear & apparel — instant front-desk pickup."
        actions={
          <button
            type="button"
            onClick={() => {
              setPlacedOrder(null);
              setCheckoutError(null);
              setCartOpen(true);
            }}
            className="h-11 px-4 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-[#82CB15]/25 transition-transform active:scale-[0.98] whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Bag ({cartItemCount})</span>
            {cartTotal > 0 && (
              <span className="font-mono tabular-nums border-l border-[#0A0C10]/20 pl-2">
                {formatCurrency(cartTotal, currency)}
              </span>
            )}
          </button>
        }
      />

      {/* Floating Frosted Chrome Storefront Bar: Tabs + Search */}
      <div className="glass-chrome rounded-3xl p-2 sm:p-2.5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div
            role="tablist"
            aria-label="Gym Store views"
            className="grid grid-cols-2 gap-1 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] p-1 sm:w-72 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'shop'}
              onClick={() => setActiveTab('shop')}
              className={[
                'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200',
                activeTab === 'shop'
                  ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
              ].join(' ')}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Collection ({activeItems.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={[
                'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200',
                activeTab === 'orders'
                  ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
              ].join(' ')}
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              Orders ({sortedOrders.length})
            </button>
          </div>

          {activeTab === 'shop' && (
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search whey isolate, creatine, shaker, grips, apparel..."
                aria-label="Search store items"
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-transparent focus:border-[#82CB15]/50 text-sm placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none transition-colors"
              />
            </div>
          )}
        </div>

        {/* Frosted Category Navigation Rail */}
        {activeTab === 'shop' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 px-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={[
                'h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all duration-200',
                selectedCategory === 'all'
                  ? 'bg-[#0A0C10] dark:bg-[#F5F7F5] text-[#F5F7F5] dark:text-[#0A0C10] shadow-xs'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]',
              ].join(' ')}
            >
              All ({activeItems.length})
            </button>
            {activeCategories.map((cat) => {
              const count = activeItems.filter((i) => i.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={[
                    'h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all duration-200',
                    selectedCategory === cat.id
                      ? 'bg-[#0A0C10] dark:bg-[#F5F7F5] text-[#F5F7F5] dark:text-[#0A0C10] shadow-xs'
                      : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]',
                  ].join(' ')}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {activeTab === 'shop' && (
        <div className="space-y-6">
          {/* Supplement Auto-Refill Reminders & 1-Tap Reorder Strip */}
          {refillReminders.length > 0 && selectedCategory === 'all' && !searchQuery && (
            <section
              aria-label="Supplement refill reminders"
              className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 border-[#82CB15]/30"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-[#82CB15]" aria-hidden="true" />
                  <h2 className="font-display text-sm sm:text-base font-bold">
                    Smart Supplement Refills
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                  Based on your club purchase cycle
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {refillReminders.slice(0, 2).map((refill) => (
                  <div
                    key={`${refill.orderId}_${refill.item.id}`}
                    className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.04] border border-black/8 dark:border-white/10 p-3 flex items-center gap-3"
                  >
                    <img
                      src={resolveStoreItemImage(refill.item.imageUrl, refill.item.imagePreset)}
                      alt={refill.item.name}
                      loading="lazy"
                      decoding="async"
                      width={56}
                      height={56}
                      className="h-14 w-14 rounded-xl object-cover bg-[#080B0A] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          tone={
                            refill.status === 'due_now'
                              ? 'danger'
                              : refill.status === 'approaching'
                                ? 'warning'
                                : 'lime'
                          }
                        >
                          {refill.status === 'due_now'
                            ? 'Refill Due Now'
                            : refill.status === 'approaching'
                              ? `~${refill.daysUntilEmpty}d supply left`
                              : `Bought ${refill.daysSincePurchase}d ago`}
                        </Badge>
                      </div>
                      <p className="text-xs sm:text-sm font-bold truncate mt-1">
                        {refill.item.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#82CB15]">
                        {formatCurrency(refill.item.priceInr, currency)} · In stock at desk
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickReorder(refill.item)}
                      data-testid="refill-1tap-reorder-btn"
                      className="h-10 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-sm shadow-[#82CB15]/20"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reorder
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Editorial Liquid Glass Featured Spotlight */}
          {featuredItem && selectedCategory === 'all' && !searchQuery && (
            <section
              aria-label="Featured store item"
              className="glass-card rounded-3xl overflow-hidden relative group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#82CB15]/14 blur-3xl"
              />
              <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
                <button
                  type="button"
                  onClick={() => setDetailItem(featuredItem)}
                  className="md:col-span-5 aspect-[16/10] md:aspect-auto bg-[#080B0A] overflow-hidden text-left cursor-pointer"
                >
                  <img
                    src={resolveStoreItemImage(featuredItem.imageUrl, featuredItem.imagePreset)}
                    alt={featuredItem.name}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                </button>
                <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4 relative">
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Featured Drop · {featuredItem.categoryName}</span>
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                      {featuredItem.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed line-clamp-2 max-w-xl">
                      {featuredItem.description}
                    </p>
                    {featuredItem.nutritionHighlight && (
                      <p className="text-xs font-semibold text-[#0A0C10] dark:text-[#F5F7F5]">
                        {featuredItem.nutritionHighlight}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-black/8 dark:border-white/10">
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-2xl font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                        {formatCurrency(featuredItem.priceInr, currency)}
                      </span>
                      {featuredItem.mrpInr && featuredItem.mrpInr > featuredItem.priceInr && (
                        <span className="text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                          {formatCurrency(featuredItem.mrpInr, currency)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailItem(featuredItem)}
                        className="h-11 px-4 rounded-xl glass-chrome text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        Inspect
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(featuredItem.id, 1);
                          pushToast({ tone: 'success', title: `Added ${featuredItem.name} to bag` });
                        }}
                        className="h-11 px-5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#82CB15]/25"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add to Bag
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Liquid Glass Product Collection Grid */}
          {filteredItems.length === 0 ? (
            <div className="glass-card rounded-3xl text-center space-y-2.5 py-14 px-6">
              <Store className="h-8 w-8 text-[#82CB15] mx-auto" />
              <p className="text-base font-bold">
                {activeItems.length === 0 ? 'Club storefront opening soon' : 'No matching items found'}
              </p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-md mx-auto">
                {activeItems.length === 0
                  ? 'Your gym owner has not published store items yet. Check back soon for proteins, supplements, and gear.'
                  : 'Try another category or clear your search filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredItems.map((item) => {
                const inCart = getQtyInCart(item.id);
                const outOfStock = item.stockQty <= 0;
                const lowStock = item.stockQty > 0 && item.stockQty <= item.lowStockThreshold;

                return (
                  <article
                    key={item.id}
                    className="glass-card rounded-3xl overflow-hidden flex flex-col justify-between group transition-all duration-200 hover:-translate-y-0.5 hover:border-[#82CB15]/35"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="block w-full text-left cursor-pointer focus:outline-none"
                      >
                        <div className="aspect-[4/3] bg-[#0B0F0D] overflow-hidden relative">
                          <img
                            src={resolveStoreItemImage(item.imageUrl, item.imagePreset)}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          {outOfStock && (
                            <div className="absolute inset-0 bg-[#080B0A]/75 backdrop-blur-xs flex items-center justify-center">
                              <span className="glass-chrome rounded-xl px-3.5 py-1.5 text-xs font-bold text-[#F5F7F5]">
                                Sold Out
                              </span>
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="p-4 sm:p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                          <span className="truncate">
                            {item.brand ? `${item.brand} · ${item.categoryName}` : item.categoryName}
                          </span>
                          {lowStock && (
                            <span className="text-amber-600 dark:text-amber-400 shrink-0 normal-case tracking-normal">
                              {item.stockQty} left
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="block text-left w-full cursor-pointer"
                        >
                          <h3 className="text-base font-bold leading-snug line-clamp-2 group-hover:text-[#4D7C0F] dark:group-hover:text-[#82CB15] transition-colors">
                            {item.name}
                          </h3>
                        </button>

                        <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate min-h-[1rem]">
                          {item.variantLabel || item.nutritionHighlight || 'Club verified stock'}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-black/[0.06] dark:border-white/[0.07] space-y-3">
                      <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                        <span className="text-lg font-extrabold text-[#0A0C10] dark:text-[#F5F7F5]">
                          {formatCurrency(item.priceInr, currency)}
                        </span>
                        {item.mrpInr && item.mrpInr > item.priceInr ? (
                          <span className="text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                            {formatCurrency(item.mrpInr, currency)}
                          </span>
                        ) : (
                          <span className="text-[11px] font-sans text-[#4D7C0F] dark:text-[#82CB15] font-semibold">
                            In Stock
                          </span>
                        )}
                      </div>

                      {inCart > 0 ? (
                        <div className="h-11 rounded-2xl glass-chrome border-[#82CB15]/45 flex items-center justify-between px-2">
                          <button
                            type="button"
                            onClick={() => addToCart(item.id, -1)}
                            aria-label="Decrease quantity"
                            className="h-8 w-8 rounded-xl bg-black/[0.06] dark:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-mono font-bold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                            {inCart} in Bag
                          </span>
                          <button
                            type="button"
                            disabled={inCart >= item.stockQty}
                            onClick={() => addToCart(item.id, 1)}
                            aria-label="Increase quantity"
                            className="h-8 w-8 rounded-xl bg-[#82CB15] text-[#0A0C10] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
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
                            pushToast({ tone: 'success', title: `Added ${item.name} to bag` });
                          }}
                          className="w-full h-11 rounded-2xl bg-[#0A0C10] dark:bg-[#82CB15] hover:opacity-90 disabled:opacity-40 text-white dark:text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                          {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Orders Tab — Frosted Glass Receipt Cards */}
      {activeTab === 'orders' && (
        <div className="space-y-3.5">
          {sortedOrders.length === 0 ? (
            <div className="glass-card rounded-3xl text-center space-y-2.5 py-14 px-6">
              <Package className="h-8 w-8 text-[#82CB15] mx-auto" />
              <p className="text-base font-bold">No store orders yet</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-sm mx-auto">
                Reserve whey protein, creatine, shakes, or gear from your gym and pick them up at the front desk.
              </p>
            </div>
          ) : (
            sortedOrders.map((order) => (
              <div key={order.id} className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5">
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
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-1">
                      {order.paymentMethod === 'direct_upi' ? 'Direct UPI' : 'Pay at Front Desk'} ·{' '}
                      {order.paymentStatus.replace(/_/g, ' ')}
                      {order.utrReference ? ` · UTR ${order.utrReference}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-lg font-extrabold tabular-nums">
                    {formatCurrency(order.subtotalInr, currency)}
                  </span>
                </div>

                <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] p-3.5 space-y-1.5 text-xs">
                  {order.items.map((line, idx) => (
                    <div key={`${line.itemId}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate font-medium">
                        {line.qty}× {line.name}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#525E56] dark:text-[#9AA39C]">
                        {formatCurrency(line.unitPriceInr * line.qty, currency)}
                      </span>
                    </div>
                  ))}
                </div>

                {order.fulfillmentStatus === 'placed' && order.paymentStatus !== 'paid' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await cancelStoreOrder(order.id);
                          pushToast({ tone: 'info', title: `Cancelled ${order.orderCode}` });
                        } catch (err) {
                          pushToast({
                            tone: 'error',
                            title: err instanceof Error ? err.message : 'Unable to cancel order',
                          });
                        }
                      }}
                      className="h-9 px-3.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer hover:bg-rose-500/10 transition-colors"
                    >
                      Cancel Order
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Frosted Product Quick-Inspect Dialog */}
      <Dialog
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.name || 'Product Details'}
        subtitle={
          detailItem
            ? `${detailItem.brand ? `${detailItem.brand} · ` : ''}${detailItem.categoryName}`
            : undefined
        }
      >
        {detailItem && (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#080B0A] border border-white/10">
              <img
                src={resolveStoreItemImage(detailItem.imageUrl, detailItem.imagePreset)}
                alt={detailItem.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                <span className="text-2xl font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                  {formatCurrency(detailItem.priceInr, currency)}
                </span>
                {detailItem.mrpInr && detailItem.mrpInr > detailItem.priceInr && (
                  <span className="text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                    {formatCurrency(detailItem.mrpInr, currency)}
                  </span>
                )}
              </div>
              <Badge tone={detailItem.stockQty > 0 ? 'lime' : 'danger'}>
                {detailItem.stockQty > 0 ? `${detailItem.stockQty} in stock` : 'Sold Out'}
              </Badge>
            </div>
            {detailItem.variantLabel && (
              <p className="text-xs font-semibold">Size / Variant: {detailItem.variantLabel}</p>
            )}
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
              {detailItem.description}
            </p>
            {detailItem.nutritionHighlight && (
              <div className="rounded-2xl bg-[#82CB15]/10 border border-[#82CB15]/25 px-3.5 py-2.5 text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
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
              className="w-full h-12 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-40 text-[#0A0C10] text-sm font-bold cursor-pointer shadow-md shadow-[#82CB15]/20"
            >
              Add to Bag &amp; Checkout
            </button>
          </div>
        )}
      </Dialog>

      {/* Slide-Over Liquid Glass Bag & Checkout Drawer */}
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
              className="w-full h-11 rounded-2xl bg-[#82CB15] text-[#0A0C10] text-sm font-bold cursor-pointer"
            >
              Track in Orders
            </button>
          </div>
        ) : resolvedCartLines.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <ShoppingBag className="h-8 w-8 text-[#82CB15] mx-auto" />
            <p className="text-sm font-bold">Your bag is empty</p>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Add whey protein, creatine, or training gear to check out.
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCheckoutSubmit(e)} className="space-y-4">
            <div className="space-y-2.5">
              {resolvedCartLines.map(({ item, quantity, subtotal }) => (
                <div
                  key={item.id}
                  className="glass-card rounded-2xl p-2.5 flex items-center gap-3"
                >
                  <img
                    src={resolveStoreItemImage(item.imageUrl, item.imagePreset)}
                    alt={item.name}
                    className="h-12 w-14 rounded-xl object-cover bg-[#080B0A] shrink-0"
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
                      className="h-8 w-8 rounded-xl border border-black/10 dark:border-white/12 inline-flex items-center justify-center cursor-pointer"
                    >
                      {quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    </button>
                    <span className="w-6 text-center text-xs font-mono font-bold">{quantity}</span>
                    <button
                      type="button"
                      disabled={quantity >= item.stockQty}
                      onClick={() => setCartQty(item.id, quantity + 1)}
                      className="h-8 w-8 rounded-xl bg-[#82CB15] text-[#0A0C10] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="glass-card rounded-2xl p-3.5 flex items-center justify-between">
              <span className="text-xs font-bold">Total Payable</span>
              <span className="text-lg font-mono font-extrabold text-[#4D7C0F] dark:text-[#82CB15] tabular-nums">
                {formatCurrency(cartTotal, currency)}
              </span>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <p className="text-xs font-bold">Payment Method</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!gymHasUpi}
                  onClick={() => setPaymentMethod('direct_upi')}
                  className={[
                    'h-11 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors',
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
                    'h-11 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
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
              <div className="glass-card rounded-2xl p-3.5 space-y-3">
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
                      className="h-10 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
                    >
                      Google Pay
                    </a>
                    <a
                      href={upiDeepLinks.phonepe}
                      className="h-10 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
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
                    className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-mono"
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
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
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
                className="h-12 px-3.5 rounded-2xl border border-black/10 dark:border-white/12 text-xs font-semibold cursor-pointer"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={placingOrder}
                className="flex-1 h-12 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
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
