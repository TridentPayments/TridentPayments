// Trident recruiting backend. Paste into a standalone Google Apps Script project.
// Run setupRecruiting once as the owner, then deploy as a web app.
const HEADERS = ['Application ID','Received at','Full name','Email','Phone','City / state','Instagram','Current role','Commitment','Sales experience','Relevant experience','Why Trident','Consent to contact','UTM source','UTM medium','UTM campaign','UTM content','UTM term','Landing page','Referrer','Stage','Assigned recruiter','Screening score','Last contact','Next follow-up','Interview date','Notes','Alert status','First live merchant'];
const STAGES=['New applicant','Contacted','Screening','Interview scheduled','Interview completed','Approved','Onboarding','Field training','Active','Inactive','Rejected'];
const ALERT_COL=28;
function setupRecruiting(){
  const p=PropertiesService.getScriptProperties();
  let id=p.getProperty('SPREADSHEET_ID');
  const ss=id?SpreadsheetApp.openById(id):SpreadsheetApp.create('Trident Payments - Recruiting Applicants');
  if(!id)p.setProperty('SPREADSHEET_ID',ss.getId());
  let sheet=ss.getSheetByName('Applicants');
  if(!sheet){sheet=ss.getSheets()[0];if(sheet.getLastRow()===0)sheet.setName('Applicants');else sheet=ss.insertSheet('Applicants');}
  if(sheet.getMaxColumns()<HEADERS.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),HEADERS.length-sheet.getMaxColumns());
  if(sheet.getLastRow()===0)sheet.appendRow(HEADERS);
  else if(JSON.stringify(sheet.getRange(1,1,1,HEADERS.length).getValues()[0])!==JSON.stringify(HEADERS))throw new Error('Unexpected headers; no changes made.');
  sheet.setFrozenRows(1);
  sheet.getRange(1,1,1,HEADERS.length).setBackground('#20242a').setFontColor('#ffffff').setFontWeight('bold');
  sheet.getRange(2,21,sheet.getMaxRows()-1,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STAGES,true).setAllowInvalid(false).build());
  sheet.getRange(2,2,sheet.getMaxRows()-1,1).setNumberFormat('yyyy-mm-dd hh:mm');
  if(!sheet.getFilter())sheet.getRange(1,1,sheet.getMaxRows(),HEADERS.length).createFilter();
  if(!p.getProperty('RECRUITING_SCRIPT_SECRET'))p.setProperty('RECRUITING_SCRIPT_SECRET',Utilities.getUuid()+Utilities.getUuid());
  if(!p.getProperty('ALERT_EMAIL'))p.setProperty('ALERT_EMAIL','info@trident-payments.com');
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='retryPendingAlerts'))ScriptApp.newTrigger('retryPendingAlerts').timeBased().everyHours(1).create();
  console.log('Private applicant spreadsheet: '+ss.getUrl());
}
function reply(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function safe(v){const s=String(v==null?'':v);return /^[\s]*[=+\-@]/.test(s)?"'"+s:s;}
function doGet(){return reply({ok:false});}
function valid(a){
  if(!a||typeof a!=='object'||a.consent_to_contact!=='yes'||!/^[0-9a-f-]{36}$/i.test(a.request_id||''))return false;
  const limits={full_name:[2,120],email:[3,254],phone:[10,10],city_state:[1,120],current_role:[1,120],why_trident:[20,1500]};
  for(const k in limits){const v=a[k],l=limits[k];if(typeof v!=='string'||v.trim().length<l[0]||v.length>l[1])return false;}
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email)&&/^[2-9]\d{2}[2-9]\d{6}$/.test(a.phone);
}
function doPost(e){
  const p=PropertiesService.getScriptProperties(), secret=p.getProperty('RECRUITING_SCRIPT_SECRET');
  let data;try{const raw=e.postData.contents;if(raw.length>15000)return reply({ok:false});data=JSON.parse(raw);}catch{return reply({ok:false});}
  if(!secret||!data||data.token!==secret||!valid(data.application))return reply({ok:false});
  const a=data.application, lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))return reply({ok:false});
  try{
    const sheet=SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getSheetByName('Applicants');
    const last=sheet.getLastRow();
    if(last>1){
      const existing=sheet.getRange(2,1,last-1,1).createTextFinder(a.request_id).matchEntireCell(true).findNext();
      if(existing)return reply({ok:true,request_id:a.request_id});
    }
    const day=Utilities.formatDate(new Date(),'UTC','yyyy-MM-dd');
    const dayKey='count_'+day;
    const count=Number(p.getProperty(dayKey)||0);
    if(count>=100)return reply({ok:false,code:'rate_limit'});
    // Bound daily intake and repeated submissions from the same address.
    if(last>1){
      const n=Math.min(last-1,500);
      const recent=sheet.getRange(last-n+1,2,n,3).getValues();
      const cutoff=Date.now()-86400000;
      if(recent.filter(r=>r[0] instanceof Date&&r[0].getTime()>=cutoff&&String(r[2]).toLowerCase()===a.email).length>=3)return reply({ok:false,code:'rate_limit'});
    }
    const keys=['full_name','email','phone','city_state','instagram','current_role','commitment','experience_level','relevant_experience','why_trident','consent_to_contact','utm_source','utm_medium','utm_campaign','utm_content','utm_term','landing_page','referrer'];
    sheet.appendRow([a.request_id,new Date(),...keys.map(k=>safe(a[k])),'New applicant','','','','','','','Pending','']);
    const row=sheet.getLastRow();
    p.setProperty(dayKey,String(count+1));
    // Remove stale counters to keep script properties bounded.
    Object.keys(p.getProperties()).filter(k=>k.startsWith('count_')&&k!==dayKey).forEach(k=>p.deleteProperty(k));
    SpreadsheetApp.flush();
    // The record is durable even if the notification service is temporarily down.
    try{sendAlert(sheet,row,p);}catch(err){console.warn('Applicant alert pending; retry scheduled.');}
    return reply({ok:true,request_id:a.request_id});
  }catch(err){console.warn('Recruiting write failed.');return reply({ok:false});}
  finally{lock.releaseLock();}
}
function sendAlert(sheet,row,p){
  if(!p.getProperty('ALERT_EMAIL')||MailApp.getRemainingDailyQuota()<1)return;
  const id=String(sheet.getRange(row,1).getValue());
  MailApp.sendEmail({to:p.getProperty('ALERT_EMAIL'),subject:'New Trident recruiting application',body:'A new application was received. Application ID: '+id+'\nReview privately: '+sheet.getParent().getUrl()});
  sheet.getRange(row,ALERT_COL).setValue('Sent');
}
function retryPendingAlerts(){
  const p=PropertiesService.getScriptProperties(),lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  try{
    const sheet=SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getSheetByName('Applicants');
    const last=sheet.getLastRow();if(last<2)return;
    const pending=sheet.getRange(2,ALERT_COL,last-1,1).createTextFinder('Pending').matchEntireCell(true).findAll();
    for(const cell of pending.slice(0,25)){if(MailApp.getRemainingDailyQuota()<1)break;try{sendAlert(sheet,cell.getRow(),p);}catch{break;}}
  }finally{lock.releaseLock();}
}
