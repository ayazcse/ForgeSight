import {useEffect,useRef,useState} from 'react'
import {AlertTriangle,FileCheck2,Info,ScanSearch,ShieldCheck,UploadCloud,X} from 'lucide-react'
const API=import.meta.env.VITE_API_URL||'http://127.0.0.1:8000'
export default function InspectionWorkspace({ accessToken = '' }){
 const [file,setFile]=useState(null),[preview,setPreview]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[modelState,setModelState]=useState('checking'),[stationId,setStationId]=useState('CV-03'),[saveState,setSaveState]=useState('idle'),[savedRecord,setSavedRecord]=useState(null),[reviewNotes,setReviewNotes]=useState(''),[reviewBusy,setReviewBusy]=useState(false),[records,setRecords]=useState([])
 const input=useRef(null)
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
 useEffect(()=>{
  let active=true
  fetch(API+'/api/v1/readiness').then(r=>r.ok?r.json():Promise.reject(new Error('Readiness unavailable'))).then(data=>{
   if(active)setModelState(data.model?.inference_enabled?'ready':'missing')
  }).catch(()=>{if(active)setModelState('unavailable')})
  return ()=>{active=false}
 },[])
 function selectFile(f){
  setResult(null);setSavedRecord(null);setReviewNotes('');setSaveState('idle');setError('')
  if(!f){setFile(null);setPreview('');return}
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)){setError('Only JPEG, PNG and WebP images are supported.');return}
  if(f.size>8*1024*1024){setError('Image exceeds the 8 MB upload limit.');return}
  setFile(f);setPreview(URL.createObjectURL(f))
 }
 async function submit(){
  if(!file)return
  setBusy(true);setError('');setResult(null);setSavedRecord(null);setReviewNotes('')
  try{
   const form=new FormData();form.append('file',file)
   const response=await fetch(API+'/api/v1/inspection/image',{method:'POST',body:form})
   const data=await response.json().catch(()=>({detail:'Unreadable API response.'}))
   if(!response.ok)throw new Error(data.detail||'Image upload failed.')
   setResult(data)
   if(accessToken){
    const hasModelPrediction=data.inspection?.status==='prediction_available'
    const recordPayload={
     part_id:'P-'+Date.now(),
     station_id:stationId,
     decision:hasModelPrediction?'REVIEW':'NOT_EVALUATED',
     image_sha256:data.sha256,
     model_name:data.inspection?.model_name||null,
     confidence:data.inspection?.confidence??null,
     result_payload:{
      filename:data.filename,
      inspection:data.inspection,
      candidate_decision:hasModelPrediction?data.inspection.decision:null,
      human_review_required:true
     }
    }
    const saved=await fetch(API+'/api/v1/inspection/records',{
     method:'POST',
     headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},
     body:JSON.stringify(recordPayload)
    })
    if(!saved.ok){
     const saveError=await saved.json().catch(()=>({}))
     setSaveState('failed: '+(saveError.detail||'record could not be saved'))
    }else{
     const savedData=await saved.json()
     setSavedRecord(savedData)
     setRecords(previous=>[savedData,...previous.filter(item=>item.id!==savedData.id)].slice(0,10))
     setSaveState('saved: '+savedData.id)
    }
   }else{
    setSaveState('signin')
   }
  }catch(e){setError(e.message==='Failed to fetch'?'Cannot reach ForgeSight API. Check backend and VITE_API_URL.':e.message)}
  finally{setBusy(false)}
 }

 async function submitReview(decision){
  if(!savedRecord||!accessToken)return
  if(decision==='REJECT'&&!reviewNotes.trim()){
   setError('Add a rejection reason before rejecting this part.')
   return
  }
  setReviewBusy(true);setError('')
  try{
   const response=await fetch(API+'/api/v1/inspection/records/'+savedRecord.id+'/review',{
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},
    body:JSON.stringify({decision,notes:reviewNotes.trim()||null})
   })
   const data=await response.json().catch(()=>({}))
   if(!response.ok)throw new Error(data.detail||'Could not save the human review.')
   setSavedRecord(data)
   setRecords(previous=>previous.map(item=>item.id===data.id?data:item))
  }catch(e){
   setError(e.message==='Failed to fetch'?'Could not reach the review API.':e.message)
  }finally{setReviewBusy(false)}
 }
 const hasPrediction=result?.inspection?.status==='prediction_available'

 useEffect(()=>{
  let active=true
  if(!accessToken){setRecords([]);return ()=>{active=false}}
  fetch(API+'/api/v1/inspection/records?limit=10',{headers:{Authorization:'Bearer '+accessToken}})
   .then(r=>r.ok?r.json():Promise.reject(new Error('Records unavailable')))
   .then(data=>{if(active)setRecords(data.items||[])})
   .catch(()=>{if(active)setRecords([])})
  return ()=>{active=false}
 },[accessToken])
 return <section className="inspection-workspace">
  <div className="workspace-heading"><div><div className="workspace-kicker"><ScanSearch size={13}/> COMPUTER VISION · WORKSPACE</div><h2>Image inspection</h2><p>Upload a metal component image for validation and model-assisted classification when configured.</p></div><span className="model-state">{modelState==='checking'?'● CHECKING MODEL':modelState==='ready'?'● TRAINED MODEL READY':modelState==='unavailable'?'● API UNAVAILABLE':'● MODEL NOT CONFIGURED'}</span></div>
  <div className="inspection-grid">
   <div className="upload-panel">
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>selectFile(e.target.files?.[0]||null)}/>
    {preview?<div className="image-preview"><img src={preview} alt="Selected component"/><button className="remove-image" onClick={()=>{selectFile(null);input.current.value=''}} aria-label="Remove image"><X size={15}/></button></div>:<button className="dropzone" onClick={()=>input.current?.click()}><UploadCloud size={25}/><b>Choose component image</b><small>JPEG, PNG or WebP · Maximum 8 MB</small></button>}
    <div className="upload-controls"><span className="selected-file">{file?<><FileCheck2 size={14}/>{file.name}</>:'No image selected'}</span><button className="inspect-btn" disabled={!file||busy} onClick={submit}>{busy?'Processing…':'Run inspection'}</button></div>
    <div className="inspection-station-select"><label htmlFor="inspection-station">INSPECTION STATION</label><select id="inspection-station" value={stationId} onChange={e=>setStationId(e.target.value)}><option value="ST-01">ST-01 · Stamping Press</option><option value="RB-02">RB-02 · Robot Cell</option><option value="CV-03">CV-03 · Vision Inspection</option><option value="QG-04">QG-04 · Reject Gate</option></select></div>
    {error&&<div className="upload-error"><AlertTriangle size={14}/>{error}</div>}
   </div>
   <div className="inspection-result">{result?<><div className="result-top"><ShieldCheck size={18}/><b>{hasPrediction?'Classifier output · review required':'Image validated · no prediction'}</b><span>{hasPrediction?result.inspection.decision:'NOT EVALUATED'}</span></div><div className="result-meta"><div><small>FILE SIZE</small><b>{(result.size_bytes/1024).toFixed(1)} KB</b></div><div><small>FORMAT</small><b>{result.content_type.replace('image/','').toUpperCase()}</b></div>{hasPrediction&&<><div><small>CLASS PREDICTION</small><b>{result.inspection.prediction}</b></div><div><small>MODEL CONFIDENCE</small><b>{(result.inspection.confidence*100).toFixed(1)}%</b></div></>}</div><div className="hash-block"><small>SHA-256</small><code>{result.sha256}</code></div><div className="model-notice"><Info size={16}/><p><b>{hasPrediction?'Human review required':'No AI prediction made'}</b><br/>{result.inspection?.message||'No trained model is configured. No prediction was made.'}</p></div><div className={'record-save-state '+(saveState.startsWith('saved:')?'ok':saveState.startsWith('failed:')?'bad':'muted')}>{saveState.startsWith('saved:')?'Saved to organization records':saveState.startsWith('failed:')?saveState.slice(8):saveState==='signin'?'Sign in to save this inspection to your organization':accessToken?'Record not yet saved':'Sign in to enable persistent inspection records'}</div>
   {savedRecord&&<div className="human-review-box">
    <div className="human-review-heading"><b>OPERATOR QUALITY REVIEW</b><span>{savedRecord.human_decision?'REVIEW COMPLETE':'PENDING REVIEW'}</span></div>
    {savedRecord.human_decision?<div className={'human-review-result '+(savedRecord.human_decision==='PASS'?'pass':'reject')}><b>{savedRecord.human_decision}</b><small>Reviewed {savedRecord.reviewed_at?new Date(savedRecord.reviewed_at).toLocaleString():'by operator'}</small><p>{savedRecord.review_notes||'No additional notes.'}</p></div>:<>
     <textarea value={reviewNotes} onChange={e=>setReviewNotes(e.target.value)} maxLength={1000} rows={2} placeholder="Rejection reason (required for REJECT); optional review notes for PASS."/>
     <div className="human-review-actions"><button disabled={reviewBusy} onClick={()=>submitReview('PASS')}>Confirm PASS</button><button className="reject" disabled={reviewBusy||!reviewNotes.trim()} onClick={()=>submitReview('REJECT')}>Confirm REJECT</button></div>
     <small className="human-review-hint">Final decision is recorded against the signed-in operator and added to the audit log.</small>
    </>}
   </div>}</>:<div className="empty-result"><ScanSearch size={28}/><b>Inspection result appears here</b><p>Upload an image to validate its format, size and integrity.</p><small>IMAGE INPUT　→　VALIDATION　→　OPTIONAL MODEL INFERENCE</small></div>}</div>
  </div>
  {accessToken&&<section className="saved-records-panel">
   <div className="saved-records-heading"><div><b>INSPECTION REGISTER</b><small>Latest records for this organization</small></div><span>{records.length} LOADED</span></div>
   {records.length?<div className="saved-records-list">{records.map(record=><div className="saved-record-row" key={record.id}>
    <span className="saved-record-part">{record.part_id}<small>{record.station_id}</small></span>
    <span className="saved-record-model">{record.decision}<small>{record.model_name||'No model'}</small></span>
    <span className={'saved-record-human '+(record.human_decision==='PASS'?'pass':record.human_decision==='REJECT'?'reject':'pending')}>{record.human_decision||'PENDING'}</span>
    <time>{new Date(record.created_at).toLocaleString()}</time>
   </div>)}</div>:<p className="saved-record-empty">No inspection records saved for this organization yet.</p>}
  </section>}
 </section>
}
