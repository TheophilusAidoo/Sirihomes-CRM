// Entry point for cPanel "Setup Node.js App" (Phusion Passenger) or any plain `node server.js` host.
// Run `npm run build` first.
const { createServer } = require("http");
const next = require("next");
const port = Number(process.env.PORT || 3000);
const app = next({ dev: false, dir: __dirname });
const handle = app.getRequestHandler();
app.prepare().then(() => {
  createServer((req, res) => handle(req, res)).listen(port, () => console.log(`SIRI HOMES CRM ready on port ${port}`));
});
