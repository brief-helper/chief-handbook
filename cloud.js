const host='https://vmxudbygfzjzunvhjpht.supabase.co',apikey='sb_publishable_MDcYETJV4EP6pzAqWA0_Jw_lSMw8jl9',bucket='/storage/v1/object/handbook-pdfs'
const adminEntry=location.hash==='#admin'
window.addEventListener('hashchange',()=>location.reload())
if(adminEntry){
 roleTitle.textContent='立法院質詢　／　管理者專區'
 submitLogin.textContent='登入管理後台'
 switchEntry.textContent='返回同仁查閱'
 switchEntry.href='#reader'
 toolsMenu.hidden=false
 demo.hidden=true
}
let token='',admin=false,docs=[],localMode=false
async function api(path,body,method=body?'POST':'GET',binary=false){
 const headers={apikey}
 if(token)headers.Authorization='Bearer '+token
 if(body)headers['Content-Type']=body instanceof File?'application/pdf':'application/json'
 const r=await fetch(host+path,{method,headers,body:body instanceof File?body:JSON.stringify(body),cache:'no-store'})
 if(!r.ok)throw Error(path.includes('/auth/')?'請確認帳號、密碼與信箱驗證狀態':r.status===401?'登入已逾時，請重新登入':'操作失敗（'+r.status+'），請檢查權限及發布設定')
 if(binary)return r.arrayBuffer()
 return r.status===204?null:r.json()
}
function enter(){
 modeBadge.textContent=localMode?'本機試閱':admin?'管理者':'查閱模式'
 gate.hidden=true;app.hidden=false;manage.hidden=!(localMode||admin);logs.hidden=!admin
 manage.textContent=localMode?'選取 PDF':'管理後台'
 add.textContent=localMode?'本機載入':'檢查並發布'
 caution.textContent=localMode?'只在本機讀取，重整即清除。':'將上傳到愛爾蘭 Supabase。同名冊別發布成功後會刪除舊檔，僅限虛構測試資料。'
 search()
}
demo.onclick=()=>{localMode=true;admin=false;enter()}
login.onsubmit=async e=>{
 e.preventDefault()
 const now=new Date(),code=['month','day'].map(k=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',[k]:'2-digit'}).format(now)).join('')
 if(pin.value!==code){notice.textContent='請輸入臺灣今天的日期（月月日日）';return}
 submitLogin.disabled=demo.disabled=true
 try{
 notice.textContent='驗證權限中…'
 token='';const session=await api('/auth/v1/token?grant_type=password',{email:mail.value.trim(),password:pass.value})
 token=session.access_token;pass.value=''
 const authorizedAdmin=(await api('/rest/v1/admin_users?select=user_id')).length>0
 if(adminEntry&&!authorizedAdmin)throw Error('此帳號沒有管理權限，請返回同仁查閱。')
 admin=adminEntry&&authorizedAdmin
 if(!authorizedAdmin&&!(await api('/rest/v1/reader_users?select=user_id')).length)throw Error('帳號尚未授權，請確認管理者或閱覽者名單')
 await loadBooks();enter()
 }catch(err){if(token)try{await api('/auth/v1/logout?scope=local',undefined,'POST')}catch{}notice.textContent=err.message;token='';admin=false;rows=[];list.replaceChildren();paper.replaceChildren();view.hidden=true}
 finally{submitLogin.disabled=demo.disabled=false}
}
async function loadBooks(){
 docs=await api('/rest/v1/documents?select=*&is_active=eq.true&order=updated_at.desc')
 let next=[]
 for(let d of docs){
 notice.textContent='載入 '+d.volume_name
 let b=books.indexOf(d.volume_name);if(b<0)b=books.push(d.volume_name)-1
 let data=await api(bucket+'/'+d.file_path,undefined,'GET',true)
 next.push(...await parseBook(data,d.start_page,b,false))
 }
 rows=next;q.value='';refreshBooks();book.value=''
 if(rows.length){view.hidden=false;document.querySelector('main').style.gridTemplateColumns='';await show(rows[0])}
 stamp.textContent=docs.length?'更新於 '+dateText(docs[0].updated_at):'尚無已發布文件'
 search()
}
function dateText(t){return new Date(t).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})}
logs.onclick=async()=>{
 journal.showModal();entries.textContent='讀取中…'
 try{const data=await api('/rest/v1/upload_logs?select=volume_name,file_name,total_pages,uploaded_at,status&order=uploaded_at.desc')
 entries.textContent=data.length?'':'尚無紀錄'
 for(const d of data){
 const row=document.createElement('div'),title=document.createElement('b'),tag=document.createElement('span'),info=document.createElement('small')
 title.textContent=d.volume_name+' · '+d.file_name
 tag.textContent=d.status==='success'?'成功':'失敗'
 info.textContent=dateText(d.uploaded_at)+'　·　'+d.total_pages+' 頁'
 row.append(title,tag,info);entries.append(row)
 }}
 catch(e){entries.textContent=e.message}
}
async function publish(f,name,n,tmp){
 const path=crypto.randomUUID()+'.pdf',prev=docs.find(d=>d.volume_name===name)?.file_path||null
 if(!confirm('發布「'+name+'」共 '+tmp.length+' 張正文頁？'+(prev?'確認後會取代原版並刪除舊檔。':'')))return false
 msg.textContent='上傳測試檔中…'
 await api(bucket+'/'+path,f)
 let old
 try{old=await api('/rest/v1/rpc/handbook_publish',{p_volume:name,p_file:f.name,p_path:path,p_pages:tmp[0].doc.numPages,p_start:n,p_size:f.size,p_expected:prev})}
 catch(e){throw Error(e.message+'。請重新登入核對是否已發布，未發布的暫存檔可能需手動清理：'+path)}
 if(old)try{await api(bucket,{prefixes:[old]},'DELETE')}catch{alert('新版已發布，舊檔未確認刪除，請到 Storage 核對 '+old)}
 try{await loadBooks()}catch{throw Error('已發布，請重新登入載入新版')}
 return true
}
logout.onclick=async()=>{try{if(token)await api('/auth/v1/logout?scope=local',undefined,'POST')}finally{location.reload()}}
if(adminEntry)fetch('setup.sql').then(r=>r.text()).then(t=>sql.value=t);if(location.hostname.endsWith('github.io'))pack.hidden=true
