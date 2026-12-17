// Vite serves plain files. The optional single-file distribution supplies
// exactly the same bytes via a table of data URIs.
const blobUrls=new Map()
export function asset(name){
 return globalThis.rainAssets?.[name] ?? (import.meta.env?.BASE_URL||'./')+name
}
export function mediaUrl(name){
 const src=asset(name)
 if(!src.startsWith('data:'))return src
 if(blobUrls.has(name))return blobUrls.get(name)
 const comma=src.indexOf(','),header=src.slice(0,comma),body=src.slice(comma+1)
 const mime=header.slice(5,header.indexOf(';'))||'application/octet-stream'
 const raw=atob(body),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 const url=URL.createObjectURL(new Blob([bytes],{type:mime}))
 blobUrls.set(name,url)
 return url
}
