const CATEGORIES=['Water supply','Roads','Sanitation','Streetlights','Electricity','Other'];
const STATUSES=['Pending','In Progress','Resolved'];
const now=()=>new Date().toISOString();
const day=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const wardName=i=>'Ward '+String(i).padStart(2,'0');
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const err=(status,message)=>Object.assign(new Error(message),{status});
const text=(v,max=200)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw err(400,'Check required fields and field lengths.');return v.trim()};
const choice=(v,allowed)=>{if(!allowed.includes(v))throw err(400,'Invalid selection.');return v};
const int=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw err(400,'Invalid numeric value.');return v};
const id=p=>p+'-'+crypto.randomUUID().toUpperCase();
const read=async(req)=>{const raw=await req.text();if(raw.length>4_000_000)throw err(413,'Photo or request is too large.');try{return JSON.parse(raw)}catch{throw err(400,'Invalid request.')}};
async function identity(authenticated,env){
 if(!authenticated)return null;
 const uid=authenticated.id,email=authenticated.email.toLowerCase();
 const isOwner=!!env.GRAMSETU_ADMIN_EMAIL&&email===env.GRAMSETU_ADMIN_EMAIL.toLowerCase().trim();
 const member=isOwner?null:await env.DB.prepare('SELECT role,ward FROM staff WHERE email=?').bind(email).first();
 return {id:uid,email,role:isOwner?'admin':member?.role||'resident',ward:member?.ward||null,owner:isOwner};
}
async function panchayat(env){return await env.DB.prepare('SELECT name,district,state,wards FROM panchayat WHERE id=1').first()}
function mustUser(user){if(!user)throw err(401,'Sign in to continue.')}
function mustAdmin(user){mustUser(user);if(user.role!=='admin')throw err(403,'Administrator access required.')}
function mayUpdate(user,r){return !!user&&(user.role==='admin'||(user.role==='ward_member'&&user.ward===r.ward))}
function protectMutation(req){if(!['GET','HEAD'].includes(req.method)){const origin=req.headers.get('Origin');if(origin!==new URL(req.url).origin)throw err(403,'Request origin not allowed.');if(!req.headers.get('content-type')?.includes('application/json'))throw err(415,'JSON required.')}}
async function storePhoto(value,env){
 if(!value)return null;
 if(typeof value!=='string'||value.length>3_000_000)throw err(400,'Image exceeds the upload limit.');
 const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
 if(!m)throw err(400,'Select a valid JPEG, PNG or WebP photo.');
 let bytes;try{bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))}catch{throw err(400,'Invalid image.')}
 const valid=m[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:m[1]==='png'?bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71:bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80;
 if(!valid||bytes.length<16)throw err(400,'Invalid image format.');
 const key=crypto.randomUUID()+'.'+m[1];
 await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/'+m[1]}});
 return key
}
function publicComplaint(r,user){return {id:r.id,title:r.title,category:r.category,ward:r.ward,location:r.location,description:r.description,priority:r.priority,status:r.status,photo:r.photo?'/api/photo/'+r.photo:null,repairPhoto:r.repair_photo?'/api/photo/'+r.repair_photo:null,geo:r.lat!==null&&r.lng!==null&&(user?.id===r.resident_id||mayUpdate(user,r))?{lat:r.lat,lng:r.lng}:null,date:day(r.created_at),history:JSON.parse(r.history),mine:r.resident_id===user?.id}}
const publicFund=r=>({...r,date:day(r.updated_at),maintenance_total:Number(r.maintenance_total||0)});
const fundSelect="SELECT f.*,COALESCE((SELECT SUM(m.amount) FROM maintenance_costs m WHERE m.fund_id=f.id),0)::integer AS maintenance_total FROM funds f";
const publicPost=({actor_id,...p})=>p;
const dateOnly=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v||v>day(now()))throw err(400,'Enter a valid expense date, not in the future.');return v};

