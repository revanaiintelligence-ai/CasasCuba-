/* Sustituto en memoria de @supabase/supabase-js SOLO para pruebas del panel. */
(function () {
  var uuid = function () { return 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); };
  var DB = window.__DB = {
    propiedades: [{ id: 'seed1', referencia: 'CC-0001', titulo: 'Casa semilla', tipo: 'casa', operacion: 'venta', estado: 'publicado', municipio: 'Playa', zona: 'Miramar', precio: 50000, moneda: 'USD', negociable: false, destacada: false, otras_caracteristicas: [], enlaces_fotos: [], representante_id: 'r1', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }],
    fotos: [], ubicaciones: [],
    representantes: [{ id: 'r1', nombre: 'Rolando', whatsapp: '+53 55661906', activo: true, orden: 1 }, { id: 'r2', nombre: 'Yanela', whatsapp: '+53 50153709', activo: true, orden: 2 }],
    config: [{ clave: 'general', valor: { agencia_nombre: 'CasasCuba Real Estate', eslogan: 'Propiedades verificadas. Gestión profesional.', presentacion: 'Prueba', email: '', whatsapp_general: '', mensaje_whatsapp: '' } }]
  };
  var STORAGE = window.__STORAGE = {};
  var seq = 1;
  window.__SESSION = null;
  try { if (sessionStorage.getItem('fake-login')) window.__SESSION = { user: { id: 'u1' } }; } catch (e) {}

  function Q(tabla) { this.t = tabla; this.f = []; this.ord = []; this.op = 'select'; this.ret = false; }
  Q.prototype = {
    select: function (cols, o) { if (this.op === 'select') { this.cols = cols || '*'; this.cnt = o && o.count; } else { this.ret = true; } return this; },
    insert: function (p) { this.op = 'insert'; this.p = p; return this; },
    update: function (p) { this.op = 'update'; this.p = p; return this; },
    delete: function () { this.op = 'delete'; return this; },
    upsert: function (p) { this.op = 'upsert'; this.p = p; return this; },
    eq: function (c, v) { this.f.push(function (r) { return r[c] === v; }); return this; },
    gte: function (c, v) { this.f.push(function (r) { return r[c] != null && Number(r[c]) >= v; }); return this; },
    lte: function (c, v) { this.f.push(function (r) { return r[c] != null && Number(r[c]) <= v; }); return this; },
    or: function (s) {
      var alts = s.split(',').map(function (a) { var m = /^(\w+)\.ilike\.\*(.*)\*$/.exec(a); return m && [m[1], m[2].toLowerCase()]; }).filter(Boolean);
      this.f.push(function (r) { return alts.some(function (a) { return String(r[a[0]] || '').toLowerCase().indexOf(a[1]) > -1; }); }); return this;
    },
    order: function (c, o) { if (!(o && o.referencedTable)) this.ord.push([c, !(o && o.ascending === false)]); return this; },
    limit: function () { return this; },
    range: function (a, b) { this.rg = [a, b]; return this; },
    single: function () { this.one = true; return this; },
    maybeSingle: function () { this.one = 'maybe'; return this; },
    then: function (ok, no) { return Promise.resolve().then(this.run.bind(this)).then(ok, no); },
    run: function () {
      var self = this, tabla = DB[this.t], now = new Date().toISOString();
      if (!tabla) return { data: null, error: { message: 'tabla desconocida ' + this.t } };
      var match = function (r) { return self.f.every(function (fn) { return fn(r); }); };
      var out = function (rows, extra) {
        if (self.one) { if (!rows.length && self.one === true) return { data: null, error: { message: 'No rows' } }; return Object.assign({ data: rows[0] || null, error: null }, extra); }
        return Object.assign({ data: rows, error: null }, extra);
      };
      if (this.op === 'insert') {
        var arr = [].concat(this.p), ins = arr.map(function (o) {
          var r = Object.assign({ id: uuid() }, o);
          if (self.t === 'propiedades') { r.referencia = 'CC-' + String(++seq).padStart(4, '0'); r.created_at = r.updated_at = now; if (['publicado', 'reservado'].indexOf(r.estado) > -1) r.publicada_at = now; }
          if (self.t === 'fotos') r.created_at = now;
          return r;
        });
        tabla.push.apply(tabla, ins); return this.ret ? out(ins) : { data: null, error: null };
      }
      if (this.op === 'update') {
        var rows = tabla.filter(match);
        rows.forEach(function (r) { Object.assign(r, self.p); if (self.t === 'propiedades') { r.updated_at = now; if (['publicado', 'reservado'].indexOf(r.estado) > -1 && !r.publicada_at) r.publicada_at = now; } });
        return this.ret ? out(rows) : { data: null, error: null };
      }
      if (this.op === 'upsert') {
        var k = this.p.clave, ex = tabla.filter(function (r) { return r.clave === k; })[0];
        if (ex) Object.assign(ex, this.p); else tabla.push(Object.assign({}, this.p)); return { data: null, error: null };
      }
      if (this.op === 'delete') {
        var del = tabla.filter(match);
        DB[this.t] = tabla.filter(function (r) { return del.indexOf(r) < 0; });
        if (this.t === 'propiedades') { var ids = del.map(function (r) { return r.id; }); DB.fotos = DB.fotos.filter(function (f) { return ids.indexOf(f.propiedad_id) < 0; }); }
        return { data: null, error: null };
      }
      var res = tabla.filter(match).map(function (r) { return Object.assign({}, r); }), total = res.length;
      this.ord.forEach(function (o) { }); // ordenar por la última clave primero (estable)
      for (var i = this.ord.length - 1; i >= 0; i--) { (function (o) { res.sort(function (a, b) { var x = a[o[0]], y = b[o[0]]; if (x === y) return 0; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : -1) * (o[1] ? 1 : -1); }); })(this.ord[i]); }
      if (this.rg) res = res.slice(this.rg[0], this.rg[1] + 1);
      if (this.t === 'propiedades' && /fotos\(/.test(this.cols || '')) {
        res.forEach(function (r) { r.fotos = DB.fotos.filter(function (f) { return f.propiedad_id === r.id; }).sort(function (a, b) { return (b.principal ? 1 : 0) - (a.principal ? 1 : 0) || a.orden - b.orden; }); });
      }
      return out(res, self.cnt ? { count: total } : {});
    }
  };

  window.supabase = {
    createClient: function () {
      return {
        auth: {
          getSession: function () { return Promise.resolve({ data: { session: window.__SESSION } }); },
          signInWithPassword: function (c) {
            if (c.password !== 'secreta') return Promise.resolve({ error: { message: 'Invalid login credentials' } });
            window.__SESSION = { user: { id: 'u1' } }; return Promise.resolve({ data: {}, error: null });
          },
          signOut: function () { window.__SESSION = null; return Promise.resolve({}); }
        },
        rpc: function (n) { return Promise.resolve({ data: n === 'is_admin' ? (window.__ADMIN !== false) : null, error: null }); },
        from: function (t) { return new Q(t); },
        storage: { from: function () { return {
          upload: function (p, blob, o) { STORAGE[p] = { size: blob.size, type: o.contentType }; return Promise.resolve({ data: { path: p }, error: null }); },
          remove: function (ps) { ps.forEach(function (p) { delete STORAGE[p]; }); return Promise.resolve({ data: [], error: null }); }
        }; } }
      };
    }
  };
})();
