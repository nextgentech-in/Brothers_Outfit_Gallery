import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminProducts, deactivateProduct, deleteProduct, toggleProductTrending } from '../../services/adminService';
import { getProductDisplayMode, isProductWebsiteVisible, PRODUCT_DISPLAY_MODE } from '../../utils/productUtils';
import { useAdminUI } from '../../context/AdminUIContext';
import AdminProductForm from './AdminProductForm';
import './AdminProducts.css';

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'trending' | 'sale' | 'inactive'
  const [togglingId, setTogglingId] = useState(null);
  const [previewImageModal, setPreviewImageModal] = useState(null);
  const [editModalProductId, setEditModalProductId] = useState(null);
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const { showToast, showConfirm } = useAdminUI();

  const getProductImage = (p) => {
    if (p.thumbnailUrl && typeof p.thumbnailUrl === 'string' && p.thumbnailUrl.trim()) return p.thumbnailUrl;
    if (p.image && typeof p.image === 'string' && p.image.trim()) return p.image;
    if (Array.isArray(p.images) && p.images.length > 0) {
      const first = p.images[0];
      if (typeof first === 'string' && first.trim()) return first;
      if (first && typeof first.url === 'string' && first.url.trim()) return first.url;
    }
    return '/images/hero.png';
  };

  const fetchProducts = async () => {
    setLoading(true);
    const data = await getAdminProducts();
    setProducts(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleToggleTrending = async (id, currentStatus) => {
    const newStatus = !currentStatus;
    setTogglingId(id);
    // Optimistic UI update
    setProducts(prev => prev.map(p => p.id === id ? { ...p, isTrending: newStatus } : p));
    try {
      await toggleProductTrending(id, newStatus);
      showToast(newStatus ? 'Product marked as Trending!' : 'Product removed from Trending.', 'success');
    } catch (err) {
      console.error('Failed to toggle trending status:', err);
      // Rollback on error
      setProducts(prev => prev.map(p => p.id === id ? { ...p, isTrending: currentStatus } : p));
      showToast('Failed to update trending status. Please check your connection.', 'error', 7000, {
        label: 'Retry',
        onClick: () => handleToggleTrending(id, currentStatus)
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeactivate = async (id) => {
    const confirmed = await showConfirm({
      title: 'Deactivate Product',
      message: 'Are you sure you want to deactivate this product? It will be hidden from customer storefront.',
      confirmText: 'Deactivate',
      cancelText: 'Cancel'
    });

    if (confirmed) {
      const previousProducts = [...products];
      // Optimistic UI update
      setProducts(prev => prev.map(p => p.id === id ? { ...p, active: false } : p));
      showToast('Product deactivated successfully.', 'success');

      try {
        await deactivateProduct(id);
      } catch (err) {
        console.error('Failed to deactivate product:', err);
        // Rollback on error
        setProducts(previousProducts);
        showToast(`Failed to deactivate product: ${err.message || 'Server error'}`, 'error', 7000, {
          label: 'Retry',
          onClick: () => handleDeactivate(id)
        });
      }
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await showConfirm({
      title: 'Remove Product',
      message: 'Remove this product from the catalog and delete its unused ImageKit images?',
      confirmText: 'Remove Product',
      cancelText: 'Cancel',
      isDestructive: true
    });

    if (!confirmed) return;
    // Take it off the list straight away; put it back if the server refuses.
    const removed = products.find(p => p.id === id);
    setProducts(prev => prev.filter(p => p.id !== id));
    showToast('Removing product…', 'info');
    try {
      const result = await deleteProduct(id);
      const failed = result.imageCleanup?.filter(item => item.status === 'failed').length || 0;
      showToast(failed ? `Product removed; ${failed} ImageKit image(s) need cleanup.` : 'Product and unused ImageKit images removed.', failed ? 'error' : 'success');
    } catch (err) {
      if (removed) setProducts(prev => (prev.some(p => p.id === id) ? prev : [removed, ...prev]));
      showToast(`Could not remove the product: ${err.message}`, 'error', 7000);
    }
    fetchProducts();
  };

  // Counts for filter pills
  const trendingCount = products.filter(p => p.isTrending === true).length;
  const saleCount = products.filter(p => p.offerEnabled === true).length;
  const posOnlyCount = products.filter(p => p.active !== false && getProductDisplayMode(p) === PRODUCT_DISPLAY_MODE.POS_ONLY).length;
  const posAndWebCount = products.filter(p => isProductWebsiteVisible(p)).length;
  const inactiveCount = products.filter(p => p.active === false).length;

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.sku?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.barcode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.categoryId?.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (filterType === 'pos_only') return p.active !== false && getProductDisplayMode(p) === PRODUCT_DISPLAY_MODE.POS_ONLY;
    if (filterType === 'pos_website') return isProductWebsiteVisible(p);
    if (filterType === 'trending') return p.isTrending === true;
    if (filterType === 'sale') return p.offerEnabled === true;
    if (filterType === 'inactive') return p.active === false;
    return true;
  });

  return (
    <div className="admin-products">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Products</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '13px' }}>
            Manage catalog, pricing, inventory stock and homepage trending placement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsAddingProduct(true)}
          className="admin-btn-primary"
        >
          + ADD PRODUCT
        </button>
      </div>

      <div className="admin-products-controls" style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <input 
            type="text" 
            placeholder="Search products by name, SKU or category..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="admin-search-input"
            style={{ flex: 1, minWidth: '260px' }}
          />

          {/* Quick Filter Pills */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setFilterType('all')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'all' ? '1px solid #0f172a' : '1px solid #cbd5e1',
                background: filterType === 'all' ? '#0f172a' : '#ffffff',
                color: filterType === 'all' ? '#ffffff' : '#334155',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              All ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('pos_only')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'pos_only' ? '1px solid #0284c7' : '1px solid #cbd5e1',
                background: filterType === 'pos_only' ? '#e0f2fe' : '#ffffff',
                color: filterType === 'pos_only' ? '#0369a1' : '#334155',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              POS Only ({posOnlyCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('pos_website')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'pos_website' ? '1px solid #16a34a' : '1px solid #cbd5e1',
                background: filterType === 'pos_website' ? '#dcfce7' : '#ffffff',
                color: filterType === 'pos_website' ? '#15803d' : '#334155',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              POS + Website ({posAndWebCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('trending')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'trending' ? '1px solid #f59e0b' : '1px solid #cbd5e1',
                background: filterType === 'trending' ? '#fef3c7' : '#ffffff',
                color: filterType === 'trending' ? '#b45309' : '#334155',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              🔥 Trending ({trendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('sale')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'sale' ? '1px solid #dc2626' : '1px solid #cbd5e1',
                background: filterType === 'sale' ? '#fee2e2' : '#ffffff',
                color: filterType === 'sale' ? '#b91c1c' : '#334155',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              🏷️ Sale ({saleCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('inactive')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: filterType === 'inactive' ? '1px solid #64748b' : '1px solid #cbd5e1',
                background: filterType === 'inactive' ? '#f1f5f9' : '#ffffff',
                color: filterType === 'inactive' ? '#0f172a' : '#64748b',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Inactive ({inactiveCount})
            </button>
          </div>
        </div>
      </div>

      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th>CATEGORY</th>
              <th>MRP</th>
              <th>SALE PRICE</th>
              <th>SIZES</th>
              <th>TOTAL STOCK</th>
              <th>TRENDING</th>
              <th>SALE</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="10" style={{textAlign: 'center', padding: '40px'}}>Loading products...</td></tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan="10" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                  {filterType === 'trending' ? 'No products currently marked as Trending. Click "+ Add to Trending" on any product below!' : 'No products found.'}
                </td>
              </tr>
            ) : filteredProducts.map(p => {
              const activeMrp = p.mrp || p.compareAtPrice || 0;
              const activeSalePrice = p.salePrice || p.price || 0;
              const hasDiscount = activeMrp > activeSalePrice;
              const discount = hasDiscount ? Math.round(((activeMrp - activeSalePrice) / activeMrp) * 100) : 0;
              
              // Evaluate dynamic sizes directly from attached variants
              let sizesDisplay = "-";
              if (p.variants && p.variants.length > 0) {
                 const uniqueSizes = [...new Set(p.variants.map(v => v.size))];
                 sizesDisplay = uniqueSizes.join(', ');
              } else if (p.sizes?.length > 0) {
                 sizesDisplay = p.sizes.join(', ');
              }

              // Evaluate dynamic Stock from attached variants inherently overriding raw product level properties natively
              let totalStock = p.stock || 0;
              if (p.variants && p.variants.length > 0) {
                  totalStock = p.variants.reduce((acc, v) => acc + (parseInt(v.stock, 10) || 0), 0);
              }

              return (
                <tr key={p.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div 
                        className="admin-table-img-wrap"
                        title="Click to view full image"
                        onClick={() => setPreviewImageModal({ url: getProductImage(p), name: p.name || 'Product Image' })}
                        style={{
                          width: '48px',
                          height: '48px',
                          minWidth: '48px',
                          borderRadius: '8px',
                          overflow: 'hidden',
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <img 
                          src={getProductImage(p)} 
                          alt={p.name} 
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          onError={(e) => { e.target.src = '/images/hero.png'; }}
                        />
                      </div>
                      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div className="admin-table-product-name" style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                          {(p.name || 'Unnamed').replace(/\s*\(\d+\)$/, '')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span 
                            title={`Unique Product ID: ${p.id} (Click to copy)`}
                            onClick={() => {
                              navigator.clipboard?.writeText(p.id);
                              showToast(`Copied Product ID: ${p.id}`, 'info');
                            }}
                            style={{ 
                              background: '#f1f5f9', 
                              padding: '2px 6px', 
                              borderRadius: '4px', 
                              fontSize: '11px', 
                              fontFamily: 'monospace', 
                              fontWeight: 700, 
                              color: '#334155',
                              border: '1px solid #cbd5e1',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px'
                            }}
                          >
                            <span>ID: #{p.id ? (p.id.length > 10 ? `${p.id.slice(0, 8)}…` : p.id) : 'N/A'}</span>
                            <span style={{ fontSize: '10px', opacity: 0.7 }}>📋</span>
                          </span>
                          <span className="admin-table-sku" style={{ fontSize: '11px', color: '#64748b' }}>Barcode: {p.barcode || '—'}</span>
                          {p.sku ? (
                            <span className="admin-table-sku" style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                              SKU: {p.sku}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{p.category || p.categoryId || 'N/A'}</td>
                  <td className="admin-table-mrp">
                    {activeMrp ? `₹${activeMrp.toLocaleString('en-IN')}` : '-'}
                  </td>
                  <td className="admin-table-sale-price">
                    {activeSalePrice ? `₹${activeSalePrice.toLocaleString('en-IN')}` : '-'}
                    {hasDiscount && <div className="admin-discount-badge">{discount}% OFF</div>}
                  </td>
                  <td>{sizesDisplay}</td>
                  <td>
                    <span className={`admin-stock-badge ${totalStock === 0 ? 'stock-out' : (totalStock <= 5 ? 'stock-low' : 'stock-in')}`}>
                      {totalStock}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={togglingId === p.id}
                      onClick={() => handleToggleTrending(p.id, p.isTrending)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '20px',
                        border: p.isTrending ? '1px solid #f59e0b' : '1px solid #cbd5e1',
                        background: p.isTrending ? '#fef3c7' : '#ffffff',
                        color: p.isTrending ? '#b45309' : '#64748b',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: togglingId === p.id ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.15s ease'
                      }}
                      title={p.isTrending ? "Click to remove from Trending" : "Click to feature in Trending"}
                    >
                      {togglingId === p.id ? '...' : (p.isTrending ? '🔥 Trending' : '+ Add')}
                    </button>
                  </td>
                  <td>
                    {p.offerEnabled ? <span className="admin-badge admin-badge--sale">Active</span> : <span className="admin-badge admin-badge--neutral">None</span>}
                  </td>
                  <td>
                    {p.active === false ? (
                      <span className="admin-badge admin-badge--inactive">Inactive</span>
                    ) : isProductWebsiteVisible(p) ? (
                      <span className="admin-badge admin-badge--active">POS + Website</span>
                    ) : (
                      <span
                        className="admin-badge"
                        style={{ background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' }}
                      >
                        POS Only
                      </span>
                    )}
                  </td>
                  <td className="admin-table-actions">
                    <button
                      type="button"
                      onClick={() => setEditModalProductId(p.id)}
                      className="admin-action-btn edit"
                    >
                      EDIT
                    </button>
                    {p.active ? (
                        <button onClick={() => handleDeactivate(p.id)} className="admin-action-btn deactivate">DEACTIVATE</button>
                    ) : (
                        <button onClick={() => handleDelete(p.id)} className="admin-action-btn delete">DELETE</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {previewImageModal && (
        <div 
          onClick={() => setPreviewImageModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999999,
            padding: '20px'
          }}
        >
          <div 
            onClick={e => e.stopPropagation()} 
            style={{ 
              background: '#ffffff', 
              padding: '16px', 
              borderRadius: '12px', 
              maxWidth: '480px', 
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>{previewImageModal.name}</div>
              <button 
                onClick={() => setPreviewImageModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>
            <img 
              src={previewImageModal.url} 
              alt={previewImageModal.name} 
              style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '8px' }}
              onError={(e) => { e.target.src = '/images/hero.png'; }}
            />
          </div>
        </div>
      )}
      {/* Single-window Edit / Add Product Modal */}
      {(editModalProductId || isAddingProduct) && (
        <div
          className="admin-product-modal-overlay"
          onClick={() => {
            setEditModalProductId(null);
            setIsAddingProduct(false);
          }}
        >
          <div
            className="admin-product-modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="admin-product-modal-topbar">
              <span className="admin-product-modal-title">
                {editModalProductId ? 'Edit Product' : 'Add New Product'}
              </span>
              <button
                type="button"
                className="admin-product-modal-close"
                onClick={() => {
                  setEditModalProductId(null);
                  setIsAddingProduct(false);
                }}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="admin-product-modal-content">
              <AdminProductForm
                modalProductId={editModalProductId}
                isModal={true}
                onClose={() => {
                  setEditModalProductId(null);
                  setIsAddingProduct(false);
                }}
                onSaved={() => {
                  setEditModalProductId(null);
                  setIsAddingProduct(false);
                  fetchProducts();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
