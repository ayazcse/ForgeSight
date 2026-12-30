"""Tenant-scoped shift execution and downtime records."""
from datetime import datetime, timezone
from io import BytesIO
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .auth import Actor, get_current_actor, require_roles, utc_iso, write_audit
from .database import get_db
from .models import ShiftRun, ProductionEvent, DowntimeEvent

router=APIRouter(prefix="/api/v1/operations",tags=["operations history"])
MACHINES={"RB-02","CV-03","ST-01","QG-04"}
class ShiftCreate(BaseModel):
 shift_code:str=Field(pattern="^[ABC]$")
 target_units:int=Field(ge=1,le=1000000)
 planned_break_minutes:int=Field(default=30,ge=0,le=240)
 notes:str|None=Field(default=None,max_length=1000)
class ProductionCreate(BaseModel):
 good_units:int=Field(ge=0,le=1000000)
 rejected_units:int=Field(ge=0,le=1000000)
 note:str|None=Field(default=None,max_length=500)
class DowntimeCreate(BaseModel):
 machine_id:str
 reason:str=Field(min_length=3,max_length=500)
class DowntimeClose(BaseModel):
 resolution_note:str|None=Field(default=None,max_length=500)
def get_shift(db,org,sid):
 row=db.scalar(select(ShiftRun).where(ShiftRun.id==sid,ShiftRun.organization_id==org))
 if not row: raise HTTPException(404,"Shift record not found.")
 return row
def totals(db,org,sid):
 good,bad=db.execute(select(func.coalesce(func.sum(ProductionEvent.good_units),0),func.coalesce(func.sum(ProductionEvent.rejected_units),0)).where(ProductionEvent.organization_id==org,ProductionEvent.shift_id==sid)).one()
 return int(good),int(bad)
def shift_json(row,good,bad):
 return {"id":row.id,"shift_code":row.shift_code,"target_units":row.target_units,"planned_break_minutes":row.planned_break_minutes,"started_at":utc_iso(row.started_at),"ended_at":utc_iso(row.ended_at),"notes":row.notes,"good_units":good,"rejected_units":bad,"total_units":good+bad,"attainment_pct":round(good/row.target_units*100,1) if row.target_units else 0}
@router.post("/shifts",status_code=201)
def create_shift(p:ShiftCreate,a:Actor=Depends(require_roles("owner","admin","engineer","operator")),db:Session=Depends(get_db)):
 active=db.scalar(select(ShiftRun).where(ShiftRun.organization_id==a.organization_id,ShiftRun.ended_at.is_(None)))
 if active: raise HTTPException(409,"Close the active shift before starting another.")
 row=ShiftRun(organization_id=a.organization_id,created_by=a.user_id,shift_code=p.shift_code,target_units=p.target_units,planned_break_minutes=p.planned_break_minutes,notes=p.notes)
 db.add(row);db.flush();write_audit(db,a.organization_id,a.user_id,"shift.started","shift_run",row.id,{"shift_code":p.shift_code,"target_units":p.target_units});db.commit();db.refresh(row)
 return shift_json(row,0,0)
@router.get("/shifts")
def list_shifts(limit:int=Query(20,ge=1,le=100),a:Actor=Depends(get_current_actor),db:Session=Depends(get_db)):
 rows=db.scalars(select(ShiftRun).where(ShiftRun.organization_id==a.organization_id).order_by(ShiftRun.started_at.desc()).limit(limit)).all()
 return {"items":[shift_json(row,*totals(db,a.organization_id,row.id)) for row in rows]}
