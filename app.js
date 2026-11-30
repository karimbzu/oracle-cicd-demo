const http = require("http");

function getMessage() {
  return "Welcome to Automated DevOps Deployment!";
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(getMessage());
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  server.listen(port, "0.0.0.0", () => {
    console.log(`Application running on port ${port}`);
  });
}

module.exports = { getMessage };
