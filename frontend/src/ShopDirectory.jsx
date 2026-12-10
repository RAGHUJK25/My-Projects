import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, MapPin, Phone, Search, Sparkles, Store } from 'lucide-react';
import { fileUrl, request } from './api';
import InPageMap from './InPageMap';

const CENTERS = {
  college: { latitude: 12.8887621, longitude: 77.5505721, label: 'City Engineering College' },
  banashankari: { latitude: 12.9278196, longitude: 77.5566210, label: 'Banashankari' }
};
const REFERENCE_PHOTOS = {
  copyshop: '/images/printer-one.jpg',
  printing: '/images/shop-printing.jpg',
  stationery: '/images/shop-stationery.jpg'
};

export function ShopPhoto({ shop }) {
  const photos = (shop.images || []).map(image => image.url).filter(Boolean);
  if (!photos.length && shop.image_url) photos.push(shop.image_url);
  const photoKey = photos.join('|');
  const [activeIndex, setActiveIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setActiveIndex(0); setFailed(false); }, [photoKey]);
  const uploadedPhoto = photos.length > 0 && !failed;
  const source = uploadedPhoto ? fileUrl(photos[activeIndex]) : REFERENCE_PHOTOS[shop.category] || REFERENCE_PHOTOS.copyshop;
  return <div className="shop-photo">
    <img src={source} onError={() => setFailed(true)} alt={uploadedPhoto ? `${shop.name} shop photo uploaded by the owner` : `Representative reference image for ${shop.name}; not its storefront`}/>
    {uploadedPhoto && photos.length > 1 && <>
      <button type="button" className="shop-photo-arrow previous" aria-label="Previous shop photo" onClick={() => setActiveIndex(index => (index - 1 + photos.length) % photos.length)}><ArrowLeft size={16}/></button>
      <button type="button" className="shop-photo-arrow next" aria-label="Next shop photo" onClick={() => setActiveIndex(index => (index + 1) % photos.length)}><ArrowRight size={16}/></button>
      <span className="shop-photo-count">{activeIndex + 1} / {photos.length}</span>
    </>}
    {!uploadedPhoto && <span className="representative-photo-label">Reference image · not this shop</span>}
  </div>;
}

function ListingPhotoCredit() {
  return <p className="listing-photo-note">Reference images illustrate shop categories and are not actual storefronts. PrintWise shop owners can upload their own photos.</p>;
}

export default function ShopDirectory() {
  const [shops, setShops] = useState([]);
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('banashankari');
  const [mapShop, setMapShop] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setBusy(true);
      setError('');
      try {
        let { latitude, longitude } = area === 'college'
          ? CENTERS.college
          : CENTERS.banashankari;
        if (area === 'nearby' && navigator.geolocation) {
          const position = await new Promise(resolve => navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 3500 }));
          if (position) {
            latitude = position.coords.latitude;
            longitude = position.coords.longitude;
          }
        }
        const results = await request(`/api/shops?lat=${latitude}&lon=${longitude}`);
        if (active) setShops(results);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setBusy(false);
      }
    }
    load();
    return () => { active = false; };
  }, [area]);

  const directoryShops = shops.filter(shop => shop.can_order);
  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => directoryShops
    .filter(shop => shop.distance_km <= 6)
    .filter(shop => [shop.name, shop.address, shop.area, ...shop.services].join(' ').toLowerCase().includes(normalized)), [directoryShops, area, normalized]);
  const mapTarget = mapShop || filtered[0];

  return <div className="content">
    <div className="page-heading"><div><h1>Print shops near you</h1><p>Browse shops that have been added to PrintWise by their owners.</p></div></div>
    <div className="directory-toolbar">
      <label className="search-field shop-search"><Search size={17}/><input aria-label="Search local print shops" placeholder="Search by shop, service or area" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label className="directory-area"><span>Show shops near</span><select value={area} onChange={event => { setArea(event.target.value); setMapShop(null); }}><option value="banashankari">Banashankari</option><option value="college">City Engineering College</option><option value="nearby">My current location</option></select></label>
    </div>
    {error && <div className="error-box">{error}</div>}
    {mapTarget && <section className="directory-map-panel"><div><span className="map-panel-title"><MapPin size={16}/> In-page map</span><b>{mapTarget.name}</b></div><InPageMap latitude={mapTarget.latitude} longitude={mapTarget.longitude} title={`Map location for ${mapTarget.name}`}/></section>}
    {busy ? <div className="panel empty-state">Finding nearby listings…</div>
      : !filtered.length ? <div className="panel empty-state"><Store size={28}/><b>{directoryShops.length ? 'No nearby shops match your search' : 'No PrintWise shops have been added yet'}</b><small>{directoryShops.length ? 'Try another shop name or search the other area.' : 'Shop listings will appear here after owners register their stores.'}</small></div>
      : <><div className="directory-results-heading"><b>{filtered.length} nearby PrintWise shops</b><span>Only owner-registered shops appear here.</span></div>
        <div className="shop-directory-grid">{filtered.map((shop, index) => {
          return <article className="shop-card" key={shop.id}>
            <ShopPhoto shop={shop}/>
            <div className="shop-card-content">
              <div className="shop-card-title"><div><h2>{shop.name}</h2><span className="shop-distance"><MapPin size={13}/>{shop.distance_km} km away</span></div><span className={`shop-open ${shop.is_open ? '' : 'closed'}`}>{shop.is_open ? 'Open' : 'Closed'}</span></div>
              {index < 3 && !normalized && <span className="suggestion-tag"><Sparkles size={12}/> Nearby suggestion</span>}
              <p className="shop-address">{shop.address}</p>
              {shop.phone && <a className="shop-phone" href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}><Phone size={13}/>{shop.phone}</a>}
              <div className="shop-services">{shop.services.map(service => <span key={service}>{service}</span>)}</div>
              <div className="shop-card-footer"><span>From ₹{shop.bw_price}/B&W page</span><button className="map-card-button" onClick={() => setMapShop(shop)}><MapPin size={14}/> Show on map</button></div>
              {shop.can_order && <button className="shop-order-link" onClick={() => { window.dispatchEvent(new CustomEvent('printwise:navigate', { detail: 'new' })); }}><ArrowRight size={14}/> Start an order</button>}
            </div>
          </article>;
        })}</div>
        <ListingPhotoCredit/>
      </>}
  </div>;
}