@router.patch("/shifts/{sid}/close")
def close_shift(sid:str,a:Actor=Depends(require_roles("owner","admin","engineer","operator")),db:Session=Depends(get_db)):
 row=get_shift(db,a.organization_id,sid)
 if row.ended_at: raise HTTPException(409,"Shift is already closed.")
 open_stops=db.scalar(select(func.count()).select_from(DowntimeEvent).where(DowntimeEvent.organization_id==a.organization_id,DowntimeEvent.shift_id==sid,DowntimeEvent.ended_at.is_(None)))
 if open_stops: raise HTTPException(409,"Close all active downtime events before closing the shift.")
 row.ended_at=datetime.now(timezone.utc);write_audit(db,a.organization_id,a.user_id,"shift.closed","shift_run",row.id);db.commit()
 return shift_json(row,*totals(db,a.organization_id,sid))
@router.post("/shifts/{sid}/production",status_code=201)
def production(sid:str,p:ProductionCreate,a:Actor=Depends(require_roles("owner","admin","engineer","operator")),db:Session=Depends(get_db)):
 row=get_shift(db,a.organization_id,sid)
 if row.ended_at: raise HTTPException(409,"Cannot add production to a closed shift.")
 if p.good_units+p.rejected_units==0: raise HTTPException(422,"Enter at least one produced unit.")
 e=ProductionEvent(organization_id=a.organization_id,shift_id=sid,recorded_by=a.user_id,good_units=p.good_units,rejected_units=p.rejected_units,note=p.note)
 db.add(e);db.flush();write_audit(db,a.organization_id,a.user_id,"production.recorded","production_event",e.id,{"good_units":p.good_units,"rejected_units":p.rejected_units});db.commit();db.refresh(e)
 return {"id":e.id,"good_units":e.good_units,"rejected_units":e.rejected_units,"occurred_at":utc_iso(e.occurred_at)}
@router.post("/shifts/{sid}/downtime",status_code=201)
def downtime_start(sid:str,p:DowntimeCreate,a:Actor=Depends(require_roles("owner","admin","engineer","operator")),db:Session=Depends(get_db)):
 row=get_shift(db,a.organization_id,sid)
 if row.ended_at: raise HTTPException(409,"Cannot record downtime against a closed shift.")
 if p.machine_id not in MACHINES: raise HTTPException(422,"Unknown ForgeSight machine ID.")
 active=db.scalar(select(DowntimeEvent).where(DowntimeEvent.organization_id==a.organization_id,DowntimeEvent.machine_id==p.machine_id,DowntimeEvent.ended_at.is_(None)))
 if active: raise HTTPException(409,"This machine already has an open downtime event.")
 e=DowntimeEvent(organization_id=a.organization_id,shift_id=sid,machine_id=p.machine_id,reason=p.reason,started_by=a.user_id)
 db.add(e);db.flush();write_audit(db,a.organization_id,a.user_id,"downtime.started","downtime_event",e.id,{"machine_id":p.machine_id,"reason":p.reason});db.commit();db.refresh(e)
 return {"id":e.id,"machine_id":e.machine_id,"reason":e.reason,"started_at":utc_iso(e.started_at),"ended_at":None}
@router.patch("/downtime/{eid}/close")
def downtime_close(eid:str,p:DowntimeClose,a:Actor=Depends(require_roles("owner","admin","engineer","operator")),db:Session=Depends(get_db)):
 e=db.scalar(select(DowntimeEvent).where(DowntimeEvent.id==eid,DowntimeEvent.organization_id==a.organization_id))
 if not e: raise HTTPException(404,"Downtime event not found.")
 if e.ended_at: raise HTTPException(409,"Downtime event is already closed.")
 e.ended_at=datetime.now(timezone.utc);e.resolution_note=p.resolution_note;write_audit(db,a.organization_id,a.user_id,"downtime.closed","downtime_event",e.id,{"resolution_note":p.resolution_note});db.commit()
 return {"id":e.id,"machine_id":e.machine_id,"started_at":utc_iso(e.started_at),"ended_at":utc_iso(e.ended_at)}

