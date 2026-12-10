import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Moon, Sun, UserRound } from 'lucide-react';
import { fileUrl, request } from './api';

export default function ProfileSettings({ user, onUpdated, darkMode, onToggleTheme, embedded = false }) {
  const [name, setName] = useState(user.name || '');
  const [image, setImage] = useState(user.image_url || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setName(user.name || '');
    setImage(user.image_url || '');
  }, [user.name, user.image_url]);

  async function saveName(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await request('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: name.trim() })
      });
      onUpdated(updated);
      setNotice('Your profile name was saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const body = new FormData();
      body.append('file', file);
      const updated = await request('/api/profile/image', { method: 'POST', body });
      onUpdated(updated);
      setImage(updated.image_url || '');
      setNotice('Your profile photo was updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  return <div className={`content${embedded ? ' owner-profile-settings' : ''}`}>
    {!embedded && <div className="page-heading"><div><h1>Profile & settings</h1><p>Update your profile and choose how PrintWise looks on this device.</p></div></div>}
    <section className="panel profile-settings-panel">
      <div className="section-title"><div><h3>Your profile</h3><p>Your name and photo appear across your PrintWise workspace.</p></div></div>
      <div className="profile-photo-editor">
        <div className="profile-photo-large">{image ? <img src={fileUrl(image)} alt="Your profile"/> : <UserRound size={32}/>}</div>
        <label className="secondary-btn image-upload-btn"><input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={uploadPhoto}/><Camera size={15}/>{busy ? 'Uploading…' : 'Choose profile photo'}</label>
        <small>JPG, PNG or WebP · maximum 5 MB</small>
      </div>
      <form className="profile-name-form" onSubmit={saveName}>
        <label>Display name<input value={name} onChange={event => setName(event.target.value)} minLength="2" maxLength="120" required/></label>
        <label>Email address<input value={user.email || ''} readOnly aria-readonly="true"/></label>
        <button className="primary-btn" disabled={busy || name.trim().length < 2}>{busy ? 'Saving…' : 'Save profile'} <CheckCircle2 size={16}/></button>
      </form>
      <div className="settings-theme-row"><div><b>Appearance</b><small>Choose light or dark mode for this device.</small></div><button className="secondary-btn" type="button" onClick={onToggleTheme}>{darkMode ? <Sun size={16}/> : <Moon size={16}/>} Switch to {darkMode ? 'light' : 'dark'} mode</button></div>
      {error && <div className="error-box" role="alert">{error}</div>}
      {notice && <div className="settings-success" role="status">{notice}</div>}
    </section>
  </div>;
}
