import React, { useEffect, useRef, useState } from 'react';
import { Calculator, CheckCircle2, MapPin, MessageCircle, Send, Sparkles, Store, X } from 'lucide-react';
import { request } from './api';
import InPageMap from './InPageMap';

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const amount = value => currency.format(value || 0);

function ToolHeading({ icon: Icon, title, description }) {
  return <div className="tool-heading"><span className="tool-heading-icon"><Icon size={20}/></span><div><h1>{title}</h1><p>{description}</p></div></div>;
}

export function SavingsCalculator() {
  const [shops, setShops] = useState([]);
  const [shopId, setShopId] = useState('');
  const [pages, setPages] = useState({ color: 0, bw: 0, copies: 1 });
  const [documentName, setDocumentName] = useState('');
  const [duplex, setDuplex] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const shop = shops.find(item => String(item.id) === shopId);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let lat = 12.9255, lon = 77.5667;
        if (navigator.geolocation) {
          const position = await new Promise(resolve => navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 3500 }));
          if (position) {
            lat = position.coords.latitude;
            lon = position.coords.longitude;
          }
        }
        const [shopResults, documents] = await Promise.all([
          request(`/api/shops?lat=${lat}&lon=${lon}`),
          request('/api/documents')
        ]);
        if (!active) return;
        const orderableShops = shopResults.filter(item => item.can_order);
        setShops(orderableShops);
        setShopId(String(orderableShops[0]?.id || ''));
        if (documents[0]) {
          setPages({ color: documents[0].color_pages, bw: documents[0].bw_pages, copies: 1 });
          setDocumentName(documents[0].filename);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setBusy(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  const baseMixedCost = shop
    ? (pages.color * shop.color_price + pages.bw * shop.bw_price) * pages.copies
    : 0;
  const duplexCost = shop ? baseMixedCost * (1 - shop.duplex_discount) : 0;
  const estimatedCost = duplex ? duplexCost : baseMixedCost;
  const allColorCost = shop ? (pages.color + pages.bw) * shop.color_price * pages.copies : 0;
  const savings = allColorCost - estimatedCost;

  function updatePages(field, value, max) {
    const number = Number(value);
    setPages(previous => ({ ...previous, [field]: Math.min(max, Math.max(field === 'copies' ? 1 : 0, Number.isFinite(number) ? number : 0)) }));
  }

  return <div className="content">
    <ToolHeading icon={Calculator} title="Print cost calculator" description="Estimate your cost and see what you could save with black-and-white and duplex printing."/>
    {error && <div className="error-box">{error}</div>}
    <div className="calculator-layout">
      <section className="panel calculator-form">
        <div className="section-title"><div><h3>Your print job</h3><p>{documentName ? `Counts filled from ${documentName}; edit them anytime.` : 'Enter page counts or analyse a PDF to fill them automatically.'}</p></div></div>
        <label>Nearby shop<select value={shopId} onChange={event => setShopId(event.target.value)} disabled={busy || !shops.length}>
          {shops.map(item => <option value={item.id} key={item.id}>{item.name} · ₹{item.bw_price}/B&W page</option>)}
        </select></label>
        <div className="form-three calculator-fields">
          <label>Colour pages<input type="number" min="0" max="10000" value={pages.color} onChange={event => updatePages('color', event.target.value, 10000)}/></label>
          <label>Black & white pages<input type="number" min="0" max="10000" value={pages.bw} onChange={event => updatePages('bw', event.target.value, 10000)}/></label>
          <label>Copies<input type="number" min="1" max="500" value={pages.copies} onChange={event => updatePages('copies', event.target.value, 500)}/></label>
        </div>
        <label className="toggle-row"><span><b>Use duplex printing</b><small>Include this shop's duplex discount in the estimate.</small></span><input type="checkbox" checked={duplex} onChange={event => setDuplex(event.target.checked)}/></label>
        {shop && <><div className="calculator-location"><MapPin size={14}/>{shop.address}</div><InPageMap latitude={shop.latitude} longitude={shop.longitude} title={`Map location for ${shop.name}`}/></>}
      </section>
      <section className="calculator-result">
        {busy ? <div className="panel tool-empty">Preparing calculator…</div> : shop ? <>
          <div className="calculator-total"><span><CheckCircle2 size={16}/> Estimated total</span><strong>{amount(estimatedCost)}</strong><small>For {pages.color + pages.bw} pages · {pages.copies} {pages.copies === 1 ? 'copy' : 'copies'} at {shop.name}</small></div>
          <div className="calculator-savings"><span><Sparkles size={17}/>{savings >= 0 ? 'Compared with all-colour, single-sided printing' : 'Above the all-colour, single-sided baseline'}</span><strong>{amount(Math.abs(savings))}</strong><small>{savings >= 0 ? 'potential savings from your page mix and print settings' : 'additional cost compared with the all-colour baseline'}</small></div>
          <div className="calculator-breakdown"><div><span>Mixed, single-sided</span><b>{amount(baseMixedCost)}</b></div><div><span>Duplex estimate</span><b>{amount(duplexCost)}</b></div><div><span>All-colour baseline</span><b>{amount(allColorCost)}</b></div></div>
          <p className="calculator-note">Estimate uses this shop's listed per-page prices and duplex discount. Binding, delivery, and final shop charges may differ.</p>
        </> : <div className="panel tool-empty"><Store size={26}/><b>No PrintWise shops are available nearby</b><span>Shop prices will appear here after owners register their stores.</span></div>}
      </section>
    </div>
  </div>;
}

export function AssistantWidget({ role }) {
  const owner = role === 'owner';
  const greeting = owner
    ? 'Hi! I can help you manage your shop listing, photo, location, prices, services, and print orders.'
    : 'Hi! I can help with PDF analysis, colour and black-and-white downloads, print estimates, nearby shops, and your orders.';
  const suggestions = owner
    ? ['How do I update my shop listing?', 'How do I handle a new print order?', 'How can I upload a shop photo?']
    : ['How do I download my separated PDFs?', 'How does the savings estimate work?', 'How do I find a nearby print shop?'];
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ role: 'assistant', content: greeting }]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pending, open]);

  async function send(text = draft) {
    const content = text.trim();
    if (!content || pending) return;
    const conversation = [...messages, { role: 'user', content }];
    setMessages(conversation);
    setDraft('');
    setError('');
    setPending(true);
    try {
      const result = await request('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ messages: conversation.slice(-12) })
      });
      setMessages([...conversation, { role: 'assistant', content: result.reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return <>
    {open && <section className="assistant-panel" aria-label={owner ? 'Shop owner assistant' : 'Customer assistant'}>
      <header className="assistant-header"><span className="assistant-avatar"><Sparkles size={18}/></span><div><b>{owner ? 'Shop assistant' : 'PrintWise assistant'}</b><small>{owner ? 'Shop owner support' : 'Customer support'}</small></div><button className="assistant-close" onClick={() => setOpen(false)} aria-label="Close assistant"><X size={18}/></button></header>
      <div className="assistant-messages">{messages.map((message, index) => <div className={`assistant-message ${message.role}`} key={`${index}-${message.role}`}><span>{message.content}</span></div>)}{pending && <div className="assistant-message assistant"><span>Thinking…</span></div>}{error && <div className="assistant-error">{error}</div>}{messages.length === 1 && <div className="assistant-suggestions">{suggestions.map(question => <button key={question} onClick={() => send(question)} disabled={pending}>{question}</button>)}</div>}<div ref={bottomRef}/></div>
      <form className="assistant-compose" onSubmit={event => { event.preventDefault(); send(); }}><input aria-label="Ask the assistant" placeholder="Ask a PrintWise question…" value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000}/><button type="submit" disabled={pending || !draft.trim()} aria-label="Send message"><Send size={17}/></button></form>
      <p className="assistant-privacy">Only your chat and workspace role are shared with the configured AI provider. Never send private documents or passwords.</p>
    </section>}
    <button className={`assistant-launcher ${open ? 'open' : ''}`} onClick={() => setOpen(value => !value)} aria-label={open ? 'Close assistant' : 'Open PrintWise assistant'}><MessageCircle size={19}/><span>{open ? 'Close' : 'Ask PrintWise'}</span></button>
  </>;
}