@router.get("/shifts/{sid}/downtime")
def list_downtime(sid:str,a:Actor=Depends(get_current_actor),db:Session=Depends(get_db)):
 get_shift(db,a.organization_id,sid)
 rows=db.scalars(select(DowntimeEvent).where(DowntimeEvent.organization_id==a.organization_id,DowntimeEvent.shift_id==sid).order_by(DowntimeEvent.started_at.desc())).all()
 return {"items":[{"id":e.id,"machine_id":e.machine_id,"reason":e.reason,"started_at":utc_iso(e.started_at),"ended_at":utc_iso(e.ended_at),"resolution_note":e.resolution_note} for e in rows]}

@router.get("/shifts/{sid}/report.pdf")
def report(sid:str,a:Actor=Depends(get_current_actor),db:Session=Depends(get_db)):
 row=get_shift(db,a.organization_id,sid);good,bad=totals(db,a.organization_id,sid)
 stops=db.scalars(select(DowntimeEvent).where(DowntimeEvent.organization_id==a.organization_id,DowntimeEvent.shift_id==sid).order_by(DowntimeEvent.started_at)).all()
 try:
  from reportlab.lib import colors
  from reportlab.lib.pagesizes import A4
  from reportlab.lib.units import mm
  from reportlab.lib.styles import getSampleStyleSheet
  from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle
 except ImportError as exc: raise HTTPException(503,"PDF reporting dependency is not installed.") from exc
 out=BytesIO();doc=SimpleDocTemplate(out,pagesize=A4,rightMargin=16*mm,leftMargin=16*mm,topMargin=16*mm,bottomMargin=16*mm);styles=getSampleStyleSheet()
 story=[Paragraph("ForgeSight · Shift Production Report",styles["Title"]),Spacer(1,5*mm),Paragraph(f"Shift {row.shift_code} · {row.id}",styles["Heading2"]),Paragraph(f"Started: {utc_iso(row.started_at)} · Ended: {utc_iso(row.ended_at) or 'In progress'}",styles["BodyText"]),Spacer(1,5*mm)]
 data=[["Metric","Recorded value"],["Target units",str(row.target_units)],["Good units",str(good)],["Rejected units",str(bad)],["Total recorded",str(good+bad)],["Target attainment (good units)",f"{good/row.target_units*100:.1f}%" if row.target_units else "—"],["Planned breaks",f"{row.planned_break_minutes} min"]]
 t=Table(data,colWidths=[85*mm,75*mm]);t.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#17344a")),("TEXTCOLOR",(0,0),(-1,0),colors.white),("GRID",(0,0),(-1,-1),.4,colors.HexColor("#cbd5df")),("PADDING",(0,0),(-1,-1),7)]));story += [t,Spacer(1,6*mm),Paragraph("Downtime events",styles["Heading2"])]
 dtdata=[["Machine","Reason","Started","Ended","Minutes"]]
 for e in stops:
  start=e.started_at if e.started_at.tzinfo else e.started_at.replace(tzinfo=timezone.utc);end=e.ended_at or datetime.now(timezone.utc);end=end if end.tzinfo else end.replace(tzinfo=timezone.utc)
  dtdata.append([e.machine_id,e.reason[:65],utc_iso(e.started_at)[:16],utc_iso(e.ended_at)[:16] if e.ended_at else "OPEN",str(max(0,int((end-start).total_seconds()/60)))])
 dt=Table(dtdata,repeatRows=1,colWidths=[20*mm,55*mm,35*mm,35*mm,18*mm]);dt.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#17344a")),("TEXTCOLOR",(0,0),(-1,0),colors.white),("GRID",(0,0),(-1,-1),.35,colors.HexColor("#cbd5df")),("FONTSIZE",(0,0),(-1,-1),7),("PADDING",(0,0),(-1,-1),5)]));story += [dt,Spacer(1,6*mm),Paragraph("Operator-entered records; not a validated MES record or certified production document.",styles["Italic"])]
 doc.build(story);out.seek(0)
 return StreamingResponse(out,media_type="application/pdf",headers={"Content-Disposition":f'attachment; filename="forgesight-shift-{row.shift_code}-{row.id[:8]}.pdf"'})
