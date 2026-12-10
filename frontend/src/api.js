const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
export const fileUrl = (path) => path ? `${API}${path}` : '';
export async function fetchFile(path) {
  const token=localStorage.getItem('pw_token');
  const headers=token?{Authorization:`Bearer ${token}`}:{};
  const response=await fetch(fileUrl(path),{headers});
  if(!response.ok) throw new Error('Unable to load the separated PDF. Please try again.');
  return response.blob();
}
export async function downloadFile(path, filename) {
  const objectUrl = URL.createObjectURL(await fetchFile(path));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
export async function request(path, options={}) {
  const token=localStorage.getItem('pw_token');
  const headers={...(options.headers||{})};
  if(token) headers.Authorization=`Bearer ${token}`;
  if(options.body && !(options.body instanceof FormData)) headers['Content-Type']='application/json';
  const res=await fetch(`${API}${path}`,{...options,headers});
  const data=await res.json().catch(()=>({detail:'Unexpected server response'}));
  if(!res.ok) {
    const detail=data.detail;
    const message=Array.isArray(detail)
      ? detail.map(issue=>{
          if(typeof issue==='string') return issue;
          if(!issue||typeof issue.msg!=='string') return '';
          const location=Array.isArray(issue.loc)?issue.loc.filter(part=>part!=='body').join(' > '):'';
          return location?`${location}: ${issue.msg}`:issue.msg;
        }).filter(Boolean).join('; ')
      : typeof detail==='string'?detail
      : detail&&typeof detail==='object'?JSON.stringify(detail)
      : 'Request failed';
    throw new Error(message||'Request failed');
  }
  return data;
}
export const auth=(path,body)=>request(path,{method:'POST',body:JSON.stringify(body)});
