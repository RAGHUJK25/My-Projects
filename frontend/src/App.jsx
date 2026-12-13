import React,{useEffect,useRef,useState} from 'react';
import {request,auth,fileUrl,downloadFile,fetchFile} from './api';
import {Printer,ArrowRight,FileUp,MapPin,Clock3,LogOut,LayoutDashboard,Package,Settings,Plus,CheckCircle2,FileText,Wallet,TrendingDown,Store,ChevronLeft,ChevronRight,RefreshCw,Download,Calculator,X,Bell,Moon,Sun,Search,UserRound,Sparkles,Trash2,Eye,Pencil} from 'lucide-react';
import {AssistantWidget,SavingsCalculator} from './CustomerTools';
import ShopDirectory,{ShopPhoto} from './ShopDirectory';
import ProfileSettings from './ProfileSettings';
import {CustomerOrderList} from './OrderComponents';
import './print-ready.css';

const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n||0);
const statusClass=s=>(s||'pending').toLowerCase();
const printableFileTypes='.pdf,.jpg,.jpeg,.png,.webp,.bmp,.gif,.tif,.tiff,.txt,.md,.log,.csv,.tsv,.json,.xml,.yaml,.yml,.docx,.xlsx,.pptx';
function App(){
 const [user,setUser]=useState(null),[role,setRole]=useState(''),[screen,setScreen]=useState(()=>new URLSearchParams(window.location.search).has('reset_token')?'reset':'home'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const resetToken=new URLSearchParams(window.location.search).get('reset_token');
 const [darkMode,setDarkMode]=useState(()=>localStorage.getItem('pw_theme')==='dark');
 useEffect(()=>{document.documentElement.dataset.theme=darkMode?'dark':'light';localStorage.setItem('pw_theme',darkMode?'dark':'light')},[darkMode]);
 useEffect(()=>{const t=localStorage.getItem('pw_token');if(t&&!resetToken)request('/api/auth/me').then(u=>{setUser(u);setRole(u.role);setScreen('dashboard')}).catch(()=>localStorage.removeItem('pw_token'))},[]);
 const signout=()=>{localStorage.removeItem('pw_token');setUser(null);setRole('');setScreen('home')};
 const enter=(r)=>{setRole(r);setScreen('auth');setError('')};
 const complete=(data)=>{localStorage.setItem('pw_token',data.access_token);setUser(data.user);setScreen('dashboard')};
 if(user) return <Dashboard user={user} signout={signout} darkMode={darkMode} onToggleTheme={()=>setDarkMode(value=>!value)}/>;
 return <main className={`app-shell ${screen==='home'?'':'auth-shell'}`}>
  {screen==='home'?<section className="welcome">
   <header className="hero-header">
    <a className="brand" onClick={()=>setScreen('home')}><span className="brand-mark"><img src="/printwise-logo.jpeg" alt=""/></span><span>printwise<span className="brand-ai">.ai</span></span></a>
    <span className="hero-header-note"><Printer size={15}/> Smarter local printing</span>
   </header>
   <div className="hero-main">
    <div className="hero-copy">
     <p className="hero-welcome">Welcome to PrintWise AI</p>
     <h1>Good printing.<br/><em>Zero guesswork.</em></h1>
     <p className="hero-lead">Know what your document needs, what it should cost, and which nearby shop can get it done.</p>
     <div className="hero-points"><span><CheckCircle2/> PDF analysis</span><span><CheckCircle2/> Clear pricing</span><span><CheckCircle2/> Order tracking</span></div>
     <div className="humor-sticker-cloud" aria-hidden="true">
      <span className="humor-sticker humor-sticker-ink"><Sparkles size={14}/> Ink happens!</span>
     </div>
    </div>
    <div className="role-panel">
     <span className="hero-sticker"><Sparkles size={14}/> Print smarter!</span>
     <div className="panel-kicker">GET STARTED</div>
     <h2>Choose your workspace</h2>
     <p>Continue to a workspace with tools built for you.</p>
     <button className="role-card" onClick={()=>enter('customer')}><span className="role-icon customer-icon"><FileText/></span><span className="role-text"><b>I'm a customer</b><small>Analyse PDFs, compare shops and place orders</small></span><ArrowRight/></button>
     <button className="role-card" onClick={()=>enter('owner')}><span className="role-icon owner-icon"><Store/></span><span className="role-text"><b>I'm a shop owner</b><small>Manage your print shop and incoming orders</small></span><ArrowRight/></button>
     <div className="role-panel-note"><CheckCircle2 size={15}/> Secure, role-specific workspaces</div>
    </div>
   </div>
   <footer className="hero-bottom">
    <div><b>01</b><span>Upload & analyse</span></div><div><b>02</b><span>Compare nearby shops</span></div><div><b>03</b><span>Print & track</span></div>
    <p className="hero-note">Less waste. Better value. A smoother print experience.</p>
   </footer>
  </section>:<Auth role={role} resetToken={resetToken} back={()=>{if(resetToken)window.history.replaceState({},'',window.location.pathname);setScreen('home')}} onDone={complete}/>}
 </main>
}
function Auth({role,resetToken,back,onDone}){
 const [mode,setMode]=useState(resetToken?'reset':'login'),[form,setForm]=useState({name:'',email:'',password:'',shop_name:'',address:'',latitude:12.9255,longitude:77.5667}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const update=e=>setForm({...form,[e.target.name]:e.target.value});
 async function submit(e){
  e.preventDefault();
  setBusy(true);
  setError('');
  setNotice('');
  try{
   if(mode==='forgot'){
    await auth('/api/auth/forgot-password',{email:form.email});
    setNotice('If an account exists for that email, a password reset link will be sent.');
    return;
   }
   if(mode==='reset'){
    await auth('/api/auth/reset-password',{token:resetToken,password:form.password});
    localStorage.removeItem('pw_token');
    window.history.replaceState({},'',window.location.pathname);
    setMode('reset-complete');
    setNotice('Your password has been updated. Return to role selection to sign in.');
    return;
   }
   const data=await auth(`/api/auth/${mode==='login'?'login':'register'}`,{...form,role});
   onDone(data);
  }catch(err){setError(err.message)}finally{setBusy(false)}
 }
 const title=mode==='login'?'Welcome back':mode==='register'?'Create your account':mode==='forgot'?'Reset your password':mode==='reset'?'Choose a new password':'Password updated';
 const description=mode==='login'?'Sign in to continue to your '+role+' dashboard.':mode==='register'?'A few details and your PrintWise workspace is ready.':mode==='forgot'?'Enter your email and we’ll send a reset link if an account exists.':mode==='reset'?'Enter a new password for your account.':'';
 return <section className="auth-wrap"><button className="back-link" onClick={back}>← Back to role selection</button><div className="auth-card"><div className="auth-brand"><span className="brand-mark"><img src="/printwise-logo.jpeg" alt=""/></span>{role&&<span className="role-pill">{role} workspace</span>}</div><h1>{title}</h1>{description&&<p>{description}</p>}
 {notice&&<div className="success-box" role="status">{notice}</div>}
 {mode!=='reset-complete'&&<form onSubmit={submit} className="auth-form">{mode==='register'&&<><label>Full name<input name="name" value={form.name} onChange={update} placeholder="Your name" required minLength="2"/></label>{role==='owner'&&<><label>Print shop name<input name="shop_name" value={form.shop_name} onChange={update} placeholder="e.g. City Print Hub" required/></label><label>Shop address<input name="address" value={form.address} onChange={update} placeholder="Area, city" required/></label></>}</>}
 {mode!=='reset'&&<label>Email address<input type="email" name="email" value={form.email} onChange={update} placeholder="you@example.com" required/></label>}
 {['login','register','reset'].includes(mode)&&<label>{mode==='reset'?'New password':'Password'}<input type="password" name="password" value={form.password} onChange={update} placeholder="At least 8 characters" required minLength="8"/></label>}
 {mode==='login'&&<button type="button" className="forgot-password" onClick={()=>{setMode('forgot');setError('');setNotice('')}}>Forgot password?</button>}
 {error&&<div className="error-box" role="alert">{error}</div>}<button className="primary-btn full" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':mode==='register'?'Create account':mode==='forgot'?'Send reset link':'Save new password'} <ArrowRight size={16}/></button></form>}
 {mode==='reset-complete'?<button className="primary-btn full" onClick={back}>Continue to sign in <ArrowRight size={16}/></button>:mode==='forgot'?<div className="auth-switch"><button onClick={()=>{setMode('login');setError('');setNotice('')}}>Back to sign in</button></div>:mode==='login'||mode==='register'?<div className="auth-switch">{mode==='login'?"New to PrintWise?":"Already have an account?"} <button onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setNotice('')}}>{mode==='login'?'Create an account':'Sign in'}</button></div>:null}</div></section>
}
function Dashboard({user,signout,darkMode,onToggleTheme}){
 const [tab,setTab]=useState('overview'),[orders,setOrders]=useState([]),[summary,setSummary]=useState({}),[toast,setToast]=useState('');
 const [profile,setProfile]=useState(user),[notificationsOpen,setNotificationsOpen]=useState(false);
 const [notificationItems,setNotificationItems]=useState([]),[unreadNotifications,setUnreadNotifications]=useState(0),[gmailConfigured,setGmailConfigured]=useState(false);
 const [sidebarCollapsed,setSidebarCollapsed]=useState(()=>{const saved=localStorage.getItem('pw_sidebar_collapsed');return saved===null?window.matchMedia('(max-width: 760px)').matches:saved==='true'});
 const owner=user.role==='owner';
 function updateSidebarCollapsed(collapsed){localStorage.setItem('pw_sidebar_collapsed',String(collapsed));setSidebarCollapsed(collapsed)}
 async function refresh(){try{const o=await request('/api/orders');setOrders(o);if(owner)setSummary(await request('/api/owner/summary'))}catch(e){setToast(e.message)}}
 async function refreshNotifications(){try{const data=await request('/api/notifications');setNotificationItems(data.items);setUnreadNotifications(data.unread_count);setGmailConfigured(data.gmail_configured)}catch(e){setToast(e.message)}}
 async function openNotification(item){try{if(!item.is_read){await request(`/api/notifications/${item.id}/read`,{method:'PATCH'});await refreshNotifications()}await refresh();setTab('orders');setNotificationsOpen(false)}catch(e){setToast(e.message)}}
 useEffect(()=>{refresh();refreshNotifications();const timer=setInterval(refresh,4000);const notificationTimer=setInterval(refreshNotifications,2000);const navigate=event=>{if(typeof event.detail==='string')setTab(event.detail)};window.addEventListener('printwise:navigate',navigate);return()=>{clearInterval(timer);clearInterval(notificationTimer);window.removeEventListener('printwise:navigate',navigate)}},[]);
 const nav=owner
  ?[['overview','Overview',LayoutDashboard],['orders','Orders',Package]]
  :[['overview','Overview',LayoutDashboard],['new','New print job',Plus],['shops','Browse shops',Store],['calculator','Cost calculator',Calculator],['orders','My orders',Package]];
 const settingsNav=['settings',owner?'Shop & profile':'Profile & settings',Settings];
 const fullNav=[...nav,settingsNav];
 return <div className={`dash-shell ${owner?'owner-dashboard':'customer-dashboard'} ${sidebarCollapsed?'sidebar-collapsed':''}`}>
  <aside className="sidebar">
   <div className="sidebar-header"><a className="brand"><span className="brand-mark"><img src="/printwise-logo.jpeg" alt=""/></span><span>printwise<span className="brand-ai">.ai</span></span></a><button type="button" className="sidebar-toggle" onClick={()=>updateSidebarCollapsed(!sidebarCollapsed)} aria-label={sidebarCollapsed?'Open navigation':'Close navigation'} aria-controls="workspace-navigation" aria-expanded={!sidebarCollapsed} title={sidebarCollapsed?'Open navigation':'Close navigation'}>{sidebarCollapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button></div>
   <div className="workspace-label">{owner?'OWNER WORKSPACE':'CUSTOMER WORKSPACE'}</div>
   <nav id="workspace-navigation" aria-label="Workspace navigation">{fullNav.map(([id,label,Icon])=><button key={id} className={tab===id?'nav-item active':'nav-item'} onClick={()=>{setTab(id);if(window.matchMedia('(max-width: 760px)').matches)updateSidebarCollapsed(true)}} aria-label={sidebarCollapsed?label:undefined} title={sidebarCollapsed?label:undefined}><Icon size={17}/><span>{label}</span>{tab===id&&<ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
   <div className="sidebar-bottom">
    <div className="workspace-tools">
     <button className="icon-btn" onClick={refresh} title="Refresh workspace" aria-label="Refresh workspace"><RefreshCw size={17}/></button>
     <div className="notification-wrap"><button className="icon-btn notification-button" aria-label={`${unreadNotifications} unread notifications`} aria-expanded={notificationsOpen} onClick={()=>setNotificationsOpen(value=>!value)}><Bell size={17}/>{unreadNotifications>0&&<span className="notification-count">{unreadNotifications}</span>}</button>{notificationsOpen&&<div className="notification-popover"><div className="notification-heading"><b>Notifications</b><button onClick={()=>setNotificationsOpen(false)} aria-label="Close notifications"><X size={14}/></button></div>{notificationItems.length?notificationItems.slice(0,8).map(item=><button className={`notification-item ${item.is_read?'':'unread'}`} key={item.id} onClick={()=>openNotification(item)}><b>{item.title}</b><small>{item.message}</small><small>{new Date(item.created_at).toLocaleString('en-IN')}</small></button>):<p className="notification-empty">You’re all caught up.</p>}<p className="gmail-notice">{gmailConfigured?'Gmail email alerts are configured.':'In-app alerts are active. Configure Gmail SMTP credentials to enable email alerts.'}</p></div>}</div>
     <button className="icon-btn theme-toggle" onClick={onToggleTheme} aria-label={`Switch to ${darkMode?'light':'dark'} mode`}>{darkMode?<Sun size={17}/>:<Moon size={17}/>}</button>
    </div>
    <div className="profile-mini"><Avatar user={profile}/><div><b>{profile.name}</b><small>{owner?'Shop owner':'Customer'}</small></div></div><button className="signout" onClick={signout} title="Sign out" aria-label="Sign out"><LogOut size={16}/> Sign out</button>
   </div>
  </aside>
  {!sidebarCollapsed&&<button type="button" className="sidebar-backdrop" onClick={()=>updateSidebarCollapsed(true)} aria-label="Close navigation"/>}
  <main className="dash-main">
   {toast&&<div className="toast" role="status">{toast}<button onClick={()=>setToast('')} aria-label="Dismiss notification"><X size={14}/></button></div>}
   {owner&&tab==='settings'?<div className="owner-settings-combined"><OwnerView tab="shop" orders={orders} summary={summary} refresh={refresh} setTab={setTab}/><ProfileSettings embedded user={profile} onUpdated={updated=>setProfile(value=>({...value,...updated}))} darkMode={darkMode} onToggleTheme={onToggleTheme}/></div>:tab==='settings'?<ProfileSettings user={profile} onUpdated={updated=>setProfile(value=>({...value,...updated}))} darkMode={darkMode} onToggleTheme={onToggleTheme}/>:owner?<OwnerView tab={tab} orders={orders} summary={summary} refresh={refresh} setTab={setTab}/>:<CustomerView tab={tab} orders={orders} refresh={refresh} setTab={setTab}/>}
  </main>
  <AssistantWidget role={user.role}/>
 </div>;
}
function Avatar({user,small=false}){return <span className={`avatar ${small?'small':''}`}>{user.image_url?<img src={fileUrl(user.image_url)} alt=""/>:user.name?.[0]?.toUpperCase()||<UserRound size={15}/>}</span>}
function PageHeading({eyebrow,title,desc,action}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action}</div>}
function Stat({label,value,sub,Icon}){return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={18}/></span></div><strong>{value}</strong><small>{sub}</small></div>}
function PdfPreview({path,filename,onClose,onEdit,onDownload}){
 const [url,setUrl]=useState(''),[loadError,setLoadError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoadError('');
  fetchFile(path).then(blob=>{
   if(!active)return;
   const objectUrl=URL.createObjectURL(blob);
   setUrl(objectUrl);
  }).catch(err=>{if(active)setLoadError(err.message)});
  return ()=>{active=false;setUrl(current=>{if(current)URL.revokeObjectURL(current);return ''})};
 },[path]);
 useEffect(()=>{
  function closeOnEscape(event){if(event.key==='Escape')onClose()}
  window.addEventListener('keydown',closeOnEscape);
  return ()=>window.removeEventListener('keydown',closeOnEscape);
 },[onClose]);
 return <div className="pdf-preview-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}>
  <section className="pdf-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-preview-title">
   <header><div><h2 id="pdf-preview-title">Preview document</h2><p>{filename}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close preview"><X size={18}/></button></header>
   <div className="pdf-preview-frame">{loadError?<div className="tool-empty"><b>Unable to preview this PDF</b><span>{loadError}</span></div>:url?<iframe src={`${url}#toolbar=1`} title={`Preview of ${filename}`}/>:<div className="tool-empty">Loading PDF preview…</div>}</div>
   <footer><span>Review the document before sending it to a print shop.</span><div className="document-download-actions"><button type="button" className="secondary-btn" onClick={onEdit}><Pencil size={14}/>Edit document</button><button type="button" className="secondary-btn" onClick={onDownload}><Download size={14}/>Download PDF</button></div></footer>
  </section>
 </div>;
}
function CustomerView({tab,orders,refresh,setTab}){
 const [doc,setDoc]=useState(null),[analysis,setAnalysis]=useState(null),[shops,setShops]=useState([]),[copies,setCopies]=useState(1),[duplex,setDuplex]=useState(false),[mode,setMode]=useState('mixed'),[shopId,setShopId]=useState(''),[paper,setPaper]=useState('A4'),[binding,setBinding]=useState('None'),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false),[downloading,setDownloading]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState(false);
 const editInputRef=useRef(null);
 const active=orders.filter(o=>!['Completed','Rejected'].includes(o.status)).length;
 if(tab==='shops')return <ShopDirectory/>;
 if(tab==='calculator')return <SavingsCalculator/>;
 async function analyse(file){if(!file)return;setBusy(true);setError('');setAnalysis(null);try{const fd=new FormData();fd.append('file',file);const result=await request('/api/documents/analyse',{method:'POST',body:fd});setAnalysis(result);setDoc(result);loadShops(result.id)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function downloadPrintReady(){setDownloading('print-ready');setError('');try{const name=(analysis.filename||'document').replace(/\.[^.]+$/,'')||'document';await downloadFile(analysis.print_ready_file,`${name}-print-ready.pdf`)}catch(e){setError(e.message)}finally{setDownloading('')}}
 async function downloadSeparated(kind,path){setDownloading(kind);setError('');try{const name=(analysis.filename||'document').replace(/\.[^.]+$/,'')||'document';await downloadFile(path,`${name}-${kind}.pdf`)}catch(e){setError(e.message)}finally{setDownloading('')}}
 async function editDocument(file){
  if(!file||!analysis)return;
  setBusy(true);setError('');setPreview(false);
  try{
   const fd=new FormData();fd.append('file',file);
   const result=await request(`/api/documents/${analysis.id}/replace`,{method:'PUT',body:fd});
   setAnalysis(result);setDoc(result);loadShops(result.id);
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function loadShops(docId){try{let lat=12.9255,lon=77.5667;if(navigator.geolocation){const pos=await new Promise(resolve=>navigator.geolocation.getCurrentPosition(resolve,()=>resolve(null),{timeout:3500}));if(pos){lat=pos.coords.latitude;lon=pos.coords.longitude}}const result=await request(`/api/shops?lat=${lat}&lon=${lon}&document_id=${docId}&copies=${copies}&duplex=${duplex}&mode=${mode}`);const available=result.filter(shop=>shop.can_order);setShops(available);setShopId(String(available[0]?.id||''))}catch(e){setError(e.message)}}
 async function place(){setBusy(true);try{await request('/api/orders',{method:'POST',body:JSON.stringify({document_id:doc.id,shop_id:Number(shopId),copies,duplex,color_mode:mode,paper_size:paper,binding,notes})});await refresh();setTab('orders');setAnalysis(null);setDoc(null)}catch(e){setError(e.message)}finally{setBusy(false)}}
 if(tab==='new')return <div className="content"><PageHeading eyebrow="NEW PRINT JOB" title="Let's get your document print-ready." desc="Upload a PDF, image, or data file. PrintWise formats it for printing and analyses the pages for you."/><div className="upload-layout"><div className="panel upload-panel"><div className="section-title"><div><h3>Upload a file</h3><p>PDF, images, text, CSV, JSON, XML, YAML, Word, Excel or PowerPoint · Up to 20 MB · Up to 100 pages</p></div><span className="step-tag">STEP 01</span></div><label className="dropzone" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(!busy)analyse(event.dataTransfer.files[0])}}><input type="file" accept={printableFileTypes} disabled={busy} onChange={event=>{const file=event.target.files[0];event.target.value='';analyse(file)}}/><span className="upload-icon"><FileUp size={25}/></span><b>{busy?'Preparing your document…':'Drop a file here'}</b><small>or <u>browse files</u> from your device</small><span className="upload-limit">PrintWise converts supported files into a print-ready PDF. Your file stays in your account.</span></label>{error&&<div className="error-box">{error}</div>}{analysis&&<><div className="analysis-head"><div><span className="success-mark"><CheckCircle2 size={16}/></span><b>Your document is print-ready</b><small>{analysis.filename} · {analysis.page_count} {analysis.page_count===1?'page':'pages'}</small></div><span className="step-tag">STEP 02</span></div><div className="analysis-stats"><div><b>{analysis.page_count}</b><small>Total pages</small></div><div><b>{analysis.color_pages}</b><small>Colour</small></div><div><b>{analysis.bw_pages}</b><small>Black & white</small></div><div><b>{analysis.blank_pages}</b><small>Blank</small></div></div><div className="analysis-downloads"><button type="button" className="secondary-btn" disabled={downloading==='print-ready'} onClick={downloadPrintReady}><Download size={14}/>{downloading==='print-ready'?'Preparing…':'Download print-ready PDF'}</button><button type="button" className="secondary-btn" onClick={()=>setPreview(true)}><Eye size={14}/>View document</button><button type="button" className="secondary-btn" disabled={busy} onClick={()=>editInputRef.current?.click()}><Pencil size={14}/>{busy?'Updating…':'Edit document'}</button>{Object.entries(analysis.separated_files||{}).map(([kind,path])=><button type="button" className="secondary-btn" key={kind} disabled={downloading===kind} onClick={()=>downloadSeparated(kind,path)}><Download size={14}/>{downloading===kind?'Preparing…':`Download ${kind==='bw'?'black & white':'colour'} PDF`}</button>)}</div><input ref={editInputRef} type="file" accept={printableFileTypes} style={{display:'none'}} onChange={event=>{const file=event.target.files[0];event.target.value='';editDocument(file)}}/><p className="muted-note">Page classification is an automated estimate. Preview the print-ready PDF before confirming your order.</p></>}</div>
 <div className="panel options-panel"><div className="section-title"><div><h3>Print preferences</h3><p>Fine-tune your job before comparing shops.</p></div><span className="step-tag">STEP 03</span></div><label>Print mode<select value={mode} onChange={e=>{setMode(e.target.value);if(doc)loadShops(doc.id)}}><option value="mixed">As detected (colour + B&W)</option><option value="bw">Black & white only</option><option value="color">Colour</option></select></label><div className="form-two"><label>Number of copies<input type="number" min="1" max="500" value={copies} onChange={e=>setCopies(Math.max(1,Number(e.target.value)))}/></label><label>Paper size<select value={paper} onChange={e=>setPaper(e.target.value)}><option>A4</option><option>A3</option><option>A5</option></select></label></div><label className="toggle-row"><span><b>Duplex printing</b><small>Print on both sides to reduce paper use.</small></span><input type="checkbox" checked={duplex} onChange={e=>setDuplex(e.target.checked)}/></label><label>Finishing<select value={binding} onChange={e=>setBinding(e.target.value)}><option>None</option><option>Spiral binding</option><option>Stapling</option></select></label><label>Notes for the shop<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Any special instructions? (optional)"/></label><button className="primary-btn full" disabled={!analysis||busy} onClick={()=>loadShops(doc.id)}>Find nearby print shops <ArrowRight size={16}/></button></div></div>
 {analysis&&<div className="panel shop-results"><div className="section-title"><div><h3>Shops around you</h3><p>Ranked by estimated cost and distance. Prices are indicative.</p></div><button className="text-btn" onClick={()=>loadShops(doc.id)}><RefreshCw size={14}/> Refresh</button></div>{shops.length?<><div className="shop-list">{shops.map(s=><button key={s.id} className={`shop-option ${shopId===String(s.id)?'selected':''}`} onClick={()=>setShopId(String(s.id))}><span className="shop-avatar"><Store/></span><span className="shop-info"><b>{s.name}</b><small><MapPin size={12}/> {s.distance_km} km · {s.address}</small><small>{s.services.join(' · ')}</small></span><span className="shop-price"><b>{money(s.estimated_cost)}</b><small>estimated total</small><span>★ {s.rating}</span></span><span className="radio-dot"/></button>)}</div><button className="primary-btn order-btn" disabled={!shopId||busy} onClick={place}>{busy?'Placing order…':'Place print order'} <ArrowRight size={16}/></button></>:<div className="empty-state">No PrintWise shops are available yet. Ask a shop owner to register their store to accept orders.</div>}</div>}{preview&&(<PdfPreview path={analysis.print_ready_file} filename={analysis.filename} onClose={()=>setPreview(false)} onEdit={()=>editInputRef.current?.click()} onDownload={downloadPrintReady}/>)}</div>;
 if(tab==='orders')return <div className="content"><PageHeading eyebrow="ORDER ACTIVITY" title="Your print jobs, at a glance." desc="Check the latest update for each order." action={<button className="primary-btn" onClick={()=>setTab('new')}><Plus size={16}/> New print job</button>}/><CustomerOrderList orders={orders} refresh={refresh} empty="No print orders yet. Upload a PDF to get started."/></div>;
 return <div className="content"><PageHeading eyebrow="CUSTOMER OVERVIEW" title="Your print dashboard, at a glance." desc="Your documents, print costs and orders — all in one place." action={<button className="primary-btn" onClick={()=>setTab('new')}><Plus size={16}/> Start a print job</button>}/><div className="stats-grid"><Stat label="Total orders" value={orders.length} sub="All-time print jobs" Icon={Package}/><Stat label="In progress" value={active} sub="Currently being handled" Icon={Clock3}/><Stat label="Completed" value={orders.filter(o=>o.status==='Completed').length} sub="Ready and collected" Icon={CheckCircle2}/><Stat label="Total spend" value={money(orders.reduce((a,o)=>a+o.total_cost,0))} sub="Across all orders" Icon={Wallet}/></div><div className="section-row"><h2>Recent orders</h2><button className="text-btn" onClick={()=>setTab('orders')}>View all <ArrowRight size={14}/></button></div><CustomerOrderList orders={orders.slice(0,4)} refresh={refresh} empty="Your recent print orders will appear here."/><div className="tip-banner"><span className="tip-icon"><TrendingDown/></span><div><b>A little less paper goes a long way.</b><small>Choose duplex printing to reduce paper use and save on your next print job.</small></div><button onClick={()=>setTab('new')}>Try it <ArrowRight size={14}/></button></div></div>
}
function emptyShopForm(){return {name:'',address:'',phone:'',latitude:'',longitude:'',bw_price:'2',color_price:'8',duplex_discount:'0.15',services:'A4, Colour, Black & White, Spiral Binding',is_open:true}}
function shopFormFrom(shop){return {...shop,services:shop.services.join(',')}}
function shopPayload(form){return {...form,name:form.name.trim(),address:form.address.trim(),phone:form.phone.trim(),services:form.services.trim(),bw_price:Number(form.bw_price),color_price:Number(form.color_price),duplex_discount:Number(form.duplex_discount),latitude:Number(form.latitude),longitude:Number(form.longitude),is_open:Boolean(form.is_open)}}
function ShopDetailsFields({form,setForm}){
 function update(event){const {name,type,checked,value}=event.target;setForm(current=>({...current,[name]:type==='checkbox'?checked:value}))}
 return <>
  <div className="form-two"><label>Shop name<input name="name" required minLength="2" maxLength="160" value={form.name} onChange={update} placeholder="Enter your shop name"/></label><label>Contact number (optional)<input name="phone" type="tel" maxLength="30" value={form.phone} onChange={update} placeholder="+91 98765 43210"/></label></div>
  <label>Shop address<input name="address" required minLength="3" maxLength="300" value={form.address} onChange={update} placeholder="Street, area, city"/></label>
  <div className="form-two"><label>Map latitude<input name="latitude" type="number" step="any" min="-90" max="90" required value={form.latitude} onChange={update} placeholder="12.9352"/></label><label>Map longitude<input name="longitude" type="number" step="any" min="-180" max="180" required value={form.longitude} onChange={update} placeholder="77.6245"/></label></div>
  <div className="form-three"><label>B&W price / page (₹)<input name="bw_price" type="number" step=".01" min="0" required value={form.bw_price} onChange={update}/></label><label>Colour price / page (₹)<input name="color_price" type="number" step=".01" min="0" required value={form.color_price} onChange={update}/></label><label>Duplex discount (0–0.8)<input name="duplex_discount" type="number" step=".05" min="0" max=".8" required value={form.duplex_discount} onChange={update}/></label></div>
  <label>Shop services (comma-separated)<input name="services" required maxLength="300" value={form.services} onChange={update} placeholder="Photocopying, lamination, binding"/></label>
  <label className="toggle-row"><span><b>Accepting new orders</b><small>Customers can discover your shop when this is enabled.</small></span><input name="is_open" type="checkbox" checked={Boolean(form.is_open)} onChange={update}/></label>
 </>;
}
function OwnerView({tab,orders,summary,refresh,setTab}){
 const [shops,setShops]=useState([]),[selectedShopId,setSelectedShopId]=useState(''),[form,setForm]=useState(null),[newShop,setNewShop]=useState(emptyShopForm),[addingShop,setAddingShop]=useState(false);
 const [saving,setSaving]=useState(false),[deletingShop,setDeletingShop]=useState(false),[imageBusy,setImageBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const shopId=selectedShopId;
 async function loadShops(preferredId=''){
  try{
   const result=await request('/api/owner/shops');
   setShops(result);
   const active=result.find(item=>String(item.id)===(preferredId||selectedShopId))||result[0];
   setSelectedShopId(active?String(active.id):'');
   setForm(active?shopFormFrom(active):null);
  }catch(e){setError(e.message)}
 }
 useEffect(()=>{loadShops()},[]);
 function updateShopState(updated){
  setForm(shopFormFrom(updated));
  setShops(current=>current.map(item=>item.id===updated.id?updated:item));
 }
 function selectShop(id){
  setSelectedShopId(id);
  const selected=shops.find(item=>String(item.id)===id);
  setForm(selected?shopFormFrom(selected):null);
  setAddingShop(false);
  setError('');
  setNotice('');
 }
 async function status(id,s){try{await request(`/api/orders/${id}/status?status=${s}`,{method:'PATCH'});refresh()}catch(e){setError(e.message)}}
 async function save(e){
  e.preventDefault();setSaving(true);setError('');setNotice('');
  try{
   const updated=await request(`/api/owner/shops/${shopId}`,{method:'PUT',body:JSON.stringify(shopPayload(form))});
   updateShopState(updated);setNotice('Shop profile saved.');
  }catch(e){setError(e.message)}finally{setSaving(false)}
 }
 async function createShop(e){
  e.preventDefault();setSaving(true);setError('');setNotice('');
  try{
   const created=await request('/api/owner/shops',{method:'POST',body:JSON.stringify(shopPayload(newShop))});
   setShops(current=>[...current,created]);setSelectedShopId(String(created.id));setForm(shopFormFrom(created));
   setNewShop(emptyShopForm());setAddingShop(false);setNotice('Shop added. You can now add its photos below.');
  }catch(e){setError(e.message)}finally{setSaving(false)}
 }
 async function uploadImages(e){
  const files=Array.from(e.target.files||[]);if(!files.length)return;
  setImageBusy(true);setError('');setNotice('');
  try{const data=new FormData();files.forEach(file=>data.append('files',file));const updated=await request(`/api/owner/shops/${shopId}/images`,{method:'POST',body:data});updateShopState(updated)}
  catch(err){setError(err.message)}finally{setImageBusy(false);e.target.value=''}
 }
 async function removeImage(id){
  setImageBusy(true);setError('');setNotice('');
  try{const updated=await request(`/api/owner/shops/${shopId}/images/${encodeURIComponent(id)}`,{method:'DELETE'});updateShopState(updated)}
  catch(err){setError(err.message)}finally{setImageBusy(false)}
 }
 async function deleteShop(){
  if(!form||!window.confirm(`Permanently delete "${form.name}"? Its orders, payments, and related notifications will also be deleted. This cannot be undone.`))return;
  setDeletingShop(true);setError('');setNotice('');
  try{
   const result=await request(`/api/owner/shops/${shopId}`,{method:'DELETE'});
   const remaining=shops.filter(item=>String(item.id)!==shopId);
   const next=remaining[0];
   setShops(remaining);setSelectedShopId(next?String(next.id):'');setForm(next?shopFormFrom(next):null);
   setNotice(`${form.name} and ${result.deleted_orders} related order${result.deleted_orders===1?'':'s'} deleted.`);
   await refresh();
  }catch(err){setError(err.message)}finally{setDeletingShop(false)}
 }
 async function confirmCash(id){try{await request(`/api/orders/${id}/payment/cash/confirm`,{method:'PATCH'});refresh()}catch(e){setError(e.message)}}
 if(tab==='shop')return <div className="content">
  <PageHeading eyebrow="OWNER SETTINGS" title="Shop & profile settings" desc="Manage your shop listings, account details and appearance."/>
  <section className="panel settings-form">
   <div className="section-title"><div><h3>Manage your shops</h3><p>Add multiple locations and keep each shop’s listing up to date.</p></div><span className="step-tag">PUBLIC LISTINGS</span></div>
   <div className="form-two shop-selector-row"><label>Select a shop<select value={shopId} onChange={e=>selectShop(e.target.value)} disabled={!shops.length}><option value="">Select a shop</option>{shops.map(item=><option key={item.id} value={item.id}>{item.name} · {item.address}</option>)}</select></label><button type="button" className="secondary-btn" onClick={()=>{setAddingShop(value=>!value);setError('');setNotice('')}}>{addingShop?'Cancel':'Add another shop'} <Plus size={15}/></button></div>
   {addingShop&&<form className="shop-create-form" onSubmit={createShop}><div className="section-title"><div><h3>Add a shop</h3><p>Enter the location, service, pricing and order details for this listing.</p></div></div><ShopDetailsFields form={newShop} setForm={setNewShop}/><p className="muted-note">Photos are optional and can be added after saving. Ratings are managed by PrintWise.</p><div className="form-actions"><button type="button" className="text-btn" onClick={()=>setAddingShop(false)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving?'Adding…':'Add shop'} <CheckCircle2 size={16}/></button></div></form>}
   {!addingShop&&form&&<form className="shop-edit-form" onSubmit={save}><div className="section-title"><div><h3>Edit shop details</h3><p>These details and photos appear in this shop’s public listing.</p></div><span className="step-tag">SHOP #{shopId}</span></div><div className="owner-shop-photo"><div className="owner-shop-photo-grid">{form.images?.length?form.images.map(image=><div className="owner-shop-photo-item" key={image.id}><img src={fileUrl(image.url)} alt="Shop uploaded by owner"/><button type="button" className="remove-shop-photo" disabled={imageBusy} onClick={()=>removeImage(image.id)} aria-label="Remove shop photo"><X size={14}/></button></div>):<ShopPhoto shop={form}/>}</div><label className="secondary-btn image-upload-btn"><input type="file" multiple accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={uploadImages}/>{imageBusy?'Updating photos…':'Add shop photos'}<FileUp size={15}/></label><small>{form.images?.length||0} of 6 photos · JPG, PNG or WebP · max 5 MB each</small></div><ShopDetailsFields form={form} setForm={setForm}/><div className="form-actions"><button type="button" className="reject-btn" disabled={saving||deletingShop||imageBusy} onClick={deleteShop}>{deletingShop?'Deleting…':'Delete shop'} <Trash2 size={15}/></button><button className="primary-btn" disabled={saving||deletingShop}>{saving?'Saving…':'Save shop details'} <CheckCircle2 size={16}/></button></div></form>}
   {!addingShop&&!form&&<div className="empty-state">No shop listings yet. Add a shop to start receiving print orders.</div>}
   {error&&<div className="error-box" role="alert">{error}</div>}{notice&&<div className="success-box" role="status">{notice}</div>}
  </section>
 </div>;
 if(tab==='orders')return <div className="content"><PageHeading eyebrow="ORDER MANAGEMENT" title="Keep every job moving." desc="Search incoming requests and confirm payments."/><OwnerOrders orders={orders} update={status} confirmCash={confirmCash}/></div>;
 return <div className="content"><PageHeading eyebrow="OWNER OVERVIEW" title="Your shops, in control." desc="A clear view of incoming work, active jobs and completed orders across your shops." action={<button className="secondary-btn" onClick={()=>setTab('settings')}><Settings size={15}/> Manage shops</button>}/><div className="stats-grid"><Stat label="Total orders" value={summary.total||0} sub="All customer requests" Icon={Package}/><Stat label="Needs attention" value={summary.pending||0} sub="Awaiting your response" Icon={Clock3}/><Stat label="In production" value={summary.processing||0} sub="Accepted or processing" Icon={Printer}/><Stat label="Completed revenue" value={money(summary.revenue)} sub={`${summary.completed||0} completed orders`} Icon={Wallet}/></div><div className="section-row"><h2>Incoming orders</h2><button className="text-btn" onClick={()=>setTab('orders')}>Manage orders <ArrowRight size={14}/></button></div><OwnerOrders orders={orders.slice(0,5)} update={status} confirmCash={confirmCash}/></div>
}
function OwnerOrders({orders,update,confirmCash}){
 const [query,setQuery]=useState('');
 const normalized=query.trim().toLowerCase();
 const filtered=orders.filter(order=>[order.document,order.order_code,order.customer_name,order.shop,order.status,order.payment_method,order.payment_status].join(' ').toLowerCase().includes(normalized));
 return <>
  <label className="search-field order-search"><Search size={17}/><input aria-label="Search orders" placeholder="Search by shop, document, customer, order code, status or payment" value={query} onChange={event=>setQuery(event.target.value)}/></label>
  <div className="panel owner-orders">{!filtered.length
    ? <div className="empty-state"><Package size={28}/><b>{orders.length?'No orders match your search':'No orders to show'}</b><small>{orders.length?'Try a different search term.':'New customer requests will appear here.'}</small></div>
    : filtered.map(order=><article className="owner-order" key={order.id}>
      <div className="owner-order-main"><span className="pdf-icon"><FileText/></span><div><b>{order.document}</b><small>{order.order_code} · {order.customer_name} · {order.shop}</small><small>{order.page_count} pages · {order.copies} copies · {order.duplex?'Duplex':'Single-sided'}</small></div></div>
      <div className="owner-order-right"><b>{money(order.total_cost)}</b><span className={`status ${statusClass(order.status)}`}>{order.status}</span></div>
      <div className="owner-payment-row"><b>Payment:</b><span>{order.payment_status==='paid'?'Paid':order.payment_status==='cash_due'?'Cash due at pickup':order.payment_status==='initiated'?`${order.payment_method} payment in progress`:order.status==='Completed'?'Waiting for customer payment choice':'Available after order completion'}</span>{order.payment_method&&<small>Method: {order.payment_method==='cod'?'Cash on delivery':order.payment_method==='upi'?'UPI':'Net banking'}</small>}</div>
      <div className="owner-actions">
        {order.status==='Pending'?<><button className="accept-btn" onClick={()=>update(order.id,'Accepted')}>Accept order</button><button className="reject-btn" onClick={()=>update(order.id,'Rejected')}>Decline</button></>
          :order.status==='Accepted'?<button className="primary-btn compact" onClick={()=>update(order.id,'Processing')}>Start printing</button>
          :order.status==='Processing'?<button className="primary-btn compact" onClick={()=>update(order.id,'Ready')}>Mark ready</button>
          :order.status==='Ready'?<button className="accept-btn" onClick={()=>update(order.id,'Completed')}>Mark order completed</button>
          :order.status==='Completed'&&order.payment_status==='cash_due'?<button className="accept-btn" onClick={()=>confirmCash(order.id)}>Confirm cash received</button>
          :<span className="muted-note">No further action</span>}
      </div>
    </article>)}</div>
 </>;
}
export default App;
