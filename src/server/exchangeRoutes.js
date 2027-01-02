// Exchange requests: customers ask to exchange a delivered order; admins approve,
// reject, retry the reverse pickup or move the status along. Moved out of server.js
// unchanged; server helpers are passed in by registerExchangeRoutes.
import { FieldValue } from 'firebase-admin/firestore';
import { INTERNAL_STATUS, normalizeShipmentStatus } from '../utils/shipmentStatus.js';
import { EXCHANGE_STATUS, DEFAULT_EXCHANGE_WINDOW_DAYS } from '../utils/exchangeConstants.js';

export function registerExchangeRoutes(app, {
  getTrustedFirestore, requireAuth, requireAdminAuth, sendError, ownsOrder,
  isValidWaybill, createDelhiveryReversePickup
}) {
  // ─── Customer: Submit Exchange Request ────────────────────────────────────
  // BUSINESS RULE: Order MUST be Delivered. Does NOT create reverse pickup!
  app.post(['/api/exchanges/create', '/exchanges/create'], requireAuth, async (req, res) => {
    try {
      const {
        orderId,
        productId,
        requestedSize: reqSize,
        requestedVariant,
        requestedColor: reqColor,
        reason,
        customerMessage,
        unboxingVideoConfirmed
      } = req.body;

      const requestedSize = String(reqSize || requestedVariant?.size || '').trim();
      const requestedColor = String(reqColor || requestedVariant?.color || '').trim();

      if (!orderId || typeof orderId !== 'string' || orderId.length > 128 || orderId.includes('/')) {
        return res.status(400).json({ error: 'Order ID is required.' });
      }
      if (!reason || typeof reason !== 'string') {
        return res.status(400).json({ error: 'Please select an exchange reason.' });
      }
      if (!requestedSize) {
        return res.status(400).json({ error: 'Requested replacement size is required.' });
      }
      if (unboxingVideoConfirmed === false) {
        return res.status(400).json({ error: 'Please confirm that the item is unwashed with tags and unboxing video is available.' });
      }

      const db = getTrustedFirestore();
      const orderDoc = await db.collection('orders').doc(orderId).get();

      if (!orderDoc.exists) {
        return res.status(404).json({ error: 'Order not found.' });
      }

      const orderData = orderDoc.data();

      // 1. Verify customer ownership
      if (!ownsOrder(orderData, req.user) && !req.isAdmin) {
        return res.status(403).json({ error: 'Unauthorized: You can only request exchanges for your own orders.' });
      }

      // 2. Authoritative Delivery Status Check
      const normShipmentStatus = normalizeShipmentStatus(orderData.shipmentStatus || orderData.status, orderData.rawProviderStatusCode);
      const isDelivered = normShipmentStatus === INTERNAL_STATUS.DELIVERED || String(orderData.status || '').toLowerCase() === 'delivered';

      if (!isDelivered) {
        return res.status(400).json({ error: 'Exchanges can only be requested once your order has been safely Delivered.' });
      }

      // 3. Time Window Validation (default 2 days / 48 hours)
      let settingsDoc = null;
      try {
        settingsDoc = await db.collection('settings').doc('storeSettings').get();
      } catch { }
      const storeSettings = settingsDoc?.exists ? settingsDoc.data() : {};
      const windowDays = Number(storeSettings.exchangeWindowDays || DEFAULT_EXCHANGE_WINDOW_DAYS) || 2;
      const windowMs = windowDays * 24 * 60 * 60 * 1000;

      let deliveredTimeMs = null;
      if (orderData.deliveredAt) {
        deliveredTimeMs = orderData.deliveredAt?.toDate ? orderData.deliveredAt.toDate().getTime() : new Date(orderData.deliveredAt).getTime();
      } else if (orderData.updatedAt) {
        deliveredTimeMs = orderData.updatedAt?.toDate ? orderData.updatedAt.toDate().getTime() : new Date(orderData.updatedAt).getTime();
      }

      if (deliveredTimeMs && !isNaN(deliveredTimeMs)) {
        if (Date.now() - deliveredTimeMs > windowMs) {
          return res.status(400).json({
            error: `The ${windowDays * 24}-hour exchange window for this order has expired.`
          });
        }
      }

      // 4. Prevent Duplicate Active Exchange Requests
      const existingSnap = await db.collection('exchangeRequests')
        .where('orderId', '==', orderId)
        .get();

      const activeExisting = existingSnap.docs.find(d => {
        const s = d.data().status;
        return s !== EXCHANGE_STATUS.REJECTED && s !== EXCHANGE_STATUS.CANCELLED && s !== EXCHANGE_STATUS.QC_REJECTED;
      });

      if (activeExisting) {
        return res.status(400).json({
          error: 'An active exchange request already exists for this order. Please track its progress in your profile.'
        });
      }

      // 5. Product and Variant Matching
      const orderItems = Array.isArray(orderData.items) ? orderData.items : [];
      let selectedItem = null;
      if (productId) {
        selectedItem = orderItems.find(it => String(it.id || it.productId) === String(productId));
      }
      if (!selectedItem && orderItems.length > 0) {
        selectedItem = orderItems[0];
      }
      if (!selectedItem) {
        return res.status(400).json({ error: 'No eligible items found in this order.' });
      }

      // Create Exchange Document
      const exchangeCol = db.collection('exchangeRequests');
      const newDocRef = exchangeCol.doc();
      const exchangeId = `EXC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const sanitizedMessage = String(customerMessage || '').replace(/[<>]/g, '').trim().slice(0, 500);

      const exchangePayload = {
        id: exchangeId,
        docId: newDocRef.id,
        orderId,
        userId: req.user.uid,
        userEmail: req.user.email || orderData.userEmail || '',
        userPhone: orderData.shippingAddress?.phone || req.user.phone || '',
        shippingAddress: orderData.shippingAddress || {},
        productId: selectedItem.id || selectedItem.productId || 'default',
        productSlug: selectedItem.slug || selectedItem.id || '',
        productName: selectedItem.name,
        productImage: selectedItem.image || selectedItem.thumbnailUrl || '/images/hero.png',
        currentVariant: {
          size: selectedItem.size || selectedItem.selectedSize || 'N/A',
          color: selectedItem.color || selectedItem.selectedColor || 'Default'
        },
        requestedVariant: {
          size: String(requestedSize).trim(),
          color: requestedColor ? String(requestedColor).trim() : (selectedItem.color || 'Default')
        },
        quantity: 1,
        reason: String(reason).trim().slice(0, 200),
        customerMessage: sanitizedMessage,
        status: EXCHANGE_STATUS.PENDING_ADMIN_REVIEW,
        unboxingVideoConfirmed: true,
        deliveredAt: orderData.deliveredAt || null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        history: [
          {
            status: EXCHANGE_STATUS.PENDING_ADMIN_REVIEW,
            timestamp: new Date().toISOString(),
            actor: 'Customer',
            note: `Exchange request initiated for size ${requestedSize}`
          }
        ]
      };

      await newDocRef.set(exchangePayload);

      // Update order with link to exchange request (ORIGINAL ORDER STATUS REMAINS DELIVERED!)
      await db.collection('orders').doc(orderId).update({
        hasExchangeRequest: true,
        latestExchangeId: exchangeId,
        latestExchangeStatus: EXCHANGE_STATUS.PENDING_ADMIN_REVIEW,
        updatedAt: FieldValue.serverTimestamp()
      });

      // Notify Admin
      try {
        const notifRef = db.collection('notifications').doc();
        await notifRef.set({
          id: notifRef.id,
          type: 'NEW_EXCHANGE_REQUEST',
          title: '🔄 New Exchange Request!',
          message: `Order #${orderId.substring(0, 8)}: Exchange requested for ${selectedItem.name} (New Size: ${requestedSize})`,
          orderId,
          exchangeId,
          customerName: orderData.shippingAddress?.fullName || 'Customer',
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      } catch (nErr) {
        console.warn('Admin notification creation warning:', nErr.message);
      }

      // Add In-App Customer Notification
      try {
        const custNotifRef = db.collection('customerNotifications').doc();
        await custNotifRef.set({
          id: custNotifRef.id,
          userId: req.user.uid,
          orderId,
          exchangeId,
          type: 'EXCHANGE_SUBMITTED',
          title: 'Exchange Request Under Review',
          message: `Your exchange request for Order #${orderId} has been received. Our team will review and approve pickup within 24 hours.`,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      } catch (cnErr) {
        console.warn('Customer notification creation warning:', cnErr.message);
      }

      console.log(`[Exchange] Created request ${exchangeId} for Order ${orderId} | Status: PENDING_ADMIN_REVIEW`);

      return res.status(201).json({
        success: true,
        exchangeId,
        status: EXCHANGE_STATUS.PENDING_ADMIN_REVIEW,
        message: 'Exchange request submitted successfully. Our team will review your request and schedule your pickup.'
      });
    } catch (error) {
      return sendError(res, error, 'Submit exchange', 'Unable to submit exchange request.');
    }
  });

  // ─── Customer: Get My Exchanges ───────────────────────────────────────────
  app.get(['/api/exchanges/my-exchanges', '/exchanges/my-exchanges'], requireAuth, async (req, res) => {
    try {
      const db = getTrustedFirestore();
      const snap = await db.collection('exchangeRequests')
        .where('userId', '==', req.user.uid)
        .get();

      const exchanges = snap.docs.map(d => ({
        docId: d.id,
        ...d.data(),
        createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt,
        updatedAt: d.data().updatedAt?.toDate ? d.data().updatedAt.toDate().toISOString() : d.data().updatedAt
      }));

      exchanges.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      res.json({ success: true, exchanges });
    } catch (error) {
      console.error('Fetch my exchanges error:', error);
      res.status(500).json({ error: 'Failed to retrieve exchange requests.' });
    }
  });

  // ─── Admin: List All Exchange Requests ────────────────────────────────────
  app.get(['/api/exchanges/admin/list', '/exchanges/admin/list'], requireAdminAuth, async (req, res) => {
    try {
      const db = getTrustedFirestore();
      const snap = await db.collection('exchangeRequests').get();

      const list = snap.docs.map(d => ({
        docId: d.id,
        ...d.data(),
        createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : d.data().createdAt,
        updatedAt: d.data().updatedAt?.toDate ? d.data().updatedAt.toDate().toISOString() : d.data().updatedAt
      }));

      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      res.json({ success: true, exchanges: list });
    } catch (error) {
      console.error('Admin list exchanges error:', error);
      res.status(500).json({ error: 'Failed to load exchange requests.' });
    }
  });

  // Helper to locate exchange document by documentId, fallbackDocId, or business ID
  async function findAdminExchangeDoc(db, exchangeId, fallbackDocId = null) {
    if (!exchangeId && !fallbackDocId) return null;
    if (fallbackDocId) {
      try {
        const snap = await db.collection('exchangeRequests').doc(String(fallbackDocId)).get();
        if (snap.exists) return { ref: snap.ref, data: snap.data(), id: snap.id };
      } catch (_) { }
    }
    if (exchangeId) {
      try {
        const directSnap = await db.collection('exchangeRequests').doc(String(exchangeId)).get();
        if (directSnap.exists) return { ref: directSnap.ref, data: directSnap.data(), id: directSnap.id };
      } catch (_) { }

      try {
        const q1 = await db.collection('exchangeRequests').where('id', '==', String(exchangeId)).limit(1).get();
        if (!q1.empty) return { ref: q1.docs[0].ref, data: q1.docs[0].data(), id: q1.docs[0].id };
      } catch (_) { }

      try {
        const q2 = await db.collection('exchangeRequests').where('docId', '==', String(exchangeId)).limit(1).get();
        if (!q2.empty) return { ref: q2.docs[0].ref, data: q2.docs[0].data(), id: q2.docs[0].id };
      } catch (_) { }
    }
    return null;
  }

  // ─── Admin: Approve Exchange Request ──────────────────────────────────────
  // BUSINESS RULE: Sets status to APPROVED and schedules Delhivery reverse pickup (2-3 working days)
  app.post(['/api/exchanges/admin/approve', '/exchanges/admin/approve'], requireAdminAuth, async (req, res) => {
    try {
      const { exchangeId, fallbackDocId } = req.body;
      if (!exchangeId && !fallbackDocId) return res.status(400).json({ error: 'Exchange ID required.' });

      const db = getTrustedFirestore();
      const found = await findAdminExchangeDoc(db, exchangeId, fallbackDocId);
      if (!found) {
        return res.status(404).json({ error: `Exchange #${exchangeId || fallbackDocId} not found in database.` });
      }

      const { ref: docRef, data: exchangeData, id: resolvedDocId } = found;

      // Check inventory stock for requested replacement size
      let stockWarning = null;
      try {
        if (exchangeData.productId && exchangeData.requestedVariant?.size) {
          const prodDoc = await db.collection('products').doc(String(exchangeData.productId)).get();
          if (prodDoc.exists) {
            const variants = prodDoc.data().variants || [];
            const matchedVariant = variants.find(v => String(v.size || '').toLowerCase() === String(exchangeData.requestedVariant.size).toLowerCase());
            const availStock = parseInt(matchedVariant?.stock ?? matchedVariant?.quantity ?? 0, 10);
            if (availStock <= 0) {
              stockWarning = `Requested size ${exchangeData.requestedVariant.size} shows 0 stock in catalog.`;
            }
          }
        }
      } catch (stockCheckErr) {
        console.warn('Inventory check warning:', stockCheckErr.message);
      }

      // Load original order for pickup details
      let orderData = {};
      if (exchangeData.orderId) {
        try {
          const orderDoc = await db.collection('orders').doc(exchangeData.orderId).get();
          if (orderDoc.exists) orderData = orderDoc.data();
        } catch (orderErr) {
          console.warn('Load order note:', orderErr.message);
        }
      }

      const newStatus = 'APPROVED';

      const history = Array.isArray(exchangeData.history) ? [...exchangeData.history] : [];
      history.push({
        status: newStatus,
        timestamp: new Date().toISOString(),
        actor: req.user?.email || 'Admin',
        note: 'Exchange request approved by Admin.'
      });

      const updateData = {
        status: newStatus,
        adminDecision: 'APPROVED',
        approvedAt: FieldValue.serverTimestamp(),
        approvedBy: req.user?.email || 'Admin',
        history,
        updatedAt: FieldValue.serverTimestamp()
      };

      await docRef.update(updateData);

      // Update parent order reference
      if (exchangeData.orderId) {
        try {
          await db.collection('orders').doc(exchangeData.orderId).update({
            latestExchangeStatus: newStatus,
            updatedAt: FieldValue.serverTimestamp()
          });
        } catch (orderErr) {
          console.warn('Parent order update note:', orderErr.message);
        }
      }

      // Notify Customer In-App
      try {
        const custNotifRef = db.collection('customerNotifications').doc();
        await custNotifRef.set({
          id: custNotifRef.id,
          userId: exchangeData.userId || exchangeData.userUid,
          orderId: exchangeData.orderId,
          exchangeId: exchangeData.id || resolvedDocId,
          type: 'EXCHANGE_APPROVED',
          title: 'Exchange Request Approved! 🎉',
          message: `Your exchange request #${exchangeData.id || resolvedDocId} for Order #${exchangeData.orderId} has been approved by admin.`,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      } catch (notifErr) {
        console.warn('Customer notification note:', notifErr.message);
      }

      console.log(`[ADMIN EXCHANGE] Exchange #${exchangeId || resolvedDocId} approved with status APPROVED`);

      res.json({
        success: true,
        exchangeId: exchangeData.id || resolvedDocId,
        status: newStatus,
        stockWarning,
        message: 'Exchange request approved successfully.'
      });
    } catch (error) {
      return sendError(res, error, 'Approve exchange', 'Unable to approve the exchange request.');
    }
  });

  // ─── Admin: Reject Exchange Request ───────────────────────────────────────
  // BUSINESS RULE: Mandatory rejection reason. NO reverse pickup created!
  app.post(['/api/exchanges/admin/reject', '/exchanges/admin/reject'], requireAdminAuth, async (req, res) => {
    try {
      const { exchangeId, reason } = req.body || {};
      if (!exchangeId) return res.status(400).json({ error: 'Exchange ID required.' });
      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        return res.status(400).json({ error: 'Please provide a clear rejection reason.' });
      }

      const db = getTrustedFirestore();
      const snap = await db.collection('exchangeRequests').where('id', '==', exchangeId).limit(1).get();
      if (snap.empty) {
        return res.status(404).json({ error: 'Exchange request not found.' });
      }

      const docRef = snap.docs[0].ref;
      const exchangeData = snap.docs[0].data();

      const cleanReason = String(reason).trim().slice(0, 500);
      const history = Array.isArray(exchangeData.history) ? [...exchangeData.history] : [];
      history.push({
        status: EXCHANGE_STATUS.REJECTED,
        timestamp: new Date().toISOString(),
        actor: 'Admin',
        note: `Rejected by admin: ${cleanReason}`
      });

      await docRef.update({
        status: EXCHANGE_STATUS.REJECTED,
        adminDecision: 'REJECTED',
        rejectionReason: cleanReason,
        rejectedAt: FieldValue.serverTimestamp(),
        rejectedBy: req.user?.email || 'Admin',
        history,
        updatedAt: FieldValue.serverTimestamp()
      });

      // Update order reference
      await db.collection('orders').doc(exchangeData.orderId).update({
        latestExchangeStatus: EXCHANGE_STATUS.REJECTED,
        updatedAt: FieldValue.serverTimestamp()
      });

      // In-App Notification to Customer
      try {
        const custNotifRef = db.collection('customerNotifications').doc();
        await custNotifRef.set({
          id: custNotifRef.id,
          userId: exchangeData.userId,
          orderId: exchangeData.orderId,
          exchangeId: exchangeData.id,
          type: 'EXCHANGE_REJECTED',
          title: 'Exchange Request Update',
          message: `Your exchange request was not approved. Reason: ${cleanReason}`,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      } catch { }

      res.json({
        success: true,
        status: EXCHANGE_STATUS.REJECTED,
        message: 'Exchange request rejected. Customer has been notified.'
      });
    } catch (error) {
      return sendError(res, error, 'Reject exchange', 'Unable to reject the exchange request.');
    }
  });

  // ─── Admin: Retry Reverse Pickup ──────────────────────────────────────────
  app.post(['/api/exchanges/admin/retry-reverse-pickup', '/exchanges/admin/retry-reverse-pickup'], requireAdminAuth, async (req, res) => {
    try {
      const { exchangeId } = req.body;
      if (!exchangeId) return res.status(400).json({ error: 'Exchange ID required.' });

      const db = getTrustedFirestore();
      const snap = await db.collection('exchangeRequests').where('id', '==', exchangeId).limit(1).get();
      if (snap.empty) return res.status(404).json({ error: 'Exchange request not found.' });

      const docRef = snap.docs[0].ref;
      const exchangeData = snap.docs[0].data();

      const orderDoc = await db.collection('orders').doc(exchangeData.orderId).get();
      const orderData = orderDoc.exists ? orderDoc.data() : {};

      const pickupResult = await createDelhiveryReversePickup(orderData, exchangeData);
      if (!pickupResult || !pickupResult.waybill) {
        return res.status(502).json({ error: 'Delhivery reverse pickup creation failed. Please check pincode/serviceability.' });
      }

      const history = Array.isArray(exchangeData.history) ? [...exchangeData.history] : [];
      history.push({
        status: EXCHANGE_STATUS.REVERSE_PICKUP_CREATED,
        timestamp: new Date().toISOString(),
        actor: 'Admin',
        note: `Delhivery reverse pickup scheduled on retry (AWB: ${pickupResult.waybill})`
      });

      await docRef.update({
        status: EXCHANGE_STATUS.REVERSE_PICKUP_CREATED,
        reversePickupAwb: pickupResult.waybill,
        reversePickupStatus: 'SCHEDULED',
        reversePickupTrackingUrl: pickupResult.trackingUrl,
        history,
        updatedAt: FieldValue.serverTimestamp()
      });

      res.json({
        success: true,
        status: EXCHANGE_STATUS.REVERSE_PICKUP_CREATED,
        reversePickupAwb: pickupResult.waybill,
        message: `Reverse pickup scheduled! AWB: ${pickupResult.waybill}`
      });
    } catch (error) {
      return sendError(res, error, 'Retry reverse pickup', 'Unable to schedule the reverse pickup.');
    }
  });

  // ─── Admin: Advance Exchange Status ───────────────────────────────────────
  app.post(['/api/exchanges/admin/update-status', '/exchanges/admin/update-status'], requireAdminAuth, async (req, res) => {
    try {
      const { exchangeId, nextStatus, replacementAwb, note } = req.body || {};
      if (!exchangeId || !nextStatus) {
        return res.status(400).json({ error: 'Exchange ID and next status are required.' });
      }
      if (!Object.values(EXCHANGE_STATUS).includes(nextStatus)) {
        return res.status(422).json({ error: `Unsupported exchange status "${String(nextStatus).slice(0, 40)}".` });
      }
      if (replacementAwb && !isValidWaybill(String(replacementAwb).trim())) {
        return res.status(422).json({ error: 'Replacement AWB must be a valid waybill number.' });
      }

      const db = getTrustedFirestore();
      const snap = await db.collection('exchangeRequests').where('id', '==', exchangeId).limit(1).get();
      if (snap.empty) return res.status(404).json({ error: 'Exchange request not found.' });

      const docRef = snap.docs[0].ref;
      const exchangeData = snap.docs[0].data();

      const history = Array.isArray(exchangeData.history) ? [...exchangeData.history] : [];
      history.push({
        status: nextStatus,
        timestamp: new Date().toISOString(),
        actor: 'Admin',
        note: note ? String(note).slice(0, 500) : `Status updated to ${nextStatus}`
      });

      const updateData = {
        status: nextStatus,
        history,
        updatedAt: FieldValue.serverTimestamp()
      };

      if (replacementAwb) {
        updateData.replacementAwb = replacementAwb.trim();
        updateData.replacementTrackingUrl = `https://www.delhivery.com/track/package/${replacementAwb.trim()}`;
      }

      if (nextStatus === EXCHANGE_STATUS.COMPLETED) {
        updateData.completedAt = FieldValue.serverTimestamp();
      }

      await docRef.update(updateData);

      // Notify Customer on milestone changes
      try {
        let notifTitle = 'Exchange Status Update';
        let notifMsg = `Your exchange status for Order #${exchangeData.orderId} is now ${nextStatus}.`;

        if (nextStatus === EXCHANGE_STATUS.PICKED_UP) {
          notifTitle = 'Garment Picked Up';
          notifMsg = 'Your garment has been picked up by the courier agent and is en route to our warehouse.';
        } else if (nextStatus === EXCHANGE_STATUS.RECEIVED) {
          notifTitle = 'Product Received at Warehouse';
          notifMsg = 'Your returned garment has arrived at our warehouse and is undergoing quality inspection.';
        } else if (nextStatus === EXCHANGE_STATUS.REPLACEMENT_SHIPPED) {
          notifTitle = 'Replacement Dispatched!';
          notifMsg = `Your replacement size has been shipped via Delhivery! Tracking AWB: ${replacementAwb || 'Updated'}.`;
        } else if (nextStatus === EXCHANGE_STATUS.COMPLETED) {
          notifTitle = 'Exchange Completed';
          notifMsg = 'Your exchange process is complete. Thank you for shopping with Brother\'s Outfit Gallery!';
        }

        const custNotifRef = db.collection('customerNotifications').doc();
        await custNotifRef.set({
          id: custNotifRef.id,
          userId: exchangeData.userId,
          orderId: exchangeData.orderId,
          exchangeId: exchangeData.id,
          type: nextStatus,
          title: notifTitle,
          message: notifMsg,
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      } catch { }

      res.json({ success: true, status: nextStatus });
    } catch (error) {
      return sendError(res, error, 'Update exchange status', 'Unable to update the exchange status.');
    }
  });
}
