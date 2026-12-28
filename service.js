var http = require('http');
var net = require('net');
var PORT = 26101;

/* Fala com o canal de desenvolvedor da propria TV (mesmo protocolo do sdb) */
function shell(cmd, done) {
  var buf = new Buffer(0), out = '', finished = false;
  var sock = net.connect(PORT, '127.0.0.1');
  function end(err) { if (finished) return; finished = true; clearTimeout(timer); sock.destroy(); done(out, err); }
  var timer = setTimeout(function () { end('tempo'); }, 7000);
  function send(tag, a0, a1, text) {
    var data = new Buffer(text || '', 'utf8'), h = new Buffer(24), sum = 0, i;
    for (i = 0; i < data.length; i++) sum += data[i];
    var c = new Buffer(tag).readUInt32LE(0);
    [c, a0, a1, data.length, sum, (c ^ 0xffffffff) >>> 0].forEach(function (v, n) { h.writeUInt32LE(v, n * 4); });
    sock.write(Buffer.concat([h, data]));
  }
  sock.on('connect', function () { send('CNXN', 0x01000000, 4096, 'host::\0'); });
  sock.on('error', function (e) { end(e.code); });
  sock.on('close', function () { end(); });
  sock.on('data', function (d) {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 24) {
      var len = buf.readUInt32LE(12);
      if (buf.length < 24 + len) return;
      var tag = buf.toString('ascii', 0, 4), remote = buf.readUInt32LE(4), body = buf.slice(24, 24 + len);
      buf = buf.slice(24 + len);
      if (tag === 'CNXN') send('OPEN', 1, 0, 'shell:' + cmd + '\0');
      else if (tag === 'WRTE') { out += body.toString('utf8'); send('OKAY', 1, remote); }
      else if (tag === 'CLSE') end();
      else if (tag === 'AUTH') end('AUTH');
    }
  });
}

var APPS = {
  youtube: [/^youtube$/i, ['9Ur5IzDKqV.TizenYouTube', '111299001912']],
  globoplay: [/globo ?play/i, ['3201908019022']],
  netflix: [/netflix/i, ['org.tizen.netflix-app', '3201907018807', '11101200001']],
  primevideo: [/prime ?video|amazon/i, ['org.tizen.primevideo', 'org.tizen.ignition', '3201512006785']],
  disney: [/disney/i, ['MCmYXNxgcu.DisneyPlus', '3201901017640']],
  paramount: [/paramount/i, ['3201710014981', '3202110025305']]
};

function open(key, done) {
  var app = APPS[key], log = [];
  shell('0 applist', function (list, err) {
    var ids = [];
    if (err) log.push('lista: ' + err);
    list.split('\n').forEach(function (line) {
      var m = /'([^']*)'\s+'([^']*)'/.exec(line);
      if (m && app[0].test(m[1].trim()) && /^[\w.-]+$/.test(m[2])) ids.push(m[2]);
    });
    if (!ids.length) log.push('nao esta na lista (' + list.length + ' letras)');
    ids = ids.concat(app[1]);
    (function next() {
      var id = ids.shift();
      if (!id) return done(false, log);
      shell('0 was_execute ' + id, function (out, e) {
        if (!e && /launched|resumed|success/i.test(out) && !/fail/i.test(out)) return done(true, log);
        log.push(id + ': ' + (e || out.trim().slice(-60) || 'sem resposta'));
        next();
      });
    })();
  });
}

var server = http.createServer(function (q, r) {
  function reply(ok, log) {
    r.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' });
    r.end(JSON.stringify({ ok: ok, log: log }));
  }
  var m = /^\/open\?app=([a-z]+)$/.exec(q.url);
  if (m && APPS.hasOwnProperty(m[1])) open(m[1], reply); else reply(false, ['pedido invalido']);
});
server.on('error', function () {});
server.listen(8097, '127.0.0.1');
