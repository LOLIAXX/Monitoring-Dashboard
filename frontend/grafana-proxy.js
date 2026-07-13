const http = require('http');

const PORT = 3002;
const TARGET_HOST = '127.0.0.1';
const TARGET_PORT = 3000;

const server = http.createServer((req, res) => {
  const options = {
    hostname: TARGET_HOST,
    port: TARGET_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers },
  };

  options.headers['host'] = `${TARGET_HOST}:${TARGET_PORT}`;

  const proxyReq = http.request(options, (proxyRes) => {
    res.statusCode = proxyRes.statusCode;

    const isHtml = proxyRes.headers['content-type'] && proxyRes.headers['content-type'].includes('text/html');

    for (const [key, value] of Object.entries(proxyRes.headers)) {
      if (key.toLowerCase() !== 'x-frame-options' &&
          key.toLowerCase() !== 'content-security-policy' &&
          !(isHtml && key.toLowerCase() === 'content-length')) {
        res.setHeader(key, value);
      }
    }

    if (isHtml) {
      let body = '';
      proxyRes.on('data', (chunk) => {
        body += chunk;
      });
      proxyRes.on('end', () => {
        // Inject CSS to aggressively hide Grafana UI elements and the "Powered by Grafana" footer
        const injection = `
          <style>
            footer, .footer, [class*="footer"], .panel-footer, a[href*="grafana.com"],
            .sidemenu, .navbar, .page-toolbar { display: none !important; opacity: 0 !important; visibility: hidden !important; }
            body { background: transparent !important; }
          </style>
        `;
        body = body.replace('</head>', injection + '</head>');
        res.end(body);
      });
    } else {
      proxyRes.pipe(res);
    }
  });

  proxyReq.on('error', (err) => {
    console.error('Proxy error:', err.message);
    res.statusCode = 502;
    res.end('Bad Gateway');
  });

  req.pipe(proxyReq);
});

server.listen(PORT, () => {
  console.log(`Grafana proxy running on http://127.0.0.1:${PORT}`);
});