export async function handleApi(req,env,authenticated){
 const url=new URL(req.url),path=url.pathname.slice(4),method=req.method;
 protectMutation(req);
 const user=await identity(authenticated,env);
 if(path==='/health'&&method==='GET'){await env.DB.prepare('SELECT 1').first();return json({ok:true})}
 if(path==='/session'&&method==='GET')return json({user:user?{email:user.email,role:user.role,ward:user.ward}:null});
 mustUser(user);
 if(path==='/bootstrap'&&method==='GET'){
  const config=await panchayat(env);
  const none=Promise.resolve({results:[]}),admin=user.role==='admin',staff=admin||user.role==='ward_member';
  const [complaints,funds,maintenance,posts]=await Promise.all([
   env.DB.prepare('SELECT * FROM complaints ORDER BY created_at DESC LIMIT 2000').all(),
   admin?env.DB.prepare(fundSelect+' ORDER BY f.updated_at DESC LIMIT 2000').all():none,
   admin?env.DB.prepare('SELECT m.*,f.name AS fund_name,c.title AS complaint_title FROM maintenance_costs m JOIN funds f ON f.id=m.fund_id LEFT JOIN complaints c ON c.id=m.complaint_id ORDER BY m.expense_date DESC,m.created_at DESC LIMIT 2000').all():none,
   env.DB.prepare("SELECT * FROM community_posts WHERE (?=1 OR audience='everyone') AND (?=1 OR state<>'archived') ORDER BY updated_at DESC LIMIT 500").bind(staff?1:0,admin?1:0).all()
  ]);
  return json({user:{email:user.email,role:user.role,ward:user.ward},config,complaints:complaints.results.map(c=>publicComplaint(c,user)),funds:funds.results.map(publicFund),maintenance:maintenance.results,posts:posts.results.map(publicPost)});
 }
 if(path==='/settings'&&method==='POST'){
  mustAdmin(user); const b=await read(req),count=int(b.wards,1,100);
  const old=await panchayat(env);
  if(old&&count<old.wards)throw err(409,'Ward count cannot be reduced after setup. Contact the administrator.');
  await env.DB.prepare('INSERT INTO panchayat(id,name,district,state,wards,updated_at) VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,district=excluded.district,state=excluded.state,wards=excluded.wards,updated_at=excluded.updated_at').bind(text(b.name),text(b.district),text(b.state),count,now()).run();
  return json(await panchayat(env));
 }
 if(path==='/staff'&&method==='GET'){mustAdmin(user);return json((await env.DB.prepare('SELECT email,role,ward FROM staff ORDER BY email').all()).results)}
 if(path==='/staff'&&method==='POST'){mustAdmin(user);const b=await read(req),email=text(b.email,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw err(400,'Enter a valid email address.');
  const config=await panchayat(env);if(!config)throw err(409,'Set up the Panchayat first.');
  const ward=choice(b.ward,Array.from({length:config.wards},(_,i)=>wardName(i+1)));
  await env.DB.prepare("INSERT INTO staff(email,role,ward,created_at) VALUES(?,'ward_member',?,?) ON CONFLICT(email) DO UPDATE SET role='ward_member',ward=excluded.ward").bind(email,ward,now()).run();return json({ok:true})
 }
 if(path==='/staff/remove'&&method==='POST'){mustAdmin(user);const b=await read(req);await env.DB.prepare('DELETE FROM staff WHERE email=?').bind(text(b.email,254).toLowerCase()).run();return json({ok:true})}
 if(path==='/complaints'&&method==='POST'){
  const b=await read(req),config=await panchayat(env);if(!config)throw err(409,'Set up the Panchayat first.');
  const title=text(b.title,120),category=choice(b.category,CATEGORIES),ward=choice(b.ward,Array.from({length:config.wards},(_,i)=>wardName(i+1))),location=text(b.location,140),description=text(b.description,2000),priority=choice(b.priority,['Low','Medium','High']);
  let lat=null,lng=null;if(b.geo!=null){if(!Number.isFinite(b.geo.lat)||!Number.isFinite(b.geo.lng)||Math.abs(b.geo.lat)>90||Math.abs(b.geo.lng)>180)throw err(400,'Invalid location.');lat=b.geo.lat;lng=b.geo.lng}
  const photo=await storePhoto(b.photo,env),cid=id('GS'),at=now(),history=JSON.stringify([{status:'Pending',date:day(at),note:'Complaint submitted for ward-member review.'}]);
  try{await env.DB.prepare("INSERT INTO complaints(id,resident_id,title,category,ward,location,description,priority,status,photo,lat,lng,history,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'Pending',?,?,?,?,?,?)").bind(cid,user.id,title,category,ward,location,description,priority,photo,lat,lng,history,at,at).run()}catch(e){if(photo)await env.BUCKET.delete(photo);throw e}
  return json(publicComplaint(await env.DB.prepare('SELECT * FROM complaints WHERE id=?').bind(cid).first(),user),201);
 }
 const update=/^\/complaints\/([\w-]+)\/status$/.exec(path);
 if(update&&method==='PATCH'){
  const c=await env.DB.prepare('SELECT * FROM complaints WHERE id=?').bind(update[1]).first();if(!c)throw err(404,'Complaint not found.');if(!mayUpdate(user,c))throw err(403,'Ward member access required.');
  const b=await read(req),expected=c.status==='Pending'?'In Progress':c.status==='In Progress'?'Resolved':null;if(!expected||b.status!==expected)throw err(409,'Invalid status transition.');
  const note=text(b.note,2000);if(expected==='Resolved'&&!b.repairPhoto)throw err(400,'A repair photo is required.');
  const photo=expected==='Resolved'?await storePhoto(b.repairPhoto,env):null;
  const at=now(),history=JSON.stringify([...JSON.parse(c.history),{status:expected,date:day(at),note}]);
  let result;try{result=await env.DB.prepare('UPDATE complaints SET status=?, repair_photo=COALESCE(?,repair_photo), history=?, updated_at=? WHERE id=? AND status=?').bind(expected,photo,history,at,c.id,c.status).run()}catch(e){if(photo)await env.BUCKET.delete(photo);throw e}
  if(!result.meta.changes){if(photo)await env.BUCKET.delete(photo);throw err(409,'This complaint was updated. Refresh and try again.')}
  return json(publicComplaint(await env.DB.prepare('SELECT * FROM complaints WHERE id=?').bind(c.id).first(),user));
 }
 const fundPath=/^\/funds(?:\/([\w-]+))?$/.exec(path);
 if(fundPath)mustAdmin(user);
 if(fundPath&&method==='GET'){
  if(fundPath[1]){const f=await env.DB.prepare(fundSelect+' WHERE f.id=?').bind(fundPath[1]).first();if(!f)throw err(404,'Project not found.');return json(publicFund(f))}
  return json((await env.DB.prepare(fundSelect+' ORDER BY f.updated_at DESC').all()).results.map(publicFund));
 }
 if(fundPath&&((method==='POST'&&!fundPath[1])||(method==='PATCH'&&fundPath[1]))){
  const config=await panchayat(env);if(!config)throw err(409,'Set up the Panchayat first.');
  const b=await read(req),allocated=int(b.allocated,1,1000000000),spent=int(b.spent,0,allocated);
  return await env.DB.transaction(async db=>{
  if(fundPath[1]&&!await db.prepare('SELECT id FROM funds WHERE id=? FOR UPDATE').bind(fundPath[1]).first())throw err(404,'Project not found.');
  const old=fundPath[1]?await db.prepare(fundSelect+' WHERE f.id=?').bind(fundPath[1]).first():null;
  if(old&&spent<old.maintenance_total)throw err(400,'Total spending cannot be less than recorded maintenance expenses.');
  const f={id:old?.id||id('FD'),name:text(b.name,160),category:text(b.category,100),ward:choice(b.ward,['All wards',...Array.from({length:config.wards},(_,i)=>wardName(i+1))]),source:text(b.source,150),reference:text(b.reference,250),description:text(b.description,2000),allocated,spent,status:choice(b.status,STATUSES),updated_at:now()};
  const stmt=old
  ?db.prepare("UPDATE funds SET name=?,category=?,ward=?,source=?,reference=?,description=?,allocated=?,spent=?,status=?,updated_at=? WHERE id=?").bind(f.name,f.category,f.ward,f.source,f.reference,f.description,f.allocated,f.spent,f.status,f.updated_at,f.id)
  :db.prepare('INSERT INTO funds(id,name,category,ward,source,reference,description,allocated,spent,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(...Object.values(f));
  await stmt.run();
  await db.prepare('INSERT INTO fund_audit(id,fund_id,actor_id,previous_data,new_data,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),f.id,user.id,old?JSON.stringify(old):null,JSON.stringify(f),now()).run();
  return json(publicFund({...f,maintenance_total:old?.maintenance_total||0}),old?200:201);
  });
 }
 if(path==='/maintenance'&&method==='POST'){
  mustAdmin(user);const b=await read(req),amount=int(b.amount,1,1000000000),fundId=text(b.fund_id,100),complaintId=b.complaint_id?text(b.complaint_id,100):null;
  return await env.DB.transaction(async db=>{
    const f=await db.prepare('SELECT * FROM funds WHERE id=? FOR UPDATE').bind(fundId).first();if(!f)throw err(404,'Select an existing fund.');
    if(f.spent+amount>f.allocated)throw err(409,'Maintenance cost exceeds the remaining fund balance.');
    if(complaintId){const c=await db.prepare('SELECT ward FROM complaints WHERE id=?').bind(complaintId).first();if(!c)throw err(404,'Complaint not found.');if(f.ward!=='All wards'&&c.ward!==f.ward)throw err(400,'Choose a complaint in the selected fund’s ward.')}
    const record={id:id('MC'),fund_id:fundId,complaint_id:complaintId,title:text(b.title,160),amount,expense_date:dateOnly(b.expense_date),reference:text(b.reference,250),note:text(b.note,2000),actor_id:user.id,created_at:now()};
    await db.prepare('INSERT INTO maintenance_costs(id,fund_id,complaint_id,title,amount,expense_date,reference,note,actor_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(...Object.values(record)).run();
    await db.prepare('INSERT INTO fund_audit(id,fund_id,actor_id,previous_data,new_data,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),fundId,user.id,JSON.stringify({spent:f.spent}),JSON.stringify({spent:f.spent+amount,maintenance_id:record.id}),record.created_at).run();
    await db.prepare('UPDATE funds SET spent=spent+?,updated_at=? WHERE id=?').bind(amount,record.created_at,fundId).run();
    return json({record:{...record,fund_name:f.name},fund:publicFund(await db.prepare(fundSelect+' WHERE f.id=?').bind(fundId).first())},201);
  });
 }
 const postPath=/^\/community(?:\/([\w-]+))?$/.exec(path);
 if(postPath&&((method==='POST'&&!postPath[1])||(method==='PATCH'&&postPath[1]))){
  mustAdmin(user);const b=await read(req),old=postPath[1]?await env.DB.prepare('SELECT * FROM community_posts WHERE id=?').bind(postPath[1]).first():null;
  if(postPath[1]&&!old)throw err(404,'Message or meeting not found.');
  if(old&&b.state&&b.state!=='published'){
   const state=choice(b.state,[old.kind==='meeting'?'cancelled':'archived']);
   await env.DB.prepare('UPDATE community_posts SET state=?,updated_at=? WHERE id=?').bind(state,now(),old.id).run();
   return json(publicPost({...old,state,updated_at:now()}));
  }
  const kind=choice(b.kind,['meeting','notice']),audience=choice(b.audience,['everyone','staff']),priority=choice(b.priority,['normal','important']);
  let meeting_at=null,venue=null;
  if(kind==='meeting'){
   const time=typeof b.meeting_at==='string'?Date.parse(b.meeting_at):NaN;
   if(!Number.isFinite(time)||time<=Date.now())throw err(400,'Select a future meeting date and time.');
   meeting_at=new Date(time).toISOString();venue=text(b.venue,250);
  }
  if(old&&old.state!=='published')throw err(409,'Cancelled or archived posts cannot be edited.');
  const p={id:old?.id||id('CM'),kind,title:text(b.title,160),body:text(b.body,3000),audience,priority,meeting_at,venue,state:'published',actor_id:user.id,created_at:old?.created_at||now(),updated_at:now()};
  await env.DB.prepare('INSERT INTO community_posts(id,kind,title,body,audience,priority,meeting_at,venue,state,actor_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,title=excluded.title,body=excluded.body,audience=excluded.audience,priority=excluded.priority,meeting_at=excluded.meeting_at,venue=excluded.venue,updated_at=excluded.updated_at').bind(...Object.values(p)).run();
  return json(publicPost(p),old?200:201);
 }
 const imagePath=/^\/photo\/([\w-]+\.(?:jpeg|png|webp))$/.exec(path);
 if(imagePath&&method==='GET'){const row=await env.DB.prepare('SELECT id FROM complaints WHERE photo=? OR repair_photo=? LIMIT 1').bind(imagePath[1],imagePath[1]).first();if(!row)throw err(404,'Photo not found.');const o=await env.BUCKET.get(imagePath[1]);if(!o)throw err(404,'Photo not found.');return new Response(o.body,{headers:{'content-type':o.httpMetadata?.contentType||'image/jpeg','cache-control':'private,no-store','x-content-type-options':'nosniff'}})}
 throw err(404,'Not found.')
}

export async function dispatch(req,env,authenticated){try{return await handleApi(req,env,authenticated)}catch(e){if(!e.status)console.error('GramSetu API error:',e.code||e.name);return json({error:e.status?e.message:'The service is temporarily unavailable. Please try again.'},e.status||500)}}
