"""Prueba de interfaz de Equipos Metromedics con un Supabase simulado."""
import json, re, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

A = '00000000-0000-0000-0000-00000000000a'; T = '00000000-0000-0000-0000-00000000000c'; M = '00000000-0000-0000-0000-00000000000d'; N = '00000000-0000-0000-0000-00000000000e'
JPG = open('/tmp/xt/eq.jpg', 'rb').read()
now = lambda: time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
DB = {
 'perfiles': [
  {'id': A, 'nombre': 'Andrés Espitia', 'email': 'a@m.co', 'rol': 'admin', 'activo': True, 'created_at': '2026-12-01T10:00:00Z'},
  {'id': T, 'nombre': 'Carlos Pérez', 'email': 'c@m.co', 'rol': 'usuario', 'activo': True, 'created_at': '2026-12-01T10:00:00Z'},
  {'id': M, 'nombre': 'Laura Metróloga', 'email': 'm@m.co', 'rol': 'metrologo', 'activo': True, 'created_at': '2026-12-01T10:00:00Z'},
  {'id': N, 'nombre': 'Nuevo Técnico', 'email': 'n@m.co', 'rol': 'usuario', 'activo': False, 'created_at': '2026-12-03T10:00:00Z'}],
 'clientes': [{'id': 1, 'nombre': 'Clínica Norte', 'ciudad': None, 'creado_por': A, 'created_at': '2026-12-01T10:00:00Z'}],
 'tickets': [], 'fotos': []}
seq = {'c': 1, 't': 0, 'f': 0}
removed = []
USER = T

def filt(rows, q):
    for k, v in q.items():
        if k in ('select', 'order', 'limit'): continue
        v = v[0]
        if v.startswith('eq.'): rows = [r for r in rows if str(r.get(k)) == v[3:]]
        elif v == 'is.null': rows = [r for r in rows if r.get(k) is None]
        elif v == 'not.is.null': rows = [r for r in rows if r.get(k) is not None]
    return rows

def handler(route, req):
    u = urlparse(req.url); path = u.path; q = parse_qs(u.query)
    hdr = {'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range'}
    if req.method == 'OPTIONS': return route.fulfill(status=200, headers=hdr)
    if path.startswith('/storage/v1/object/sign/') and 'token=' in (u.query or ''):
        return route.fulfill(status=200, headers={'content-type': 'image/jpeg', 'access-control-allow-origin': '*'}, body=JPG)
    if path.startswith('/storage/v1/object/sign/'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'signedURL': '/object/sign/x.jpg?token=t'}))
    if path.startswith('/storage/v1/object/fotos') and req.method == 'DELETE':
        removed.extend(json.loads(req.post_data or '{}').get('prefixes', [])); return route.fulfill(status=200, headers=hdr, body='[]')
    if path.startswith('/storage/v1/object/'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'Key': path, 'Id': '1'}))
    if path.startswith('/auth/v1/'): return route.fulfill(status=200, headers=hdr, body=json.dumps({'id': USER, 'aud': 'authenticated'}))
    m = re.match(r'/rest/v1/(rpc/)?(\w+)', path)
    if not m: return route.fulfill(status=404, headers=hdr, body='{}')
    tb = m.group(2)
    if m.group(1):
        b = json.loads(req.post_data or '{}')
        if tb == 'crear_ticket':
            seq['t'] += 1
            DB['tickets'].append({'id': seq['t'], 'cliente_id': b['p_cliente'], 'orden': b['p_orden'].upper(), 'equipo': b['p_equipo'], 'nota': b['p_nota'] or None,
                'creado_por': USER, 'created_at': now(), 'updated_at': now(), 'revisado_at': None, 'revisado_por': None, 'obs_revision': None, 'n_fotos': 0})
            for f in b['p_fotos']:
                assert f['descripcion'] and f['path'].startswith(USER + '/')
                seq['f'] += 1; DB['fotos'].append({'id': seq['f'], 'ticket_id': seq['t'], 'path': f['path'], 'descripcion': f['descripcion'], 'creado_por': USER, 'created_at': now()})
            print('RPC crear_ticket', b['p_orden'], b['p_equipo'], [f['descripcion'] for f in b['p_fotos']])
            return route.fulfill(status=200, headers=hdr, body=json.dumps(seq['t']))
        if tb == 'revisar_ticket':
            t = next(x for x in DB['tickets'] if x['id'] == b['p_id'])
            ps = [f['path'] for f in DB['fotos'] if f['ticket_id'] == t['id']]
            DB['fotos'] = [f for f in DB['fotos'] if f['ticket_id'] != t['id']]
            t.update(revisado_at=now(), revisado_por=USER, obs_revision=b['p_obs'] or None, n_fotos=len(ps))
            print('RPC revisar_ticket', t['id'], len(ps)); return route.fulfill(status=200, headers=hdr, body=json.dumps(ps))
    rows = DB.setdefault(tb, [])
    if req.method == 'POST':
        body = json.loads(req.post_data or '{}'); body = [body] if isinstance(body, dict) else body
        new = []
        for x in body:
            seq['c' if tb == 'clientes' else 'f'] += 1
            new.append({'id': seq['c' if tb == 'clientes' else 'f'], 'creado_por': USER, 'created_at': now(), **x})
        rows.extend(new)
        return route.fulfill(status=201, headers=hdr, body=json.dumps(new[0] if 'vnd.pgrst.object' in req.headers.get('accept', '') else new))
    sel = filt(rows, q)
    if req.method == 'PATCH':
        for r in sel: r.update(json.loads(req.post_data))
        return route.fulfill(status=204, headers=hdr, body='')
    if req.method == 'DELETE':
        DB[tb] = [r for r in rows if r not in sel]; return route.fulfill(status=204, headers=hdr, body='')
    if 'vnd.pgrst.object' in req.headers.get('accept', ''): return route.fulfill(status=200, headers=hdr, body=json.dumps(sel[0] if sel else None))
    return route.fulfill(status=200, headers=hdr, body=json.dumps(sel))

