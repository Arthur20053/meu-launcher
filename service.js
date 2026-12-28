var http = require('http');

function ask(id, done) {
  var sent = false;
  function end(status) { if (!sent) { sent = true; done(status); } }
  var req = http.request({ host: '127.0.0.1', port: 8001, method: 'POST',
    path: '/api/v2/applications/' + id, headers: { 'Content-Length': 0 } },
    function (res) { res.resume(); end(res.statusCode); });
  req.on('error', function (e) { end(e.code || 'erro'); });
  req.setTimeout(4000, function () { end('tempo'); req.abort(); });
  req.end();
}

var server = http.createServer(function (q, r) {
  var m = /^\/launch\?ids=([0-9,]+)$/.exec(q.url);
  var ids = m ? m[1].split(',') : [], log = [];
  function reply(ok) {
    r.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' });
    r.end(JSON.stringify({ ok: ok, log: log }));
  }
  (function next() {
    var id = ids.shift();
    if (!id) return reply(false);
    ask(id, function (s) {
      log.push(id + ': ' + s);
      if (s === 200) reply(true); else next();
    });
  })();
});
server.on('error', function () {});
server.listen(8097, '127.0.0.1');
