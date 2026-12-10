import React, { useState } from 'react';
import { CheckCircle2, CreditCard, FileText, Landmark, Wallet } from 'lucide-react';
import { request } from './api';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(value || 0);

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => window.Razorpay ? resolve() : reject(new Error('Razorpay checkout did not load.'));
    script.onerror = () => reject(new Error('Could not load Razorpay checkout. Check your internet connection and try again.'));
    document.body.appendChild(script);
  });
}

function PaymentActions({ order, refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const completed = order.status === 'Completed';
  const method = order.payment_method;
  const paymentStatus = order.payment_status || 'not_due';

  async function payOnline(selectedMethod) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payment = await request(`/api/orders/${order.id}/payment/razorpay/order`, {
        method: 'POST',
        body: JSON.stringify({ method: selectedMethod })
      });
      await loadRazorpayCheckout();
      const checkout = new window.Razorpay({
        key: payment.key_id,
        amount: payment.amount,
        currency: payment.currency,
        name: 'PrintWise AI',
        description: `${selectedMethod === 'upi' ? 'UPI' : 'Net banking'} payment for ${order.order_code}`,
        order_id: payment.razorpay_order_id,
        theme: { color: '#24558a' },
        config: {
          display: {
            blocks: {
              preferred: {
                name: selectedMethod === 'upi' ? 'UPI' : 'Net banking',
                instruments: [{ method: selectedMethod }]
              }
            },
            sequence: ['block.preferred'],
            preferences: { show_default_blocks: false }
          }
        },
        handler: async result => {
          try {
            await request(`/api/orders/${order.id}/payment/razorpay/verify`, {
              method: 'POST',
              body: JSON.stringify(result)
            });
            setNotice('Payment received. The shop owner has been notified.');
            await refresh();
          } catch (verificationError) {
            setError(verificationError.message);
          }
        }
      });
      checkout.open();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function chooseCash() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/api/orders/${order.id}/payment/cod`, { method: 'POST' });
      setNotice('Cash on delivery selected. Pay the shop at pickup.');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!completed) return null;
  return <section className="payment-actions" aria-label={`Payment for ${order.order_code}`}>
    <div><b>Payment</b><span>{paymentStatus === 'paid' ? 'Paid' : paymentStatus === 'cash_due' ? 'Cash due at pickup' : paymentStatus === 'initiated' ? `${method === 'upi' ? 'UPI' : 'Net banking'} checkout started` : 'Due after printing is complete'}</span></div>
    {paymentStatus === 'paid' ? <span className="payment-paid"><CheckCircle2 size={15}/> Payment received</span>
      : paymentStatus === 'cash_due' ? <p className="payment-note">The owner will confirm cash receipt in PrintWise.</p>
      : <div className="payment-choice-buttons">
        <button className="secondary-btn" disabled={busy || (paymentStatus === 'initiated' && method !== 'upi')} onClick={() => payOnline('upi')}><CreditCard size={15}/>{busy ? 'Opening…' : method === 'upi' ? 'Continue with UPI' : 'Pay by UPI'}</button>
        <button className="secondary-btn" disabled={busy || (paymentStatus === 'initiated' && method !== 'netbanking')} onClick={() => payOnline('netbanking')}><Landmark size={15}/>{busy ? 'Opening…' : method === 'netbanking' ? 'Continue with net banking' : 'Pay by net banking'}</button>
        <button className="secondary-btn" disabled={busy || paymentStatus === 'initiated'} onClick={chooseCash}><Wallet size={15}/>Cash on delivery</button>
      </div>}
    {error && <p className="payment-error" role="alert">{error}</p>}
    {notice && <p className="payment-success" role="status">{notice}</p>}
  </section>;
}

function CustomerOrderCard({ order, refresh }) {
  return <article className="customer-order-card">
    <div className="customer-order-heading">
      <div className="order-file"><span className="pdf-icon"><FileText/></span><span><b>{order.document}</b><small>{order.order_code} · {order.shop}</small></span></div>
      <div className="customer-order-total"><b>{money(order.total_cost)}</b><span className={`status ${order.status.toLowerCase()}`}>{order.status}</span></div>
    </div>
    <div className="customer-order-meta">{order.copies} {order.copies === 1 ? 'copy' : 'copies'} · {order.page_count} pages · {order.duplex ? 'Duplex' : 'Single-sided'} · Placed {new Date(order.created_at).toLocaleDateString('en-IN')}</div>
    <PaymentActions order={order} refresh={refresh}/>
  </article>;
}

export function CustomerOrderList({ orders, empty, refresh }) {
  return <div className="customer-order-list">{!orders.length
    ? <div className="panel empty-state"><b>{empty}</b><small>Once an order is placed, you can track its status here.</small></div>
    : orders.map(order => <CustomerOrderCard key={order.id} order={order} refresh={refresh}/>)}</div>;
}
