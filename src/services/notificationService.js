import { collection, doc, query, orderBy, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';
import { getBackendUrl } from '../utils/apiConfig';

const NOTIFICATIONS_COLLECTION = 'notifications';

/**
 * Trigger an admin notification when an order is created
 * @param {string} orderId 
 * @param {Object} orderPayload 
 */
export const createAdminOrderNotification = async (orderId) => {
  // The server records the admin notification when it creates the order; this
  // only asks it to (re)send the admin email, which it does at most once.
  try {
    const { auth } = await import('../firebase/firebaseAuth');
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch(`${getBackendUrl()}/api/notifications/send-admin-alert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId })
    });
  } catch (e) {
    console.warn('Backend admin alert call warning:', e.message);
  }
};


/**
 * Subscribe to real-time admin notifications
 * @param {Function} callback 
 * @returns {Function} Unsubscribe function
 */
export const subscribeAdminNotifications = (callback) => {
  try {
    const q = query(
      collection(db, NOTIFICATIONS_COLLECTION),
      orderBy('createdAt', 'desc')
    );

    return onSnapshot(q, (snapshot) => {
      const notifs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(notifs);
    }, (error) => {
      console.warn('Notifications real-time listener error:', error.message);
      callback([]);
    });
  } catch (err) {
    console.error('Error subscribing to notifications:', err);
    return () => {};
  }
};

/**
 * Mark a single notification as read
 * @param {string} notifId 
 */
export const markNotificationAsRead = async (notifId) => {
  try {
    const docRef = doc(db, NOTIFICATIONS_COLLECTION, notifId);
    await updateDoc(docRef, { read: true });
  } catch (err) {
    console.error('Error marking notification read:', err);
  }
};

/**
 * Mark all admin notifications as read
 */
export const markAllNotificationsAsRead = async (notifications) => {
  try {
    const unread = notifications.filter(n => !n.read);
    const promises = unread.map(n => updateDoc(doc(db, NOTIFICATIONS_COLLECTION, n.id), { read: true }));
    await Promise.all(promises);
  } catch (err) {
    console.error('Error marking all notifications read:', err);
  }
};
