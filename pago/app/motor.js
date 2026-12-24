// CDC_MOTOR – PAYBot: envío automático de WhatsApp (se actualiza solo desde la web)
// Lo carga la app "PAYBot Envio" de la Mac cada 5 minutos.
function cdcMotor(ctx) {
  var app = ctx.app, sh = ctx.sh, q = ctx.q, leer = ctx.leer, escribir = ctx.escribir, DIR = ctx.DIR, cfg = ctx.cfg, log = ctx.log;

  function post(body) {
    body.k = cfg.clave;
    var f = DIR + '/pedido.json';
    escribir(f, JSON.stringify(body));
    return JSON.parse(sh('curl -sL --max-time 90 -H "Content-Type: text/plain;charset=utf-8" --data-binary @' + q(f) + ' ' + q(cfg.url)));
  }

  function pantallaBloqueada() {
    try { return /CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(sh('ioreg -n Root -d1 -a')); } catch (e) { return false; }
  }

  function enviar(celular, texto) {
    var url = 'whatsapp://send?phone=' + String(celular).replace(/\D/g, '') + '&text=' + encodeURIComponent(texto);
    sh('open ' + q(url));
    delay(6);
    Application('WhatsApp').activate();
    delay(1.5);
    var se = Application('System Events');
    var frente = se.processes.whose({ frontmost: true })[0].name();
    if (!/whatsapp/i.test(frente)) throw new Error('WhatsApp no quedó al frente (' + frente + ')');
    se.keyCode(36); // Enter
    delay(2.5);
  }

  // Mensaje de prueba que deja el instalador
  var prueba = leer(DIR + '/prueba.json');
  if (prueba) {
    try { sh('rm -f ' + q(DIR + '/prueba.json')); } catch (e) {}
    try {
      var p = JSON.parse(prueba);
      enviar(p.celular, p.texto);
      log('Prueba enviada a ' + p.celular);
      app.displayNotification('Se envió el WhatsApp de prueba.', { withTitle: 'PAYBot' });
    } catch (e) {
      log('Prueba con error: ' + e.message);
      app.displayAlert('No se pudo enviar la prueba', { message: 'Revisá que WhatsApp esté abierto y vinculado, y que «PAYBot Envio» tenga permiso en Ajustes del Sistema → Privacidad y seguridad → Accesibilidad.\n\nDetalle: ' + e.message });
    }
    return;
  }

  var cola;
  try { cola = post({ a: 'cola' }); } catch (e) { log('Sin conexión con la planilla: ' + e.message); return; }
  if (!cola || !cola.ok) { log('La planilla respondió con error: ' + JSON.stringify(cola)); return; }
  var lista = cola.mensajes || [];
  if (!lista.length) return;

  if (pantallaBloqueada()) { log(lista.length + ' mensaje(s) esperando: la pantalla está bloqueada'); return; }
  try { sh('open -Ra WhatsApp'); } catch (e) { log('No encuentro la app WhatsApp en esta Mac'); return; }

  var max = Math.min(lista.length, 40);
  for (var i = 0; i < max; i++) {
    var m = lista[i];
    try {
      enviar(m.celular, m.texto);
      post({ a: 'marcar', fila: m.fila, estado: 'ok' });
      log('Enviado a ' + m.celular);
    } catch (e) {
      log('Error con ' + m.celular + ': ' + e.message);
      try { post({ a: 'marcar', fila: m.fila, estado: 'error' }); } catch (e2) {}
    }
    if (i < max - 1) delay(12 + Math.random() * 13); // pausa entre mensajes
  }
}
