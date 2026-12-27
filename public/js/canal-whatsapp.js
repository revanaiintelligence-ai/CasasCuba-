// Icono del canal de WhatsApp en el chat. El enlace sale de la configuración general (clave whatsapp_canal).
// Solo se muestra si la administradora guardó un enlace válido de whatsapp.com.
(function () {
  var a = document.getElementById('wa-canal');
  var ENV = window.CC_ENV || {};
  if (!a || !ENV.supabaseUrl || !ENV.anonKey) return;
  var h = { apikey: ENV.anonKey, Accept: 'application/json' };
  if (String(ENV.anonKey).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + ENV.anonKey;
  fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/config?clave=eq.general&select=valor', { headers: h })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (filas) {
      var url = filas[0] && filas[0].valor && filas[0].valor.whatsapp_canal;
      if (typeof url === 'string' && /^https:\/\/(chat\.)?whatsapp\.com\//.test(url)) {
        a.href = url;
        a.hidden = false;
      }
    })
    .catch(function () { /* sin canal configurado: el icono permanece oculto */ });
})();
