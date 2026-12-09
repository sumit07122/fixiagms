import { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  IndianRupee,
  Loader2,
  MessageCircle,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type {
  StoreCategory,
  StoreImagePreset,
  StoreItem,
  StoreOrder,
} from '../../types/schema';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FilterBar,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
import { formatCurrency, hasProFeatureAccess } from '../../utils/tenant';
import { extractTimestampDate } from '../../utils/gymOperations';
import { buildWhatsAppUrl } from '../../utils/billing';
import {
  buildSupplementRefillReminders,
  buildSupplementRefillWhatsAppMessage,
} from '../../utils/storeNutrition';
import {
  STORE_PRESET_IMAGES,
  resolveStoreItemImage,
} from '../../utils/storeImages';

type StoreTab = 'items' | 'categories' | 'orders';
type OrderFilter = 'action' | 'completed' | 'cancelled' | 'all';

const PRESET_OPTIONS: Array<{ value: StoreImagePreset; label: string }> = [
  { value: 'whey', label: 'Whey & Protein' },
  { value: 'creatine', label: 'Creatine & Pre' },
  { value: 'gear', label: 'Gear & Shakers' },
  { value: 'apparel', label: 'Apparel' },
];

export function OwnerStorePage() {
  const { tenant, role, realRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const {
    storeCategories,
    storeItems,
    storeOrders,
    loading,
    saveStoreCategory,
    deleteStoreCategory,
    saveStoreItem,
    deleteStoreItem,
    adjustStoreItemStock,
    loadStarterStoreCatalog,
    updateStoreOrderStatus,
  } = useOutletContext<OwnerOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const effectiveActorRole = role ?? realRole ?? 'owner';
  const canManageCatalog = effectiveActorRole !== 'receptionist';

  const initialTab = (searchParams.get('tab') as StoreTab) || 'items';
  const [activeTab, setActiveTab] = useState<StoreTab>(
    initialTab === 'categories' || initialTab === 'orders' ? initialTab : 'items',
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('action');

  // Starter catalog loader state
  const [seedingCatalog, setSeedingCatalog] = useState(false);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<StoreCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catPreset, setCatPreset] = useState<StoreImagePreset>('whey');
  const [catSortOrder, setCatSortOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StoreItem | null>(null);
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemVariant, setItemVariant] = useState('');
  const [itemHighlight, setItemHighlight] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('1499');
  const [itemMrp, setItemMrp] = useState('');
  const [itemStock, setItemStock] = useState('15');
  const [itemThreshold, setItemThreshold] = useState('4');
  const [itemPreset, setItemPreset] = useState<StoreImagePreset>('whey');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [itemFeatured, setItemFeatured] = useState(false);
  const [itemActive, setItemActive] = useState(true);
  const [savingItem, setSavingItem] = useState(false);

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rejectOrderTarget, setRejectOrderTarget] = useState<StoreOrder | null>(null);
  const [rejectOrderReason, setRejectOrderReason] = useState('UTR not found in bank statement');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'orders' || tabParam === 'categories' || tabParam === 'items') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const switchTab = (next: StoreTab) => {
    setActiveTab(next);
    setSearchParams(next === 'items' ? {} : { tab: next }, { replace: true });
  };

  const stats = useMemo(() => {
    const paidRevenue = storeOrders
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + (Number(o.subtotalInr) || 0), 0);
    const openOrders = storeOrders.filter(
      (o) => o.fulfillmentStatus === 'placed' || o.fulfillmentStatus === 'ready_for_pickup',
    ).length;
    const pendingUpiOrders = storeOrders.filter(
      (o) => o.paymentStatus === 'pending_verification' && o.fulfillmentStatus !== 'cancelled',
    ).length;
    const lowStockItems = storeItems.filter(
      (it) => it.isActive && it.stockQty <= (it.lowStockThreshold ?? 4),
    ).length;
    const activeCategories = storeCategories.filter((c) => c.isActive).length;
    return {
      paidRevenue,
      openOrders,
      pendingUpiOrders,
      lowStockItems,
      activeCategories,
    };
  }, [storeOrders, storeItems, storeCategories]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return storeItems.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) return false;
      if (lowStockOnly && item.stockQty > (item.lowStockThreshold ?? 4)) return false;
      if (q) {
        const hay = `${item.name} ${item.brand ?? ''} ${item.categoryName} ${item.variantLabel ?? ''} ${item.sku ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [storeItems, selectedCategoryId, lowStockOnly, searchQuery]);

  const filteredOrders = useMemo(() => {
    return storeOrders.filter((o) => {
      if (orderFilter === 'action') {
        return o.fulfillmentStatus === 'placed' || o.fulfillmentStatus === 'ready_for_pickup';
      }
      if (orderFilter === 'completed') return o.fulfillmentStatus === 'completed';
      if (orderFilter === 'cancelled') return o.fulfillmentStatus === 'cancelled';
      return true;
    });
  }, [storeOrders, orderFilter]);

  const dueRefillOpportunities = useMemo(
    () =>
      buildSupplementRefillReminders(storeOrders, storeItems, new Date()).filter(
        (r) => r.status === 'due_now' || r.status === 'approaching',
      ),
    [storeOrders, storeItems],
  );

  const openNewCategoryModal = () => {
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatPreset('whey');
    setCatSortOrder(storeCategories.length + 1);
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: StoreCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatDesc(cat.description ?? '');
    setCatPreset(
      cat.iconKey === 'creatine' || cat.iconKey === 'gear' || cat.iconKey === 'apparel'
        ? cat.iconKey
        : 'whey',
    );
    setCatSortOrder(cat.sortOrder ?? 1);
    setCatActive(cat.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      await saveStoreCategory({
        id: editingCat?.id,
        name: catName,
        description: catDesc,
        iconKey: catPreset,
        sortOrder: catSortOrder,
        isActive: catActive,
      });
      toast.success(editingCat ? `Updated "${catName.trim()}".` : `Created category "${catName.trim()}".`);
      setCatModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: StoreCategory) => {
    try {
      await deleteStoreCategory(cat.id);
      toast.success(`Removed category "${cat.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const openNewItemModal = (presetCategoryId?: string) => {
    const defaultCat =
      storeCategories.find((c) => c.id === presetCategoryId) ??
      storeCategories[0] ??
      null;
    setEditingItem(null);
    setItemCategoryId(defaultCat?.id ?? '');
    setItemName('');
    setItemBrand('');
    setItemSku('');
    setItemVariant('');
    setItemHighlight('');
    setItemDesc('');
    setItemPrice('1499');
    setItemMrp('');
    setItemStock('12');
    setItemThreshold('4');
    setItemPreset(
      defaultCat?.iconKey === 'creatine' ||
        defaultCat?.iconKey === 'gear' ||
        defaultCat?.iconKey === 'apparel'
        ? defaultCat.iconKey
        : 'whey',
    );
    setItemImageUrl('');
    setItemFeatured(false);
    setItemActive(true);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: StoreItem) => {
    setEditingItem(item);
    setItemCategoryId(item.categoryId);
    setItemName(item.name);
    setItemBrand(item.brand ?? '');
    setItemSku(item.sku ?? '');
    setItemVariant(item.variantLabel ?? '');
    setItemHighlight(item.nutritionHighlight ?? '');
    setItemDesc(item.description ?? '');
    setItemPrice(String(item.priceInr));
    setItemMrp(item.mrpInr ? String(item.mrpInr) : '');
    setItemStock(String(item.stockQty));
    setItemThreshold(String(item.lowStockThreshold ?? 4));
    setItemPreset(item.imagePreset ?? 'whey');
    setItemImageUrl(item.imageUrl ?? '');
    setItemFeatured(item.isFeatured);
    setItemActive(item.isActive);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemCategoryId) {
      toast.error('Create and select a category first.');
      return;
    }
    setSavingItem(true);
    try {
      await saveStoreItem({
        id: editingItem?.id,
        categoryId: itemCategoryId,
        name: itemName,
        brand: itemBrand,
        sku: itemSku,
        variantLabel: itemVariant,
        nutritionHighlight: itemHighlight,
        description: itemDesc,
        priceInr: Number(itemPrice),
        mrpInr: itemMrp.trim() ? Number(itemMrp) : null,
        stockQty: Number(itemStock),
        lowStockThreshold: Number(itemThreshold),
        imagePreset: itemPreset,
        imageUrl: itemImageUrl.trim() || null,
        isFeatured: itemFeatured,
        isActive: itemActive,
      });
      toast.success(editingItem ? `Updated "${itemName.trim()}".` : `Added "${itemName.trim()}" to Gym Store.`);
      setItemModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save store item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (item: StoreItem) => {
    try {
      await deleteStoreItem(item.id);
      toast.success(`Removed "${item.name}" from catalog.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handleLoadStarter = async () => {
    setSeedingCatalog(true);
    try {
      const res = await loadStarterStoreCatalog();
      if (res.categoriesAdded === 0 && res.itemsAdded === 0) {
        toast.info('Starter gym catalog is already loaded.');
      } else {
        toast.success(
          `Loaded ${res.categoriesAdded} categories and ${res.itemsAdded} gym store products.`,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load starter catalog.');
    } finally {
      setSeedingCatalog(false);
    }
  };

  const handleOrderAction = async (
    order: StoreOrder,
    action: 'approve_upi' | 'reject_upi' | 'collect_desk' | 'mark_ready' | 'mark_completed' | 'cancel',
    rejectionReason?: string,
  ) => {
    setBusyOrderId(order.id);
    try {
      if (action === 'approve_upi') {
        await updateStoreOrderStatus(order.id, {
          paymentStatus: 'paid',
          fulfillmentStatus: 'ready_for_pickup',
          deductStock: true,
        });
        toast.success(`Approved UPI for ${order.orderCode} — stock deducted & marked Ready for Pickup.`);
      } else if (action === 'reject_upi') {
        await updateStoreOrderStatus(order.id, {
          paymentStatus: 'rejected',
          fulfillmentStatus: 'cancelled',
          rejectionReason: rejectionReason?.trim() || 'Rejected by gym owner after bank verification.',
        });
        toast.info(`Marked ${order.orderCode} UTR rejected & cancelled.`);
      } else if (action === 'collect_desk') {
        await updateStoreOrderStatus(order.id, {
          paymentStatus: 'paid',
          fulfillmentStatus: 'completed',
          deductStock: true,
        });
        toast.success(`Collected desk payment & completed ${order.orderCode}. Stock updated.`);
      } else if (action === 'mark_ready') {
        await updateStoreOrderStatus(order.id, {
          fulfillmentStatus: 'ready_for_pickup',
        });
        toast.success(`${order.orderCode} is now Ready for Pickup.`);
      } else if (action === 'mark_completed') {
        await updateStoreOrderStatus(order.id, {
          fulfillmentStatus: 'completed',
          paymentStatus: order.paymentStatus === 'paid' ? 'paid' : 'paid',
          deductStock: order.paymentStatus !== 'paid',
        });
        toast.success(`Handed over ${order.orderCode}.`);
      } else if (action === 'cancel') {
        await updateStoreOrderStatus(order.id, {
          fulfillmentStatus: 'cancelled',
        });
        toast.info(`Cancelled ${order.orderCode}.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Gym Store & Market" subtitle="Loading store catalog & pickup orders..." />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!hasProFeatureAccess(tenant, 'posStore')) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Club Pro Shop & Supplements"
          title="Gym Store & Pickup Desk"
          subtitle="Create custom product categories, manage whey, creatine, gear & apparel stock, and fulfill member UPI or desk orders."
        />
        <ProFeatureGateCard
          feature="posStore"
          canUpgrade={realRole === 'owner' || realRole === 'super_admin'}
          currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Club Pro Shop & Supplements"
        title="Gym Store & Pickup Desk"
        subtitle="Create custom product categories, manage whey, creatine, gear & apparel stock, and fulfill member UPI or desk orders."
        actions={
          canManageCatalog ? (
            <>
              <ActionButton
                variant="glass"
                size="sm"
                icon={FolderPlus}
                onClick={openNewCategoryModal}
              >
                New Category
              </ActionButton>
              <ActionButton
                variant="primary"
                size="sm"
                icon={Plus}
                onClick={() => openNewItemModal()}
              >
                Add Item
              </ActionButton>
            </>
          ) : undefined
        }
      />

      {/* Store KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Store Revenue (Paid)"
          value={formatCurrency(stats.paidRevenue, currency)}
          hint={`${storeOrders.filter((o) => o.paymentStatus === 'paid').length} settled orders`}
          icon={IndianRupee}
          accent
        />
        <MetricCard
          label="Open Pickup Orders"
          value={stats.openOrders}
          hint={
            stats.pendingUpiOrders > 0
              ? `${stats.pendingUpiOrders} UPI UTR awaiting check`
              : 'Desk & ready pickups'
          }
          delta={stats.openOrders > 0 ? 'Action' : 'Clear'}
          deltaTone={stats.openOrders > 0 ? 'amber' : 'green'}
          icon={ShoppingBag}
          onClick={() => switchTab('orders')}
        />
        <MetricCard
          label="Low Stock Alerts"
          value={stats.lowStockItems}
          hint="At or below threshold"
          delta={stats.lowStockItems > 0 ? 'Restock' : 'Healthy'}
          deltaTone={stats.lowStockItems > 0 ? 'rose' : 'green'}
          icon={AlertTriangle}
          onClick={() => {
            switchTab('items');
            setLowStockOnly((prev) => !prev);
          }}
        />
        <MetricCard
          label="Store Catalog"
          value={`${storeItems.length} items`}
          hint={`${stats.activeCategories} active categories`}
          icon={Tag}
          onClick={() => switchTab('categories')}
        />
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBar<StoreTab>
          ariaLabel="Gym Store sections"
          value={activeTab}
          onChange={switchTab}
          options={[
            { id: 'items', label: 'Catalog & Items', count: storeItems.length },
            { id: 'categories', label: 'Categories', count: storeCategories.length },
            { id: 'orders', label: 'Orders & Pickup Desk', count: stats.openOrders },
          ]}
        />

        {canManageCatalog && storeItems.length === 0 && (
          <ActionButton
            variant="secondary"
            size="sm"
            icon={seedingCatalog ? Loader2 : Sparkles}
            disabled={seedingCatalog}
            onClick={() => void handleLoadStarter()}
          >
            {seedingCatalog ? 'Loading Starter Market...' : 'Load Starter Gym Store Catalog'}
          </ActionButton>
        )}
      </div>

      {/* TAB 1: CATALOG & ITEMS */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          {storeCategories.length === 0 && storeItems.length === 0 ? (
            <SolidPanel className="p-8">
              <EmptyState
                icon={ShoppingBag}
                title="Launch your gym's built-in supplement & gear store"
                description="Everything you add here appears live in every member's Store tab with in-app cart, Direct UPI QR, and Pay at Desk pickup."
                action={
                  canManageCatalog ? (
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <ActionButton
                        variant="primary"
                        size="sm"
                        icon={seedingCatalog ? Loader2 : Sparkles}
                        disabled={seedingCatalog}
                        onClick={() => void handleLoadStarter()}
                      >
                        {seedingCatalog ? 'Loading...' : 'Load Starter Catalog (4 Categories · 8 Items)'}
                      </ActionButton>
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={FolderPlus}
                        onClick={openNewCategoryModal}
                      >
                        Create Custom Category
                      </ActionButton>
                    </div>
                  ) : undefined
                }
              />
            </SolidPanel>
          ) : (
            <>
              {/* Search & Category Filters */}
              <SolidPanel className="p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search protein, creatine, brand, SKU..."
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#82CB15]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLowStockOnly((v) => !v)}
                      className={[
                        'h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                        lowStockOnly
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'border-black/10 dark:border-white/10 text-[#525E56] dark:text-[#9AA39C] hover:border-[#82CB15]/40',
                      ].join(' ')}
                    >
                      Low Stock Only ({stats.lowStockItems})
                    </button>
                    {canManageCatalog && (
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={Sparkles}
                        disabled={seedingCatalog}
                        onClick={() => void handleLoadStarter()}
                      >
                        Add Starter Items
                      </ActionButton>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId('all')}
                    className={[
                      'px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer',
                      selectedCategoryId === 'all'
                        ? 'bg-[#82CB15] text-[#080B0A]'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                    ].join(' ')}
                  >
                    All ({storeItems.length})
                  </button>
                  {storeCategories.map((cat) => {
                    const count = storeItems.filter((it) => it.categoryId === cat.id).length;
                    const active = selectedCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={[
                          'px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'bg-[#82CB15] text-[#080B0A]'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                        ].join(' ')}
                      >
                        {cat.name} ({count})
                      </button>
                    );
                  })}
                </div>
              </SolidPanel>

              {filteredItems.length === 0 ? (
                <SolidPanel className="p-8">
                  <EmptyState
                    icon={Package}
                    title="No matching store items"
                    description="Adjust your search filter or add a new item in this category."
                    action={
                      canManageCatalog ? (
                        <ActionButton
                          variant="primary"
                          size="sm"
                          icon={Plus}
                          onClick={() =>
                            openNewItemModal(
                              selectedCategoryId === 'all' ? undefined : selectedCategoryId,
                            )
                          }
                        >
                          Add Item Here
                        </ActionButton>
                      ) : undefined
                    }
                  />
                </SolidPanel>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredItems.map((item) => {
                    const isOut = item.stockQty <= 0;
                    const isLow = !isOut && item.stockQty <= (item.lowStockThreshold ?? 4);
                    return (
                      <article
                        key={item.id}
                        className="solid-surface rounded-2xl overflow-hidden flex flex-col justify-between border border-black/8 dark:border-white/8"
                      >
                        <div>
                          <div className="relative aspect-[4/3] bg-[#0B0F0D] overflow-hidden">
                            <img
                              src={resolveStoreItemImage(item.imageUrl, item.imagePreset)}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
                            <div className="absolute top-3 left-3 flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-lg bg-black/70 backdrop-blur-md text-[10px] font-semibold text-[#F5F7F5]">
                                {item.categoryName}
                              </span>
                              {item.isFeatured && (
                                <span className="px-2 py-0.5 rounded-lg bg-[#82CB15] text-[10px] font-bold text-[#080B0A]">
                                  Featured
                                </span>
                              )}
                            </div>
                            <div className="absolute top-3 right-3">
                              <StatusBadge
                                label={
                                  !item.isActive
                                    ? 'Hidden'
                                    : isOut
                                      ? 'Out of Stock'
                                      : isLow
                                        ? `Low · ${item.stockQty}`
                                        : `${item.stockQty} in stock`
                                }
                                tone={
                                  !item.isActive
                                    ? 'neutral'
                                    : isOut
                                      ? 'rose'
                                      : isLow
                                        ? 'amber'
                                        : 'green'
                                }
                              />
                            </div>
                          </div>

                          <div className="p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                {item.brand && (
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                                    {item.brand}
                                  </p>
                                )}
                                <h3 className="font-display text-sm sm:text-base font-bold leading-snug">
                                  {item.name}
                                </h3>
                              </div>
                            </div>
                            {item.variantLabel && (
                              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                                {item.variantLabel}
                              </p>
                            )}
                            {item.nutritionHighlight && (
                              <p className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#82CB15]">
                                {item.nutritionHighlight}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-4 pb-4 pt-3 border-t border-black/6 dark:border-white/6 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-mono text-base font-bold tabular-nums">
                                {formatCurrency(item.priceInr, currency)}
                              </span>
                              {item.mrpInr && item.mrpInr > item.priceInr && (
                                <span className="font-mono text-xs line-through text-[#525E56] dark:text-[#9AA39C]">
                                  {formatCurrency(item.mrpInr, currency)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {canManageCatalog ? (
                              <div
                                className="inline-flex items-center rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03]"
                                aria-label={`Adjust stock for ${item.name}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => void adjustStoreItemStock(item.id, -1)}
                                  disabled={item.stockQty <= 0}
                                  aria-label="Decrease stock"
                                  className="h-8 w-8 inline-flex items-center justify-center hover:text-[#82CB15] disabled:opacity-35 cursor-pointer"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="px-2 font-mono text-xs font-bold tabular-nums min-w-[2rem] text-center">
                                  {item.stockQty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void adjustStoreItemStock(item.id, 1)}
                                  aria-label="Increase stock"
                                  className="h-8 w-8 inline-flex items-center justify-center hover:text-[#82CB15] cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="px-2.5 py-1 rounded-xl border border-black/10 dark:border-white/10 font-mono text-xs font-bold tabular-nums">
                                Qty: {item.stockQty}
                              </span>
                            )}

                            {canManageCatalog && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(item)}
                                  aria-label={`Edit ${item.name}`}
                                  className="h-8 w-8 rounded-xl border border-black/10 dark:border-white/10 inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] hover:border-[#82CB15]/50 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteItem(item)}
                                  aria-label={`Delete ${item.name}`}
                                  className="h-8 w-8 rounded-xl border border-black/10 dark:border-white/10 inline-flex items-center justify-center text-rose-600 dark:text-rose-400 hover:border-rose-500/50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          {storeCategories.length === 0 ? (
            <SolidPanel className="p-8">
              <EmptyState
                icon={Tag}
                title="No store categories yet"
                description="Create categories like Whey Protein, Creatine & Pre-Workout, Gym Gear, Apparel, or Protein Bar Shakes."
                action={
                  canManageCatalog ? (
                    <div className="flex flex-wrap gap-2 justify-center">
                      <ActionButton variant="primary" size="sm" icon={FolderPlus} onClick={openNewCategoryModal}>
                        Create First Category
                      </ActionButton>
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={Sparkles}
                        disabled={seedingCatalog}
                        onClick={() => void handleLoadStarter()}
                      >
                        Load Starter Categories
                      </ActionButton>
                    </div>
                  ) : undefined
                }
              />
            </SolidPanel>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {storeCategories.map((cat) => {
                const count = storeItems.filter((it) => it.categoryId === cat.id).length;
                const thumbKey: StoreImagePreset =
                  cat.iconKey === 'creatine' || cat.iconKey === 'gear' || cat.iconKey === 'apparel'
                    ? cat.iconKey
                    : 'whey';
                return (
                  <SolidPanel key={cat.id} className="p-4 flex items-center gap-4">
                    <img
                      src={STORE_PRESET_IMAGES[thumbKey].src}
                      alt={cat.name}
                      className="h-16 w-16 rounded-xl object-cover border border-black/10 dark:border-white/10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm sm:text-base font-bold truncate">
                          {cat.name}
                        </h3>
                        <StatusBadge
                          label={cat.isActive ? 'Visible' : 'Hidden'}
                          tone={cat.isActive ? 'green' : 'neutral'}
                        />
                      </div>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5">
                        {cat.description || `/${cat.slug}`}
                      </p>
                      <p className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#82CB15] mt-1">
                        {count} item{count === 1 ? '' : 's'} · Order #{cat.sortOrder}
                      </p>
                    </div>
                    {canManageCatalog && (
                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={Plus}
                          onClick={() => openNewItemModal(cat.id)}
                        >
                          Add Item
                        </ActionButton>
                        <button
                          type="button"
                          onClick={() => openEditCategoryModal(cat)}
                          aria-label={`Edit ${cat.name}`}
                          className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 inline-flex items-center justify-center hover:border-[#82CB15]/50 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat)}
                          aria-label={`Delete ${cat.name}`}
                          className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 inline-flex items-center justify-center text-rose-600 dark:text-rose-400 hover:border-rose-500/50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </SolidPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ORDERS & PICKUP DESK */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Supplement Refill Opportunities (Auto-detected 25-30d cycle) */}
          {dueRefillOpportunities.length > 0 && (
            <SolidPanel className="p-4 sm:p-5 space-y-3 border-[#82CB15]/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-[#82CB15]" />
                  <div>
                    <h3 className="font-display text-sm font-bold">
                      Supplement Refill Opportunities
                    </h3>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                      Members approaching the end of their protein/creatine tub — send a 1-tap WhatsApp refill nudge
                    </p>
                  </div>
                </div>
                <StatusBadge
                  label={`${dueRefillOpportunities.length} due`}
                  tone="lime"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {dueRefillOpportunities.slice(0, 6).map((opp) => {
                  const waUrl = opp.memberPhone
                    ? buildWhatsAppUrl(
                        opp.memberPhone,
                        buildSupplementRefillWhatsAppMessage({
                          memberName: opp.memberName,
                          gymName: tenant?.name || 'our gym',
                          itemName: opp.item.name,
                          priceLabel: formatCurrency(opp.item.priceInr, currency),
                        }),
                      )
                    : null;
                  return (
                    <div
                      key={`${opp.orderId}_${opp.item.id}`}
                      className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold truncate">
                          {opp.memberName} · {opp.item.name}
                        </p>
                        <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                          {opp.status === 'due_now'
                            ? `Refill due (${opp.daysSincePurchase}d since last buy)`
                            : `~${opp.daysUntilEmpty}d supply left`}{' '}
                          · {formatCurrency(opp.item.priceInr, currency)}
                        </p>
                      </div>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Nudge
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </SolidPanel>
          )}

          {stats.pendingUpiOrders > 0 && (
            <div
              role="note"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Verify this UTR in your bank app before approving</span>
            </div>
          )}

          <FilterBar<OrderFilter>
            ariaLabel="Filter store orders"
            value={orderFilter}
            onChange={setOrderFilter}
            options={[
              { id: 'action', label: 'Action Needed', count: stats.openOrders },
              {
                id: 'completed',
                label: 'Completed',
                count: storeOrders.filter((o) => o.fulfillmentStatus === 'completed').length,
              },
              {
                id: 'cancelled',
                label: 'Cancelled',
                count: storeOrders.filter((o) => o.fulfillmentStatus === 'cancelled').length,
              },
              { id: 'all', label: 'All Orders', count: storeOrders.length },
            ]}
          />

          {filteredOrders.length === 0 ? (
            <SolidPanel className="p-8">
              <EmptyState
                icon={ShoppingBag}
                title="No orders in this queue"
                description="When members order whey, creatine, or gear from their Member Store tab, pickup orders appear here in real time."
              />
            </SolidPanel>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const created = extractTimestampDate(order.createdAt);
                const isBusy = busyOrderId === order.id;
                const isClosed =
                  order.fulfillmentStatus === 'completed' || order.fulfillmentStatus === 'cancelled';

                return (
                  <SolidPanel key={order.id} className="p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                            {order.orderCode}
                          </span>
                          <StatusBadge
                            label={order.paymentMethod === 'direct_upi' ? 'Direct UPI' : 'Pay at Desk'}
                            tone={order.paymentMethod === 'direct_upi' ? 'lime' : 'neutral'}
                          />
                          <StatusBadge
                            label={
                              order.paymentStatus === 'paid'
                                ? 'Paid'
                                : order.paymentStatus === 'pending_verification'
                                  ? 'Verify UTR'
                                  : order.paymentStatus === 'rejected'
                                    ? 'Rejected'
                                    : 'Unpaid (Desk)'
                            }
                            tone={
                              order.paymentStatus === 'paid'
                                ? 'green'
                                : order.paymentStatus === 'rejected'
                                  ? 'rose'
                                  : 'amber'
                            }
                          />
                          <StatusBadge
                            label={
                              order.fulfillmentStatus === 'completed'
                                ? 'Picked Up'
                                : order.fulfillmentStatus === 'ready_for_pickup'
                                  ? 'Ready at Desk'
                                  : order.fulfillmentStatus === 'cancelled'
                                    ? 'Cancelled'
                                    : 'Placed'
                            }
                            tone={
                              order.fulfillmentStatus === 'completed'
                                ? 'green'
                                : order.fulfillmentStatus === 'ready_for_pickup'
                                  ? 'lime'
                                  : order.fulfillmentStatus === 'cancelled'
                                    ? 'rose'
                                    : 'amber'
                            }
                          />
                        </div>
                        <p className="text-sm font-bold">
                          {order.memberName}
                          {order.memberPhone ? (
                            <span className="font-normal text-xs text-[#525E56] dark:text-[#9AA39C] ml-2 font-mono">
                              {order.memberPhone}
                            </span>
                          ) : null}
                        </p>
                        {created && (
                          <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                            Placed {created.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-lg font-bold tabular-nums">
                          {formatCurrency(order.subtotalInr, currency)}
                        </p>
                        {order.utrReference && (
                          <p className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                            UTR: <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">{order.utrReference}</strong>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Line items */}
                    <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/6 dark:border-white/6 divide-y divide-black/6 dark:divide-white/6">
                      {order.items.map((line, idx) => (
                        <div
                          key={`${line.itemId}-${idx}`}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold">{line.qty} × {line.name}</span>
                            {line.variantLabel && (
                              <span className="text-[#525E56] dark:text-[#9AA39C] ml-1.5">
                                ({line.variantLabel})
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-semibold tabular-nums shrink-0">
                            {formatCurrency(line.unitPriceInr * line.qty, currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] italic">
                        Member note: “{order.notes}”
                      </p>
                    )}

                    {order.rejectionReason && (
                      <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                        Rejection reason: {order.rejectionReason}
                      </p>
                    )}

                    {(order.verifiedByEmail || order.verifiedByName) && (
                      <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                        {order.paymentStatus === 'rejected' ? 'Rejected' : 'Verified'} by{' '}
                        {order.verifiedByEmail || order.verifiedByName}
                        {order.verifiedAt
                          ? ` · ${new Date(order.verifiedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
                          : ''}
                      </p>
                    )}

                    {/* Fulfillment Action Bar */}
                    {!isClosed && canManageCatalog && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {order.paymentMethod === 'direct_upi' &&
                          order.paymentStatus === 'pending_verification' && (
                            <>
                              <ActionButton
                                variant="secondary"
                                size="sm"
                                icon={XCircle}
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectOrderTarget(order);
                                  setRejectOrderReason('UTR not found in bank statement');
                                }}
                              >
                                Reject UTR
                              </ActionButton>
                              <ActionButton
                                variant="primary"
                                size="sm"
                                icon={CheckCircle2}
                                disabled={isBusy}
                                onClick={() => void handleOrderAction(order, 'approve_upi')}
                              >
                                Approve UPI & Deduct Stock
                              </ActionButton>
                            </>
                          )}

                        {order.paymentMethod === 'pay_at_desk' &&
                          order.paymentStatus !== 'paid' && (
                            <>
                              {order.fulfillmentStatus === 'placed' && (
                                <ActionButton
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleOrderAction(order, 'mark_ready')}
                                >
                                  Pack & Mark Ready
                                </ActionButton>
                              )}
                              <ActionButton
                                variant="primary"
                                size="sm"
                                icon={CheckCircle2}
                                disabled={isBusy}
                                onClick={() => void handleOrderAction(order, 'collect_desk')}
                              >
                                Collect Payment & Hand Over
                              </ActionButton>
                            </>
                          )}

                        {order.paymentStatus === 'paid' &&
                          order.fulfillmentStatus !== 'completed' && (
                            <ActionButton
                              variant="primary"
                              size="sm"
                              icon={CheckCircle2}
                              disabled={isBusy}
                              onClick={() => void handleOrderAction(order, 'mark_completed')}
                            >
                              Mark Picked Up
                            </ActionButton>
                          )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleOrderAction(order, 'cancel')}
                          className="h-9 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-40"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </SolidPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={Boolean(rejectOrderTarget)}
        onClose={() => {
          if (!busyOrderId) setRejectOrderTarget(null);
        }}
        title="Reject Store Order UTR"
        subtitle={
          rejectOrderTarget
            ? `${rejectOrderTarget.orderCode} · ${rejectOrderTarget.memberName} · UTR ${rejectOrderTarget.utrReference || '—'}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectOrderTarget) return;
            void handleOrderAction(rejectOrderTarget, 'reject_upi', rejectOrderReason).then(() => {
              setRejectOrderTarget(null);
            });
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="store-reject-reason" className="block text-xs font-semibold">
              Rejection Reason
            </label>
            <input
              id="store-reject-reason"
              type="text"
              required
              minLength={3}
              maxLength={240}
              value={rejectOrderReason}
              onChange={(e) => setRejectOrderReason(e.target.value)}
              className="w-full h-10 rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15]"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton
              variant="secondary"
              size="sm"
              onClick={() => setRejectOrderTarget(null)}
            >
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="danger"
              size="sm"
              icon={busyOrderId ? Loader2 : XCircle}
              disabled={Boolean(busyOrderId)}
            >
              Confirm Rejection
            </ActionButton>
          </div>
        </form>
      </Dialog>

      {/* CREATE / EDIT CATEGORY DIALOG */}
      <Dialog
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Edit Store Category' : 'Create Store Category'}
        subtitle="Organize supplements, drinks, accessories, or apparel for member browsing."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="store-cat-name" className="text-xs font-semibold block">
              Category Name *
            </label>
            <input
              id="store-cat-name"
              required
              minLength={2}
              maxLength={60}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g., Whey & Proteins, Protein Shakes, Gym Gear"
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="store-cat-desc" className="text-xs font-semibold block">
              Short Description
            </label>
            <input
              id="store-cat-desc"
              maxLength={240}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Isolates, blends, and recovery snacks"
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold block">Default Visual Style</span>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCatPreset(opt.value)}
                  className={[
                    'p-2 rounded-xl border flex items-center gap-2 text-left transition-colors cursor-pointer',
                    catPreset === opt.value
                      ? 'border-[#82CB15] bg-[#82CB15]/10'
                      : 'border-black/10 dark:border-white/10 hover:border-[#82CB15]/40',
                  ].join(' ')}
                >
                  <img
                    src={STORE_PRESET_IMAGES[opt.value].src}
                    alt={opt.label}
                    className="h-8 w-8 rounded-lg object-cover shrink-0"
                  />
                  <span className="text-xs font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="store-cat-sort" className="text-xs font-semibold block">
                Display Order
              </label>
              <input
                id="store-cat-sort"
                type="number"
                min={0}
                max={1000}
                value={catSortOrder}
                onChange={(e) => setCatSortOrder(Number(e.target.value) || 0)}
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
            <label className="flex items-center gap-2.5 pt-6 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={catActive}
                onChange={(e) => setCatActive(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Visible to members
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" size="sm" onClick={() => setCatModalOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton type="submit" variant="primary" size="sm" disabled={savingCat}>
              {savingCat ? 'Saving...' : editingCat ? 'Save Changes' : 'Create Category'}
            </ActionButton>
          </div>
        </form>
      </Dialog>

      {/* CREATE / EDIT ITEM DIALOG */}
      <Dialog
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? 'Edit Store Item' : 'Add Gym Store Item'}
        subtitle="Published items sync immediately to every member's Store tab."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="store-item-cat" className="text-xs font-semibold block">
                Category *
              </label>
              {storeCategories.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setItemModalOpen(false);
                    openNewCategoryModal();
                  }}
                  className="w-full h-10 rounded-xl border border-dashed border-[#82CB15] text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] cursor-pointer"
                >
                  + Create a Category First
                </button>
              ) : (
                <select
                  id="store-item-cat"
                  required
                  value={itemCategoryId}
                  onChange={(e) => setItemCategoryId(e.target.value)}
                  className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
                >
                  <option value="">Select category...</option>
                  {storeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="store-item-name" className="text-xs font-semibold block">
                Product Name *
              </label>
              <input
                id="store-item-name"
                required
                minLength={2}
                maxLength={120}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Gold Whey Isolate Protein"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="store-item-brand" className="text-xs font-semibold block">
                Brand
              </label>
              <input
                id="store-item-brand"
                maxLength={80}
                value={itemBrand}
                onChange={(e) => setItemBrand(e.target.value)}
                placeholder="Optimum / MuscleBlaze / Club Pro"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="store-item-variant" className="text-xs font-semibold block">
                Weight / Flavour / Size
              </label>
              <input
                id="store-item-variant"
                maxLength={80}
                value={itemVariant}
                onChange={(e) => setItemVariant(e.target.value)}
                placeholder="2 kg · Double Rich Chocolate"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="store-item-price" className="text-xs font-semibold block">
                Selling Price (₹) *
              </label>
              <input
                id="store-item-price"
                type="number"
                required
                min={1}
                max={500000}
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="store-item-mrp" className="text-xs font-semibold block">
                MRP (₹)
              </label>
              <input
                id="store-item-mrp"
                type="number"
                min={0}
                max={500000}
                value={itemMrp}
                onChange={(e) => setItemMrp(e.target.value)}
                placeholder="Optional"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="store-item-stock" className="text-xs font-semibold block">
                Stock Qty *
              </label>
              <input
                id="store-item-stock"
                type="number"
                required
                min={0}
                max={100000}
                value={itemStock}
                onChange={(e) => setItemStock(e.target.value)}
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="store-item-thresh" className="text-xs font-semibold block">
                Low Alert At
              </label>
              <input
                id="store-item-thresh"
                type="number"
                min={0}
                max={10000}
                value={itemThreshold}
                onChange={(e) => setItemThreshold(e.target.value)}
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="store-item-highlight" className="text-xs font-semibold block">
                Nutrition / Key Spec Highlight
              </label>
              <input
                id="store-item-highlight"
                maxLength={120}
                value={itemHighlight}
                onChange={(e) => setItemHighlight(e.target.value)}
                placeholder="26g Protein · 5.8g BCAA · Zero Sugar"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="store-item-sku" className="text-xs font-semibold block">
                SKU Code
              </label>
              <input
                id="store-item-sku"
                maxLength={40}
                value={itemSku}
                onChange={(e) => setItemSku(e.target.value)}
                placeholder="FX-WHY-2KG"
                className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold block">Product Photography</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setItemPreset(opt.value)}
                  className={[
                    'rounded-xl overflow-hidden border text-left transition-all cursor-pointer',
                    itemPreset === opt.value
                      ? 'border-[#82CB15] ring-2 ring-[#82CB15]/30'
                      : 'border-black/10 dark:border-white/10 opacity-80 hover:opacity-100',
                  ].join(' ')}
                >
                  <img
                    src={STORE_PRESET_IMAGES[opt.value].src}
                    alt={opt.label}
                    className="w-full aspect-[4/3] object-cover"
                  />
                  <span className="block px-2 py-1 text-[10px] font-semibold truncate">
                    {opt.label}
                  </span>
                </button>
              ))}
            </div>
            <input
              type="url"
              maxLength={500}
              value={itemImageUrl}
              onChange={(e) => setItemImageUrl(e.target.value)}
              placeholder="Optional custom HTTPS image URL (overrides preset)"
              className="w-full h-9 mt-1.5 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="store-item-desc" className="text-xs font-semibold block">
              Description
            </label>
            <textarea
              id="store-item-desc"
              rows={2}
              maxLength={500}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="Usage instructions, ingredients, or pickup info..."
              className="w-full rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={itemFeatured}
                onChange={(e) => setItemFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Feature at top of Member Store
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={itemActive}
                onChange={(e) => setItemActive(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Active & purchasable
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" size="sm" onClick={() => setItemModalOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton type="submit" variant="primary" size="sm" disabled={savingItem}>
              {savingItem ? 'Saving...' : editingItem ? 'Save Item' : 'Publish to Store'}
            </ActionButton>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
