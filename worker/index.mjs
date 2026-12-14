class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const json = (body, status = 200) => Response.json(body, {status, headers: {"Cache-Control": "no-store"}});
const page = (html) => new Response(html, {headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}});
const owns = (object, key) => !!object && Object.hasOwn(object, key);

function displayName(user) {
  return "pilot-" + user.slice(0, 7);
}

async function identity(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  if (!id) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function fleet(a){
  const totals=[2,4,6];
  if(!Array.isArray(a)||a.length!==3||!a.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=totals[i])||!a.some(Boolean)||!a.some((n,i)=>n<totals[i]))
    throw new RequestError("Leave at least one ship on each field.");
  return [a,totals.map((n,i)=>n-a[i])].map(row=>row.flatMap((n,i)=>Array(n).fill(i)));
}
const playerName=(id,name)=>id==='cpu'?'Computer':name||displayName(id);
const selectGame=`SELECT g.*,a.username AS host,b.username AS guest FROM games g
 LEFT JOIN accounts a ON a.id=g.owner LEFT JOIN accounts b ON b.id=g.rival`;
const busy="SELECT 1 FROM games WHERE (owner=? OR rival=?) AND phase IN ('open','private','live') AND turn>?";
function summary(g,user){
  const data=JSON.parse(g.data), mine=g.owner===user?'p':'e';
  const done=g.phase==='ended'||g.turn<=Date.now();
  const names={p:playerName(g.owner,g.host),e:g.rival?playerName(g.rival,g.guest):null};
  const common={id:g.id,mine,names,now:Date.now()};
  if(done)return {...common,phase:'ended',time:g.turn,result:!g.winner?'Draw':g.winner===user?'Victory':'Defeat',
    detail:data.forfeit?(g.winner===user?'Opponent forfeited':'You forfeited'):data.rounds+' rounds · '+data.left[mine]+' ships left'};
  if(!g.rival)return {...common,phase:g.phase,code:g.code};
  return {...common,phase:'live',start:data.start,plan:data.plan,seed:data.seed};
}
function resolve(plan){
  const seed=1+parseInt(entropy(3),16), outcome=simulate(plan,seed);
  const start=Date.now()+3500;
  return {plan,seed,start,...outcome,end:start+Math.ceil(outcome.frames*1000/60)};
}
async function matches(db,user,path,method,body){
  const now=Date.now();
  if(method==='GET'&&path==='/api/rooms'){
    const active=await db.prepare(selectGame+" WHERE (g.owner=? OR g.rival=?) AND g.phase IN ('open','private','live') AND g.turn>? LIMIT 1").bind(user,user,now).first();
    const rows=await db.prepare(selectGame+" WHERE g.phase='open' AND g.turn>? AND g.owner<>? ORDER BY g.id DESC LIMIT 30").bind(now,user).all();
    return json({active:active?summary(active,user):null,rooms:rows.results.map(g=>({id:g.id,name:playerName(g.owner,g.host)}))});
  }
  if(method==='GET'&&path==='/api/log'){
    const rows=await db.prepare(selectGame+" WHERE (g.owner=? OR g.rival=?) AND g.phase IN ('live','ended') AND g.turn<=? ORDER BY g.turn DESC LIMIT 100").bind(user,user,now).all();
    return json(rows.results.map(g=>summary(g,user)));
  }
  if(method==='POST'&&path==='/api/rooms'){
    const p=fleet(body.split),mode=body.mode;
    if(!['open','private','solo','join'].includes(mode))throw new RequestError('Choose a mode.');
    let row;
    if(mode==='join'){
      const code=String(body.code||'').trim().toUpperCase();
      const room=await db.prepare("SELECT * FROM games WHERE ((phase='open' AND id=?) OR (phase='private' AND code=?)) AND owner<>? AND turn>?").bind(Number(body.id)||0,code,user,now).first();
      if(!room)throw new RequestError('Room unavailable. Check the code or choose another room.');
      const data=resolve({p:JSON.parse(room.data).p,e:p});
      row=await db.prepare(`UPDATE games SET rival=?,phase='live',turn=?,winner=?,data=? WHERE id=? AND rival IS NULL AND turn>? AND NOT EXISTS (${busy}) RETURNING id`)
        .bind(user,data.end,data.win==='p'?room.owner:data.win==='e'?user:null,JSON.stringify(data),room.id,now,user,user,now).first();
    }else{
      const solo=mode==='solo',data=solo?resolve({p,e:[[0,1,2,2,2,2,2,2],[0,1,2,2,2,2,2,2]]}):{p};
      row=await db.prepare(`INSERT INTO games(owner,rival,phase,turn,code,data,winner) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (${busy}) RETURNING id`)
        .bind(user,solo?'cpu':null,solo?'live':mode,data.end||now+600000,entropy(4).toUpperCase(),JSON.stringify(data),data.win==='p'?user:data.win==='e'?'cpu':null,user,user,now).first();
    }
    if(!row)throw new RequestError('Room taken or match already active. Check the lobby.',409);
    return json(row);
  }
  const match=path.match(/^\/api\/rooms\/(\d+)$/);
  if(!match)throw new RequestError('Page not found.',404);
  const id=Number(match[1]);
  if(method==='POST'){
    if(!['leave','cancel'].includes(body.action))throw new RequestError('Unknown action.');
    const left=await db.prepare("UPDATE games SET phase=CASE WHEN rival IS NULL THEN 'cancelled' ELSE 'ended' END,turn=?,winner=CASE WHEN owner=? THEN rival ELSE owner END,data=? WHERE id=? AND (owner=? OR rival=?) AND phase IN ('open','private','live') AND turn>? AND (?='leave' OR rival IS NULL) RETURNING id")
      .bind(now,user,'{"forfeit":true}',id,user,user,now,body.action).first();
    return json({left:!!left});
  }
  const game=await db.prepare(selectGame+" WHERE g.id=? AND (g.owner=? OR g.rival=?) AND g.phase IN ('open','private','live','ended')").bind(id,user,user).first();
  if(!game||(!game.rival&&game.turn<=now))throw new RequestError('Room expired or closed.',404);
  return json(summary(game,user));
}

