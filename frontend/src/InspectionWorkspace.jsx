import {useEffect,useRef,useState} from 'react'
import {AlertTriangle,FileCheck2,Info,ScanSearch,ShieldCheck,UploadCloud,X} from 'lucide-react'
const API=import.meta.env.VITE_API_URL||'http://127.0.0.1:8000'
export default function InspectionWorkspace(){
 const [file,setFile]=useState(null),[preview,setPreview]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const input=useRef(null)
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
 function selectFile(f){
  setResult(null);setError('')
  if(!f){setFile(null);setPreview('');return}
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)){setError('Only JPEG, PNG and WebP images are supported.');return}
  if(f.size>8*1024*1024){setError('Image exceeds the 8 MB upload limit.');return}
  setFile(f);setPreview(URL.createObjectURL(f))
 }
 async function submit(){
  if(!file)return
  setBusy(true);setError('');setResult(null)
  try{
   const form=new FormData();form.append('file',file)
   const response=await fetch(API+'/api/v1/inspection/image',{method:'POST',body:form})
   const data=await response.json().catch(()=>({detail:'Unreadable API response.'}))
   if(!response.ok)throw new Error(data.detail||'Image upload failed.')
   setResult(data)
  }catch(e){setError(e.message==='Failed to fetch'?'Cannot reach ForgeSight API. Check backend and VITE_API_URL.':e.message)}
  finally{setBusy(false)}
 }
 return <section className="inspection-workspace">
  <div className="workspace-heading"><div><div className="workspace-kicker"><ScanSearch size={13}/> COMPUTER VISION · WORKSPACE</div><h2>Image inspection</h2><p>Upload a metal component image for validation and model hand-off.</p></div><span className="model-state">● MODEL NOT CONNECTED</span></div>
  <div className="inspection-grid">
   <div className="upload-panel">
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>selectFile(e.target.files?.[0]||null)}/>
    {preview?<div className="image-preview"><img src={preview} alt="Selected component"/><button className="remove-image" onClick={()=>{selectFile(null);input.current.value=''}} aria-label="Remove image"><X size={15}/></button></div>:<button className="dropzone" onClick={()=>input.current?.click()}><UploadCloud size={25}/><b>Choose component image</b><small>JPEG, PNG or WebP · Maximum 8 MB</small></button>}
    <div className="upload-controls"><span className="selected-file">{file?<><FileCheck2 size={14}/>{file.name}</>:'No image selected'}</span><button className="inspect-btn" disabled={!file||busy} onClick={submit}>{busy?'Uploading…':'Validate image'}</button></div>
    {error&&<div className="upload-error"><AlertTriangle size={14}/>{error}</div>}
   </div>
   <div className="inspection-result">{result?<><div className="result-top"><ShieldCheck size={18}/><b>Image accepted</b><span>ACCEPTED</span></div><div className="result-meta"><div><small>FILE SIZE</small><b>{(result.size_bytes/1024).toFixed(1)} KB</b></div><div><small>FORMAT</small><b>{result.content_type.replace('image/','').toUpperCase()}</b></div></div><div className="hash-block"><small>SHA-256</small><code>{result.sha256}</code></div><div className="model-notice"><Info size={16}/><p><b>Prediction not available</b><br/>{result.inspection?.message||'No trained model is configured. No prediction was made.'}</p></div></>:<div className="empty-result"><ScanSearch size={28}/><b>Inspection result appears here</b><p>Upload an image to validate its format, size and integrity.</p><small>IMAGE INPUT　→　VALIDATION　→　MODEL HAND-OFF</small></div>}</div>
  </div>
 </section>
}
