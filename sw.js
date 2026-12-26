/* Scalefy — Service Worker (PWA + Web Push) */
var SW_VERSION = 'scalefy-sw-8';

/* Guarda a venda (push) p/ o app mostrar na LISTA quando abrir — o SW não acessa o localStorage da página.
   Store IndexedDB 'pending' (keyPath id = tag da venda, dedupa re-push). */
function idbPutSale(sale){
  return new Promise(function(res){
    try{
      var r = indexedDB.open('scalefy', 1);
      r.onupgradeneeded = function(){ var db=r.result; if(!db.objectStoreNames.contains('pending')) db.createObjectStore('pending',{keyPath:'id'}); };
      r.onsuccess = function(){ try{ var db=r.result; if(!db.objectStoreNames.contains('pending')){ res(); return; } var tx=db.transaction('pending','readwrite'); tx.objectStore('pending').put(sale); tx.oncomplete=function(){ res(); }; tx.onerror=function(){ res(); }; }catch(e){ res(); } };
      r.onerror = function(){ res(); };
    }catch(e){ res(); }
  });
}

self.addEventListener('install', function(e){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

/* fetch pass-through (necessário p/ o app ser instalável) */
self.addEventListener('fetch', function(e){ /* rede normal */ });

/* PUSH: venda chegando (Fase 2 — enviado pelo Worker) */
self.addEventListener('push', function(event){
  var data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch(e){ data = { body: event.data ? event.data.text() : '' }; }
  var title = data.title || '💰 Nova venda!';
  var opts = {
    body: data.body || '',
    icon: 'icon-192.png',
    badge: 'badge-mono.png',   /* ícone pequeno da barra de status: silhueta $ (Android pinta de branco). */
    vibrate: [120, 60, 120, 60, 200],
    tag: data.tag || ('sale-' + Date.now()),
    renotify: true,
    silent: false,        /* NÃO silenciosa: pede o som de notificação do SO (app fechado/bloqueado). */
    requireInteraction: true, /* mantém na tela até o toque (não some sozinha). */
    data: data
  };
  /* mostra a notificação; se tem app ABERTO avisa p/ tocar o som (poll cuida da lista); se NÃO tem
     (app fechado), GUARDA a venda p/ entrar na lista quando o app abrir. */
  event.waitUntil(
    self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(list){
      var tasks = [ self.registration.showNotification(title, opts) ];
      if (list.length) {
        list.forEach(function(c){ try { c.postMessage({ type:'sale-sound', data: data }); } catch(e){} });
      } else {
        var sid = data.tag || ('sale-' + Date.now());
        tasks.push(idbPutSale({ id: sid, t: Date.now(), title: title, body: opts.body || '', tag: sid }));
      }
      return Promise.all(tasks);
    })
  );
});

/* Clicar na notificação abre/foca o dash */
self.addEventListener('notificationclick', function(event){
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
      for (var i=0;i<list.length;i++){ if ('focus' in list[i]) return list[i].focus(); }
      if (self.clients.openWindow) return self.clients.openWindow('.');
    })
  );
});