async function serve(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (method === "GET" && owns(ASSETS, path)) {
    const [type, body, binary] = ASSETS[path];
    return new Response(binary ? Uint8Array.from(atob(body), c => c.charCodeAt(0)) : body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": /\.[0-9a-f]{12}\.js$/.test(path) ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
      },
    });
  }
  if (path === "/") return page(PAGES.guest);
  if (path === "/sortie") return Response.redirect(new URL("/", url));
  const db = env.DB;
  const account = await accountSession(request,db);
  const user = account?.id || await identity(request);
  if (path === "/lobby") return page(user ? PAGES.lobby.replace("<!--SESSION_CONTROLS-->", account ? '<button class="text-button" type="button" data-signout>Sign out</button>' : '<a href="/signout-with-chatgpt?return_to=%2F" target="_top">Sign out</a>') : PAGES.signin.replace("RETURN_PATH","%2Flobby"));
  if(path==='/battle-log')return page(user?PAGES.log.replace('PILOT_KEY',encodeURIComponent(user)):PAGES.signin.replace("RETURN_PATH","%2Fbattle-log"));
  const gamePage = path.match(/^\/games\/(\d+)$/);
  if(path==="/games/match")return Response.redirect(new URL("/lobby",url));
  if (gamePage) {
    if (!user) return Response.redirect(new URL("/lobby", url));
    return page(PAGES.game);
  }
  if (!path.startsWith("/api/")) return json({error: "Page not found."}, 404);
  let body;
  if (method === "POST") {
    if (request.headers.get("X-Planet-War") !== "1" ||
        request.headers.get("Origin") !== url.origin ||
        !request.headers.get("Content-Type")?.startsWith("application/json")) {
      throw new RequestError("Send a JSON request from Planet War.", 403);
    }
    const source = await request.text();
    if (source.length > 32768) throw new RequestError("Request is too large.", 413);
    try { body = JSON.parse(source); } catch { throw new RequestError("Expected JSON."); }
    if (!body || Array.isArray(body) || typeof body !== "object") throw new RequestError("Expected a JSON object.");
  }
  if (method === "POST" && path === "/api/signup") return authenticate(request,db,body,true);
  if (method === "POST" && path === "/api/login") return authenticate(request,db,body,false);
  if (method === "POST" && path === "/api/logout") return endSession(request,db);
  if (!user) throw new RequestError("Sign in to continue.", 401);
  return matches(db,user,path,method,body);
}

export default {async fetch(request, env) {
  try {
    return await serve(request, env);
  } catch (error) {
    if (error instanceof RequestError) return json({error: error.message}, error.status);
    console.error(error.message);
    return json({error: "Could not complete that request. Try again shortly."}, 500);
  }
}};