def sesion(uid):
    return json.dumps({'access_token': 'x.e30.y', 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600,
                       'refresh_token': 'r', 'user': {'id': uid, 'email': 'x@m.co', 'aud': 'authenticated', 'app_metadata': {}, 'user_metadata': {}}})
errs = []
def abrir(b, uid, w=390):
    global USER; USER = uid
    ctx = b.new_context(viewport={'width': w, 'height': 844}); ctx.route('https://x.supabase.co/**', handler)
    ctx.add_init_script(f"localStorage.setItem('sb-x-auth-token', {json.dumps(sesion(uid))})")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:4173/'); return ctx, pg
foto = lambda n: {'name': n, 'mimeType': 'image/jpeg', 'buffer': JPG}

with sync_playwright() as p:
    b = p.chromium.launch()
    # Técnico crea cliente nuevo y un equipo con 2 fotos
    ctx, pg = abrir(b, T); pg.wait_for_selector('text=No hay equipos en revisión.'); pg.screenshot(path='/tmp/q0.png')
    pg.click('nav >> text=+ Nuevo'); pg.fill('#cliente', 'Hospital San José'); pg.click('text=+ Crear cliente')
    pg.wait_for_selector('.ochip:has-text("Hospital San José")')
    pg.fill('#orden', '5001 cal mmcs'); pg.fill('#equipo', 'Monitor de signos vitales')
    pg.set_input_files('.up:not(.cam) input', files=[foto('a.jpg'), foto('b.jpg')]); pg.wait_for_selector('.fnew >> nth=1')
    pg.click('button.big'); pg.wait_for_selector('text=Cada foto necesita su descripción.')
    pg.locator('.fnew input').nth(0).fill('Consultorio 1'); pg.screenshot(path='/tmp/q1.png', full_page=True)
    pg.locator('.fnew input').nth(1).fill('Placa de datos')
    pg.click('button.big'); pg.wait_for_selector('h2:has-text("Monitor de signos vitales")', timeout=8000); pg.wait_for_selector('figcaption:has-text("Consultorio 1")')
    pg.screenshot(path='/tmp/q2.png', full_page=True)
    assert pg.locator('text=Marcar como revisado').count() == 0, 'técnico no debe revisar'
    ctx.close()
    # Otro usuario (admin) agrega un equipo al mismo cliente desde la pestaña Clientes
    ctx, pg = abrir(b, A); pg.wait_for_selector('text=Hospital San José'); pg.screenshot(path='/tmp/q3.png')
    pg.click('text=Hospital San José'); pg.wait_for_selector('text=Orden 5001-CAL-MMCS')
    pg.click('text=+ Cargar equipo a este cliente'); pg.wait_for_selector('.ochip:has-text("Hospital San José")')
    pg.fill('#orden', '5002-CAL-MMCS'); pg.fill('#equipo', 'Balanza pediátrica')
    pg.set_input_files('.up:not(.cam) input', files=[foto('c.jpg')]); pg.locator('.fnew input').nth(0).fill('Sala de pediatría')
    pg.click('button.big'); pg.wait_for_selector('h2:has-text("Balanza pediátrica")', timeout=8000)
    pg.click('text=‹ Volver'); pg.wait_for_selector('text=Orden 5002-CAL-MMCS'); pg.screenshot(path='/tmp/q4.png', full_page=True)
    pg.click('nav >> text=Usuarios'); pg.wait_for_selector('text=Por activar (1)'); pg.screenshot(path='/tmp/q5.png', full_page=True)
    pg.click('button:has-text("Activar")'); pg.wait_for_timeout(400)
    assert next(x for x in DB['perfiles'] if x['id'] == N)['activo']
    ctx.close()
    # Metrólogo revisa el primer equipo: se borran fotos
    ctx, pg = abrir(b, M); pg.click('text=Hospital San José'); pg.click('text=Monitor de signos vitales')
    pg.wait_for_selector('figcaption:has-text("Placa de datos")')
    pg.set_input_files('.up:not(.cam) input', files=[foto('d.jpg')]); pg.locator('.fnew input').nth(0).fill('Accesorios'); pg.click('text=Subir 1 foto')
    pg.wait_for_selector('figcaption:has-text("Accesorios")'); pg.click('text=Marcar como revisado'); pg.fill('#obs', 'OK, se ingresa a calibración')
    pg.screenshot(path='/tmp/q6.png', full_page=True)
    pg.click('text=Confirmar revisión'); pg.wait_for_selector('text=Orden 5002-CAL-MMCS'); pg.wait_for_timeout(300)
    assert pg.locator('text=Monitor de signos vitales').count() == 0
    print('archivos borrados del storage', removed)
    pg.click('button:has-text("Revisados")'); pg.wait_for_selector('text=Monitor de signos vitales'); pg.screenshot(path='/tmp/q7.png', full_page=True)
    pg.click('text=Monitor de signos vitales'); pg.wait_for_selector('text=se eliminaron al revisar'); pg.screenshot(path='/tmp/q8.png', full_page=True)
    ctx.close()
    ctx, pg = abrir(b, N); pg.wait_for_timeout(500)
print('fotos restantes', len(DB['fotos']), 'ERRS', errs)
